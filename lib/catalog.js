// WorkBuddy 直连供应商模型目录（/v2 chat completions 系列）。
// 数值仅作模型元数据（contextWindow/maxTokens）；能力以 /v2 实际为准。
//
// 能力说明（已对 copilot.tencent.com /v2/chat/completions 实测）：
// - 全部模型都接受 OpenAI 多模态 image_url（data URL）输入 → inputModalities 含 image。
// - 推理强度通过 reasoning_effort 传递；关闭思考时传 reasoning_effort:"none"
//   （实测 "off" 会被 /v2 参数校验 400 拒绝；官方每个模型支持哪些档位见 /models）。
export const REASONING_EFFORTS = [
  { id: 'low', name: 'Low', description: '更快、更省，适合简单任务。' },
  { id: 'medium', name: 'Medium', description: '均衡的思考深度，默认值。' },
  { id: 'high', name: 'High', description: '更深入的推理，适合复杂任务。' },
  { id: 'max', name: 'Max', description: '最大推理深度，最慢也最贵。' },
]
export const DEFAULT_REASONING_EFFORT = 'medium'

// WorkBuddy 官方支持的推理档位（/models 的 reasoning.supportedEfforts / reasoning.effort）。
// 名称与 WorkBuddy 的 model.effort.<id>.label 一致；description 用中文补充。
const EFFORT_LABELS = {
  minimal: { name: 'Minimal', description: '最小推理开销。' },
  low: { name: 'Low', description: '更快、更省，适合简单任务。' },
  medium: { name: 'Medium', description: '均衡的思考深度。' },
  high: { name: 'High', description: '更深入的推理，适合复杂任务。' },
  xhigh: { name: 'Extra High', description: '超高的推理深度。' },
  max: { name: 'Max', description: '最大推理深度，最慢也最贵。' },
}

// DSH 用 effort id "off" 表示关闭思考（其余 provider 也是这么约定的）。
// WorkBuddy 里它其实是“思考开关关闭”，关闭后不再有档位；只有 canDisableThinking 的模型才提供。
const OFF_EFFORT = { id: 'off', name: 'Off', description: '关闭思考，不进行推理。' }

/** 把官方 supportedEfforts 变成 DSH 的 efforts；未知/非法 id 会被跳过，避免 DSH 抛 INVALID_MODEL_REASONING。 */
function effortsFromIds(ids) {
  if (!Array.isArray(ids)) return []
  const seen = new Set()
  const out = []
  for (const raw of ids) {
    const id = String(raw || '').trim()
    if (!id || seen.has(id)) continue
    const label = EFFORT_LABELS[id]
    if (!label) continue
    seen.add(id)
    out.push({ id, name: label.name, description: label.description })
  }
  return out
}

/**
 * 从 WorkBuddy 在线 /models（或本机产品配置）的模型列表里解析某模型的推理档位。
 * 官方每个模型的 reasoning.supportedEfforts / defaultEffort 不一样，不能写死一套。
 * 返回 { efforts, defaultEffort }；解析不到时返回 null，由调用方退回内置兜底。
 */
