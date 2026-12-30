/**
 * WorkBuddy 聊天传输层（直连 copilot.tencent.com，不经 Magpie）。
 * 端点：POST https://copilot.tencent.com/v2/chat/completions（必须 stream:true）
 * SSE 为标准 OpenAI chat.completion.chunk。
 */
import { getAuthCandidates, accountScopeOf, BASE } from './auth.js'
import { readMode, MAGPIE_BASE } from './mode.js'
import { parseResetAt } from './paidstate.js'
const UA = 'WorkBuddy/5.9.3'

export function headersOf(a, stream) {
  return {
    'content-type': 'application/json',
    accept: stream ? 'text/event-stream' : 'application/json',
    'user-agent': UA,
    authorization: 'Bearer ' + a.access,
    'x-user-id': a.uid || '',
    'x-domain': a.domain || 'www.workbuddy.cn',
    'x-product': 'SaaS',
    'x-ide-type': 'WorkBuddy',
  }
}


const DEFAULT_SYSTEM = 'You are a helpful assistant.'
function textOf(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content.map((p) => (typeof p?.text === 'string' ? p.text : '')).filter(Boolean).join('\n')
}
// WorkBuddy 渠道校验(11128)：system 开场必须是"被批准"的；把 harness 的 system 挪进
// <instructions> 用户消息，system 固定成 "You are a helpful assistant."。
function shapeMessages(messages) {
  const msgs = (messages || []).map((m) => (m && m.role === 'developer' ? { ...m, role: 'system' } : m))
  let i = 0
  const lead = []
  while (i < msgs.length && msgs[i] && msgs[i].role === 'system') { lead.push(textOf(msgs[i].content)); i++ }
  const said = lead.join('\n\n').trim()
  const rest = msgs.slice(i).map((m) => (m && m.role === 'system' ? { ...m, role: 'user' } : m))
  if (said && said !== DEFAULT_SYSTEM) {
    const text = '<instructions>\n' + said + '\n</instructions>'
    const u = rest.findIndex((m) => m && m.role === 'user')
    if (u < 0) rest.unshift({ role: 'user', content: text })
    else {
      const c = rest[u].content
      if (typeof c === 'string') rest[u] = { ...rest[u], content: text + '\n\n' + c }
      else if (Array.isArray(c)) rest[u] = { ...rest[u], content: [{ type: 'text', text }, ...c] }
      else rest[u] = { ...rest[u], content: text }
    }
  }
  return [{ role: 'system', content: DEFAULT_SYSTEM }, ...rest]
}

export function wireModel(model) {
  return String(model || '').replace(/^workbuddy\//, '')
}

/**
 * DSH 的 reasoningEffort 转成 WorkBuddy /v2 的 reasoning_effort。
 * DSH 用 "off" 表示关闭思考；WorkBuddy 接口不接受 "off"（400），实测传 "none" 才会真正关闭思考。
 */
export function wireReasoningEffort(effort) {
  if (effort === undefined || effort === null || effort === '') return undefined
  return effort === 'off' ? 'none' : String(effort)
}

function upstreamCodeOf(payload) {
  try {
    return payload?.code ?? payload?.bizCode
      ?? payload?.error?.code ?? payload?.error?.bizCode
      ?? payload?.data?.code ?? payload?.data?.bizCode
  } catch { return undefined }
}

function attachResetAt(err, payload, text = '') {
  try {
    const raw = payload?.resetAt ?? payload?.reset_at
      ?? payload?.data?.resetAt ?? payload?.data?.reset_at
      ?? [payload?.error?.details, payload?.error?.message, payload?.msg, text].filter((x) => x !== undefined && x !== null).join(' ')
    const resetAt = parseResetAt(raw)
    if (resetAt !== undefined) err.resetAt = resetAt
  } catch { /* 解析重置时间失败不影响错误本身 */ }
  return err
}

export async function* readSSE(stream) {
  const reader = stream.getReader()
  const dec = new TextDecoder()
  let buf = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buf += dec.decode(value, { stream: true })
      let idx
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).replace(/\r$/, '')
        buf = buf.slice(idx + 1)
        if (!line) continue
        if (!line.startsWith('data:')) continue
        const p = line.slice(5).trim()
        if (p === '[DONE]') { yield '[DONE]'; return }
        yield p
      }
    }
  } finally {
    try { await reader.cancel() } catch {}
  }
}

