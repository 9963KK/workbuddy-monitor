/** WorkBuddy 供应商适配器：把 /v2 OpenAI 流翻译成 DSH 的 LlmAdapter 事件。 */
import { streamChatRaw } from './engine.js'
import { resolveModelMetadata } from './catalog.js'
import { paidFallbackFor, isRateLimitCapError } from './modelmeta.js'
import { markCapHit, clearCapHit, parseResetAt } from './paidstate.js'
import { getAuthCandidates, accountScopeOf } from './auth.js'
import { readMode } from './mode.js'

/** 把「免费额度已用完（6004）」转成 DSH 的 QUOTA 失败：DSH 会显示自己的额度提示并弹出额度通知。 */
function quotaFailure(message) {
  const err = new Error(message || 'WorkBuddy 免费额度已用完')
  err.code = 'QUOTA'
  err.failure = { message: err.message, code: 'QUOTA' }
  return err
}
function scopeOfAccount(a) {
  try { return accountScopeOf(a) } catch { return '' }
}

function imageDataUrl(version, ref) {
  const mediaType = version?.mediaType || ref?.mediaType || 'image/png'
  const data = version?.data
  if (!data) return undefined
  const base64 = Buffer.isBuffer(data) ? data.toString('base64') : Buffer.from(data).toString('base64')
  return `data:${mediaType};base64,${base64}`
}

function flattenText(content) {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) return content.filter((b) => b && b.type === 'text').map((b) => b.text || '').join('')
  return ''
}
function serializeAssistant(msg) {
  const blocks = msg.content || []
  const text = blocks.filter((b) => b.type === 'text').map((b) => b.text || '').join('')
  const calls = blocks.filter((b) => b.type === 'tool-call').map((b) => ({
    id: b.id, type: 'function',
    function: { name: b.name, arguments: typeof b.arguments === 'string' ? b.arguments : JSON.stringify(b.arguments ?? {}) },
  }))
  const out = { role: 'assistant', content: text || null }
  if (calls.length) out.tool_calls = calls
  return out
}
// 把一条 user 消息的内容块编译成 OpenAI 多模态 parts（纯文本时退化为字符串）。
function userParts(blocks, images) {
  const parts = []
  for (const b of blocks) {
    if (b?.type === 'text') {
      if (b.text) parts.push({ type: 'text', text: b.text })
    } else if (b?.type === 'image') {
      if (b.offloaded === true) { parts.push({ type: 'text', text: '[image omitted to fit request limits]' }); continue }
      const ref = b.attachment || {}
      const version = images?.get(ref.attachmentId)
      const url = imageDataUrl(version, ref)
      if (url) parts.push({ type: 'image_url', image_url: { url } })
      else parts.push({ type: 'text', text: '[image could not be loaded]' })
    }
  }
  if (parts.length === 0) return ''
  if (parts.length === 1 && parts[0].type === 'text') return parts[0].text
  return parts
}
export function serializeMessages(options, images) {
  const wire = []
  if (options.system !== undefined) wire.push({ role: 'system', content: flattenText(options.system) })
  for (const m of options.messages || []) {
    if (m.role === 'system' || m.role === 'developer') { wire.push({ role: 'system', content: flattenText(m.content) }); continue }
    if (m.role === 'assistant') { wire.push(serializeAssistant(m)); continue }
    if (m.role === 'tool') { wire.push({ role: 'tool', tool_call_id: m.toolCallId, content: flattenText(m.content) || '(no output)' }); continue }
    const blocks = m.content || []
    const content = userParts(blocks, images)
    const toolResults = blocks.filter((b) => b.type === 'tool-result')
    if (content !== '' || toolResults.length === 0) wire.push({ role: 'user', content })
    for (const r of toolResults) wire.push({ role: 'tool', tool_call_id: r.toolCallId, content: flattenText(r.content) || '(no output)' })
  }
  return wire
}
function mapFinish(reason) {
  switch (reason) {
    case 'stop': case 'end_turn': return { kind: 'stop' }
    case 'tool_calls': case 'tool-calls': return { kind: 'tool-calls' }
    case 'length': case 'max_tokens': return { kind: 'max-tokens' }
    default: return { kind: 'error', failure: { message: `model stopped: ${reason}`, code: String(reason).toUpperCase() } }
  }
}
function mapUsage(u) {
  const cacheRead = u?.prompt_tokens_details?.cached_tokens ?? u?.prompt_cache_hit_tokens
  const reasoning = u?.completion_tokens_details?.reasoning_tokens
  const input = Number.isSafeInteger(u?.prompt_tokens) ? u.prompt_tokens : 0
  const output = Number.isSafeInteger(u?.completion_tokens) ? u.completion_tokens : 0
  return {
    inputTokens: Math.max(0, input - (cacheRead ?? 0)),
    outputTokens: output,
    ...(cacheRead === undefined ? {} : { cacheReadTokens: cacheRead }),
    ...(reasoning === undefined ? {} : { reasoningTokens: reasoning }),
  }
}
function reasoningOf(delta) {
  for (const f of ['reasoning', 'reasoning_content']) {
    const v = delta?.[f]
    if (typeof v === 'string' && v.length > 0) return v
  }
  return undefined
}
function closeBlock(b) {
  if (b.kind === 'text') return { type: 'text', text: b.text }
  if (b.kind === 'reasoning') return { type: 'reasoning', text: b.text }
  return { type: 'tool-call', id: (b.callId ?? ''), name: b.name ?? '', arguments: b.text }
}