export function reasoningFromCatalog(modelId, catalogModels) {
  try {
    const bare = String(modelId || '').replace(/^workbuddy\//, '')
    if (!bare || !Array.isArray(catalogModels)) return null
    const entry = catalogModels.find((m) => m && typeof m.id === 'string' && m.id === bare)
    if (!entry || entry.supportsReasoning === false) return null
    const r = entry.reasoning
    let efforts = effortsFromIds(r && r.supportedEfforts)
    if (!efforts.length && r && typeof r.effort === 'string') {
      // auto、mimo-v2.6-pro 等只给 effort、不给 supportedEfforts 的模型 → 单档。
      efforts = effortsFromIds([r.effort])
    }
    if (!efforts.length) return null
    let defaultEffort = r && typeof r.defaultEffort === 'string' ? r.defaultEffort : undefined
    if (!defaultEffort || !efforts.some((e) => e.id === defaultEffort)) {
      defaultEffort = efforts.some((e) => e.id === 'high') ? 'high' : efforts[efforts.length - 1].id
    }
    // 官方模型允许关闭思考时追加 off 档；实际请求由 engine 转成 reasoning_effort:"none"。
    // 上游是否真正关闭由 WorkBuddy 服务端决定，官方修复后这里无需改动。
    // 默认档位保持官方档位（即默认开启思考）。
    if (r && r.canDisableThinking === true && !efforts.some((e) => e.id === 'off')) {
      efforts.push({ ...OFF_EFFORT })
    }
    return { efforts, defaultEffort }
  } catch {
    return null
  }
}

const IMAGE = ['text', 'image']

/**
 * DSH 模型选择器默认展示的模型（与 WorkBuddy 桌面端当前 CLI 可选模型一致，顺序也一致）。
 * 用户显式配置了 knownModels 时仍以用户配置为准。
 */
export const DEFAULT_MODEL_IDS = [
  'auto',
  'hy4std',
  'hy4.1-flash',
  'minimax-m4',
  'qwen4-max',
  'minimax-m4-highspeed',
  'deepseek-v4.1-flash',
  'kimi-k3.2-flash',
  'glm-5.4',
  'glm-5.3',
  'glm-5.3-flash',
  'glm-5.2',
  'kimi-k3.1-pro',
  'kimi-k3-1',
  'kimi-k2.8-preview',
  'space-bunny',
  'minimax-m3.1-flash',
  'deepseek-v4-pro',
  'step-5',
  'mimo-v2.6-pro',
]

export const MODELS = [
  { id: 'auto', name: 'Auto', contextWindow: 256000, maxTokens: 32000, reasoning: true, inputModalities: IMAGE },
  { id: 'hy4std', name: 'Hy4', contextWindow: 960000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE },
  { id: 'hy4.1-flash', name: 'Hy4.1 flash', contextWindow: 960000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE },
  // 付费线路不单独出现在默认选择器里；免费额度触顶时由适配器自动切到它（见 modelmeta.paidFallbackFor）。
  { id: 'hy4.1-flash-paid', name: 'Hy4.1 flash', contextWindow: 960000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE },
  { id: 'minimax-m4', name: 'MiniMax-M4', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE },
  { id: 'qwen4-max', name: 'Qwen4-Max', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE },
  { id: 'minimax-m4-highspeed', name: 'MiniMax-M4-Highspeed', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE },
  { id: 'deepseek-v4.1-flash', name: 'DeepSeek-V4.1-Flash', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE },
  { id: 'deepseek-v4-pro', name: 'DeepSeek-V4-Pro', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE },
  { id: 'kimi-k3.2-flash', name: 'Kimi-K3.2-Flash', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE },
  { id: 'glm-5.4', name: 'GLM-5.4', contextWindow: 1000000, maxTokens: 32768, reasoning: true, inputModalities: IMAGE },
  { id: 'glm-5.3', name: 'GLM-5.3', contextWindow: 1000000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE },
  { id: 'glm-5.3-flash', name: 'GLM-5.3-Flash', contextWindow: 1000000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE },
  { id: 'glm-5.2', name: 'GLM-5.2', contextWindow: 1000000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE },
  { id: 'kimi-k3.1-pro', name: 'Kimi-K3.1-Pro', contextWindow: 1000000, maxTokens: 64000, inputModalities: IMAGE },
  { id: 'kimi-k3-1', name: 'Kimi-K3', contextWindow: 1000000, maxTokens: 32000, reasoning: true, inputModalities: IMAGE },
  { id: 'kimi-k2.8-preview', name: 'Kimi-K2.8-Preview', contextWindow: 1000000, maxTokens: 64000, inputModalities: IMAGE },
  { id: 'space-bunny', name: 'Space-Bunny', contextWindow: 1000000, maxTokens: 64000, inputModalities: IMAGE },
  { id: 'minimax-m3.1-flash', name: 'MiniMax-M3.1-Flash', contextWindow: 1000000, maxTokens: 64000, inputModalities: IMAGE },
  { id: 'step-5', name: 'Step-5', contextWindow: 1000000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE },
  { id: 'mimo-v2.6-pro', name: 'MiMo-V2.6-Pro', contextWindow: 1000000, maxTokens: 64000, inputModalities: IMAGE },
  // 历史模型：保留元数据，兼容用户显式配置的 knownModels；默认清单不再展示。
  { id: 'kimi-k3', name: 'Kimi-K3', contextWindow: 1000000, maxTokens: 64000, inputModalities: IMAGE },
  { id: 'kimi-k2.6', name: 'Kimi-K2.6', contextWindow: 1000000, maxTokens: 64000, inputModalities: IMAGE },
  { id: 'step-5-preview', name: 'Step-5-Preview', contextWindow: 1000000, maxTokens: 64000, inputModalities: IMAGE },
  { id: 'hy3', name: 'Hy3', contextWindow: 192000, maxTokens: 48000, inputModalities: IMAGE },
  { id: 'hy3-x', name: 'Hy3 (X)', contextWindow: 192000, maxTokens: 48000, inputModalities: IMAGE },
  { id: 'hy4free', name: 'Hy4', contextWindow: 960000, maxTokens: 64000, inputModalities: IMAGE },
]

export function catalogEntry(id) {
  const bare = String(id || '').replace(/^workbuddy\//, '')
  return MODELS.find((m) => m.id === bare)
}

/**
 * 某模型允许的推理强度列表；catalogModels 为 WorkBuddy 官方模型列表时按官方档位，否则退回内置兜底。
 * 非推理模型返回 []。
 */
export function reasoningEfforts(id, override, catalogModels) {
  const m = catalogEntry(id) || {}
  const reasoning = override?.reasoning ?? m.reasoning
  const official = reasoningFromCatalog(id, catalogModels)
  if (official) return official.efforts
  return reasoning ? REASONING_EFFORTS.map((e) => ({ ...e })) : []
}

export function resolveModelMetadata(provider, model, override, fallback, catalogModels) {
  const m = catalogEntry(model) || {}
  const contextWindow = override?.contextWindow || m.contextWindow || fallback.contextWindow
  // 显式声明的模态优先；否则用目录里的能力；兜底 text。
  const modalities = (override?.inputModalities || m.inputModalities || ['text']).slice()
  const official = reasoningFromCatalog(model, catalogModels)
  const efforts = official ? official.efforts : reasoningEfforts(model, override)
  // 官方默认档位优先；官方不可用时才用内置默认值。
  const defaultEffort = official ? official.defaultEffort : DEFAULT_REASONING_EFFORT
  return {
    provider,
    id: model,
    name: override?.name || m.name || model,
    inputModalities: modalities,
    context: { contextWindow },
    defaultMaxTokens: override?.maxTokens || m.maxTokens || fallback.maxTokens,
    // DSH 要求 efforts 非空，空数组会抛 INVALID_MODEL_REASONING；非推理模型就不带 reasoning。
    ...(efforts.length ? { reasoning: { efforts, defaultEffort } } : {}),
  }
}