/** 原始 SSE 载荷流（字符串；最后一个是 '[DONE]'）。 */
export async function* streamChatRaw(o) {
  // ── 走 Magpie：模型与鉴权都交给本机 Magpie 网关（无需 WorkBuddy 令牌）──
  if (readMode().viaMagpie) {
    const reasoningEffort = wireReasoningEffort(o.reasoningEffort)
    const bodyM = {
      model: 'workbuddy/' + wireModel(o.model),
      messages: o.messages,
      stream: true,
      stream_options: { include_usage: true },
      ...(o.tools && o.tools.length ? { tools: o.tools } : {}),
      ...(o.temperature === undefined ? {} : { temperature: o.temperature }),
      ...(o.maxTokens === undefined ? {} : { max_tokens: o.maxTokens }),
      ...(reasoningEffort === undefined ? {} : { reasoning_effort: reasoningEffort }),
    }
    const res = await fetch(MAGPIE_BASE + '/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream', authorization: 'Bearer ' + (process.env.MAGPIE_GATEWAY_KEY || 'local') },
      body: JSON.stringify(bodyM), signal: o.signal,
    })
    if (!res.ok) {
      const t = await res.text().catch(() => '')
      let payload = {}
      try { payload = JSON.parse(t) } catch {}
      const code = upstreamCodeOf(payload)
      const e = new Error(`Magpie HTTP ${res.status} ${t.slice(0, 250)}`)
      e.status = res.status
      if (code !== undefined) { e.code = code; e.bizCode = code }
      attachResetAt(e, payload, t)
      throw e
    }
    if (!res.body) throw new Error('Magpie 无响应体')
    yield* readSSE(res.body)
    return
  }
  // 适配器已预取账号候选时必须复用（即使为空），避免重试时重新轮询切到别的账号。
  const accounts = Array.isArray(o.auths) ? o.auths : (o.auth ? [o.auth] : await getAuthCandidates())
  if (!accounts.length) throw new Error('WorkBuddy 未登录（先运行 node lib/login.js）')
  const reasoningEffort = wireReasoningEffort(o.reasoningEffort)
  const body = {
    model: wireModel(o.model),
    messages: shapeMessages(o.messages),
    stream: true,
    stream_options: { include_usage: true },
    ...(o.tools && o.tools.length ? { tools: o.tools } : {}),
    ...(o.temperature === undefined ? {} : { temperature: o.temperature }),
    ...(o.maxTokens === undefined ? {} : { max_tokens: o.maxTokens }),
    ...(reasoningEffort === undefined ? {} : { reasoning_effort: reasoningEffort }),
  }
  let lastErr = null
  for (const a of accounts) {
    let res
    try {
      res = await fetch(BASE + '/v2/chat/completions', { method: 'POST', headers: headersOf(a, true), body: JSON.stringify(body), signal: o.signal })
    } catch (e) {
      if (o.signal && o.signal.aborted) throw e
      lastErr = e
      continue
    }
    if (!res.ok) {
      const t = await res.text().catch(() => '')
      const err = new Error(`WorkBuddy HTTP ${res.status} ${t.slice(0, 300)}`)
      err.status = res.status
      let payload = {}
      try { payload = JSON.parse(t) } catch {}
      const code = upstreamCodeOf(payload)
      if (code !== undefined) { err.code = code; err.bizCode = code }
      attachResetAt(err, payload, t)
      lastErr = err
      // 6004 = 当前模型免费额度已达上限；交给适配器切 paid 线路重试，不要当成账号故障换号。
      if (Number(code) === 6004) { err.accountScope = accountScopeOf(a); try { o.onAccountUsed?.(a) } catch {} throw err }
      // 账号级失败(401 未授权 / 402 余额 / 429 限流) → 换下一个账号
      if (res.status === 401 || res.status === 402 || res.status === 429) continue
      throw err
    }
    if (!res.body) { lastErr = new Error('WorkBuddy 无响应体'); continue }
    // 少数错误会以 HTTP 200 + JSON（而非 SSE）返回；把 code 保留下来供适配器识别 6004。
    const contentType = String(res.headers?.get?.('content-type') || '')
    if (contentType && !/text\/event-stream/i.test(contentType)) {
      const t = await res.text().catch(() => '')
      let payload = {}
      try { payload = JSON.parse(t) } catch {}
      const code = upstreamCodeOf(payload)
      const message = payload?.error?.message || payload?.msg || payload?.message || ('WorkBuddy unexpected response: ' + t.slice(0, 200))
      const err = new Error(message)
      err.status = res.status
      if (code !== undefined) { err.code = code; err.bizCode = code }
      attachResetAt(err, payload, t)
      if (Number(code) === 6004) {
        err.accountScope = accountScopeOf(a)
        // 让适配器拿到实际返回 6004 的账号（付费重试只允许用这个账号）。
        try { o.onAccountUsed?.(a) } catch {}
      }
      throw err
    }
    try { o.onAccountUsed?.(a) } catch {}
    yield* readSSE(res.body)
    return
  }
  throw lastErr || new Error('WorkBuddy 所有账号均失败')
}