export class WorkBuddyAdapter {
  constructor(config) { this.config = config; this.deps = config?.dependencies || {} }
  providerInfo(provider) { return { id: provider, name: this.config.connection().displayName } }
  listModels(provider) {
    const c = this.config.connection()
    return Promise.resolve(c.models.map((m) => ({ provider, id: m.id, name: m.name, inputModalities: (m.inputModalities || ['text']).slice() })))
  }
  async resolveModel(provider, model) {
    const c = this.config.connection()
    const m = c.models.find((x) => x.id === model) || { id: model }
    let catalogModels
    try {
      // 官方 /models 里每个模型的推理档位不同；取不到时 resolveModelMetadata 会退回内置兜底。
      catalogModels = await this.deps?.catalogModels?.()
    } catch {
      catalogModels = undefined
    }
    return resolveModelMetadata(provider, model, m, { contextWindow: c.defaultContextWindow, maxTokens: c.maxTokens }, catalogModels)
  }
  providerRetryPolicy(_provider) { return undefined }
  imageRequestPricing(_provider, _model) { return undefined }
  imageRequestTarget(_provider, _model, image) {
    // 不裁剪：直接把归一化后的原图交给 WorkBuddy。
    // DSH 0.2.3-alpha.4 和 0.3.0-rc.4 的 ImageRequestTarget 使用 maxImageBytes（编码后的硬上限）
    // 和 imageTargetBytes（编码软目标）。旧的 maxBytes 保留给 0.2.x 宿主。
    const bytes = image.bytes
    return {
      width: image.width,
      height: image.height,
      maxImageBytes: bytes,
      imageTargetBytes: bytes,
      maxBytes: bytes,
    }
  }
  /** 通过宿主附件服务把 image 块解析成请求字节，键为 attachmentId。 */
  async loadImages(messages, signal) {
    const out = new Map()
    const attachments = this.deps.resolveAttachments?.()
    if (!attachments || typeof attachments.readImageRequest !== 'function') return out
    const refs = new Map()
    for (const m of messages || []) {
      for (const b of m?.content || []) {
        if (b?.type === 'image' && b.offloaded !== true && b.attachment?.attachmentId) refs.set(b.attachment.attachmentId, b.attachment)
      }
    }
    for (const [id, ref] of refs) {
      try {
        const target = this.imageRequestTarget('workbuddy', undefined, ref)
        out.set(id, await attachments.readImageRequest(ref, target, signal))
      } catch (error) {
        // 单张图失败不应该炸掉整个回合，退化为无图（下面会以文本占位）。
        this.config?.onImageError?.(error)
      }
    }
    return out
  }
  async prepareCall(provider, model, signal) {
    return { model: await this.resolveModel(provider, model, signal), stream: (options) => this.stream(options) }
  }
  stream(options) { return this.run(options) }
  paidFallback(model, account) {
    // 免费转付费必须由用户明确开启（默认关闭）；未开启或配置无法确认时不切换、不发付费请求。
    let enabled = false
    try { enabled = this.deps?.paidFallbackEnabled?.() === true } catch { enabled = false }
    if (!enabled) return null
    // 走 Magpie 时无法确认 WorkBuddy 账号与企业归属，明确不自动切付费线路。
    try { if (readMode().viaMagpie) return null } catch { return null }
    // 必须知道实际返回 6004 的账号：用它当前的企业配置解析 paidId，绝不按其他账号的配置扣费。
    if (!account) return null
    let config = null
    try { config = this.deps?.productConfig?.(account) } catch { return null }
    try { return paidFallbackFor(model, config) } catch { return null }
  }
  async *run(options) {
    const images = await this.loadImages(options.messages, options.signal)
    const messages = serializeMessages(options, images)
    const tools = (options.tools || []).map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }))
    // 一次请求的账号候选只取一次：免费请求 6004 后的付费重试必须复用同一批账号（不能重新轮询到别的账号）。
    // 走 Magpie 时由网关处理鉴权，不在这里读取/刷新 WorkBuddy 账号（也不推进轮询序号）。
    let auths
    try {
      if (!readMode().viaMagpie) auths = await getAuthCandidates()
    } catch { auths = undefined }
    let usedAccount = null
    const onAccountUsed = (a) => { usedAccount = a }
    const runOnce = async function* (model, accountsList = auths) {
      let nextIndex = 0, textBlock, reasoningBlock
      const toolBlocks = new Map()
      const order = []
      let pendingFinish, pendingUsage, any = false
      const open = (kind) => { const b = { index: nextIndex++, kind, text: '' }; order.push(b); return b }
      for await (const payload of streamChatRaw({ model, messages, tools, temperature: options.temperature, maxTokens: options.maxTokens, reasoningEffort: options.reasoningEffort, signal: options.signal, auths: accountsList, onAccountUsed })) {
        if (payload === '[DONE]') break
        let chunk
        try { chunk = JSON.parse(payload) } catch { continue }
        if (chunk && chunk.error) {
          const e = chunk.error
          const err = new Error(typeof e === 'string' ? e : (e.message || e.msg || 'WorkBuddy upstream error'))
          const code = typeof e === 'object' ? (e.code ?? e.bizCode ?? e.status) : undefined
          if (code !== undefined) { err.code = code; err.bizCode = code }
          const resetAt = parseResetAt([
            typeof e === 'object' ? (e.resetAt ?? e.reset_at ?? e.details) : undefined,
            chunk.resetAt, chunk.reset_at,
            typeof e === 'object' ? e.message : undefined,
          ].filter((x) => x !== undefined && x !== null).join(' '))
          if (resetAt !== undefined) err.resetAt = resetAt
          throw err
        }
        for (const choice of chunk?.choices || []) {
          const delta = choice?.delta || {}
          const rs = reasoningOf(delta)
          if (rs) {
            if (reasoningBlock === undefined) { reasoningBlock = open('reasoning'); yield { type: 'block-start', index: reasoningBlock.index, blockType: 'reasoning' } }
            reasoningBlock.text += rs
            yield { type: 'reasoning-delta', index: reasoningBlock.index, text: rs }
          }
          if (typeof delta.content === 'string' && delta.content.length > 0) {
            if (textBlock === undefined) { textBlock = open('text'); yield { type: 'block-start', index: textBlock.index, blockType: 'text' } }
            textBlock.text += delta.content
            yield { type: 'text-delta', index: textBlock.index, text: delta.content }
            any = true
          }
          for (const call of delta.tool_calls || []) {
            let block = toolBlocks.get(call.index)
            if (block === undefined) { block = open('tool-call'); toolBlocks.set(call.index, block); yield { type: 'block-start', index: block.index, blockType: 'tool-call' }; any = true }
            if (call.id) block.callId = call.id
            if (call.function?.name) block.name = call.function.name
            const frag = call.function?.arguments ?? ''
            block.text += frag
            yield { type: 'tool-call-delta', index: block.index, id: (block.callId ?? ''), ...(block.name === undefined ? {} : { name: block.name }), argumentsDelta: frag }
          }
          if (typeof choice?.finish_reason === 'string') pendingFinish = mapFinish(choice.finish_reason)
        }
        if (chunk?.usage) pendingUsage = mapUsage(chunk.usage)
      }
      for (const b of order) yield { type: 'block-end', index: b.index, block: closeBlock(b) }
      if (pendingUsage !== undefined) yield { type: 'usage', usage: pendingUsage }
      const reason = pendingFinish ?? { kind: 'stop' }
      yield { type: 'finish', reason: (!any && order.length === 0) ? { kind: 'error', failure: { message: 'model returned no content', code: 'EMPTY_RESPONSE' } } : reason }
    }
    // 免费额度触顶（WorkBuddy 错误码 6004）：
    // - 用户开启「免费额度用完后自动切换付费线路」时，只用实际返回 6004 的那个账号切到 paidId 重试一次；
    // - 未开启、取消、无法识别账号或配置无法确认时转成 DSH 的 QUOTA 失败，绝不发付费请求。
    // 只有还没输出任何内容时才重试，避免把半截回复重复/拼接到用户消息里。
    let emitted = false
    const freeId = String(options.model || '').replace(/^workbuddy\//, '')
    try {
      for await (const event of runOnce(options.model)) { emitted = true; yield event }
      // 免费线路成功：说明免费额度已恢复，清掉之前的 cap-hit 显示状态（按发起请求的账号作用域）。
      clearCapHit(freeId, scopeOfAccount(usedAccount))
    } catch (error) {
      if (isRateLimitCapError(error)) {
        // 只有实际返回 6004 的账号才能用于付费重试（不退回整个候选列表，避免换号扣费）。
        const hitAccount = usedAccount || null
        const scope = (error && error.accountScope) || scopeOfAccount(hitAccount)
        // 真正发送前重新读取开关并尊重取消：请求在途期间关闭开关或 abort 后不再发付费请求。
        const paid = options.signal?.aborted ? null : this.paidFallback(options.model, hitAccount)
        if (!emitted && paid && paid !== freeId && hitAccount) {
          markCapHit(freeId, error.resetAt, scope)
          try {
            for await (const event of runOnce(paid, [hitAccount])) { yield event }
            return
          } catch (paidError) {
            if (isRateLimitCapError(paidError)) {
              throw quotaFailure('WorkBuddy 模型 ' + freeId + ' 的付费线路额度也已用完（6004）')
            }
            throw paidError
          }
        }
        if (options.signal?.aborted) throw error
        throw quotaFailure('WorkBuddy 模型 ' + freeId + ' 的免费额度已用完（6004）')
      }
      throw error
    }
  }
}
