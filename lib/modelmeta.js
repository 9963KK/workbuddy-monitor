/**
 * WorkBuddy 模型选择器的显示元数据：倍率（credits）、标签（badge）、繁忙程度（busy）、描述。
 *
 * 数据来自 WorkBuddy 官方客户端用的同一批接口：
 *   - GET  /console/enterprises/<enterpriseId|personal>/models   → models[]、modelPromotions[]
 *   - POST /v2/chat/busy { models: [...] }                       → [{ model, busy_level }]
 *
 * 这里只做纯数据整理，方便单测；网络请求在 auth.js 的 fetchModelCatalog / fetchModelBusy。
 */

const COLOR_RE = /^#[0-9a-fA-F]{6}$/

/** 把 "x0.29 credits" 里的倍率取出来并转成 "0.29x"（与 WorkBuddy 选择器一致）。 */
export function formatCredits(value) {
  if (typeof value !== 'string') return ''
  const m = value.match(/(\d+(?:\.\d+)?)/)
  return m ? `${m[1]}x` : value.trim()
}

/** 促销折扣倍率：WorkBuddy 的 normalizeExplicitDiscounted 至少保留两位小数（"0x" → "0.00x"）。 */
function formatDiscountCredits(value) {
  const s = formatCredits(value)
  if (!/^\d+(?:\.\d+)?x$/.test(s)) return s
  const decimals = Math.max(s.indexOf('.') >= 0 ? s.length - s.indexOf('.') - 2 : 0, 2)
  return Number(s.slice(0, -1)).toFixed(decimals) + 'x'
}

function colorTone(color) {
  // DSH 的 LlmModelBadge.tone 只有四档，按 WorkBuddy 的颜色近似归类。
  const r = parseInt(color.slice(1, 3), 16)
  const g = parseInt(color.slice(3, 5), 16)
  const b = parseInt(color.slice(5, 7), 16)
  if (b > r && b > g) return 'info'
  if (r > g && r > b) return 'warning'
  if (g >= r && g >= b) return 'success'
  return 'neutral'
}

/** 解析 WorkBuddy 的 badge 标签「badge:<文字>:<#rrggbb>」。非 badge 标签返回 null。 */
export function parseBadgeTag(tag) {
  if (typeof tag !== 'string' || !tag.startsWith('badge:')) return null
  const rest = tag.slice(6)
  const at = rest.lastIndexOf(':')
  if (at <= 0 || at === rest.length - 1) return null
  const text = rest.slice(0, at).trim()
  const color = rest.slice(at + 1).trim()
  if (!text || !COLOR_RE.test(color)) return null
  return { text, color, tone: colorTone(color) }
}

/** 模型 tags 里的 badge（去重，忽略 craft 之类的内部标签）。 */
export function badgesFromTags(tags) {
  const seen = new Set()
  const out = []
  for (const tag of Array.isArray(tags) ? tags : []) {
    const badge = parseBadgeTag(tag)
    if (!badge) continue
    const key = badge.text.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(badge)
  }
  return out
}

function toMinutes(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim())
  if (!m) return null
  return Number(m[1]) * 60 + Number(m[2])
}

/** 按 schedule.timezone 的本地“当天分钟数”。 */
function minuteOfDayInZone(now, timeZone) {
  try {
    const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: timeZone || 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false })
    const parts = fmt.formatToParts(now)
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0)
    const mi = Number(parts.find((p) => p.type === 'minute')?.value ?? 0)
    return h * 60 + mi
  } catch {
    return now.getHours() * 60 + now.getMinutes()
  }
}

/** 促销是否处于有效期（schedule.validFrom/validUntil 与 daily 时段）。 */
export function isPromotionActive(promo, now = new Date()) {
  try {
    if (!promo || typeof promo !== 'object' || promo.enabled === false) return false
    // 传入的 now 不是有效 Date 时退回当前时间，避免 getTime/Intl 抛异常。
    if (!(now instanceof Date) || Number.isNaN(now.getTime())) now = new Date()
    const s = promo.schedule
    if (s && typeof s === 'object') {
      if (s.validFrom) {
        const from = Date.parse(s.validFrom)
        if (!Number.isNaN(from) && now.getTime() < from) return false
      }
      if (s.validUntil) {
        const until = Date.parse(s.validUntil)
        if (!Number.isNaN(until) && now.getTime() >= until) return false
      }
      const daily = Array.isArray(s.daily) ? s.daily : []
      if (daily.length > 0) {
        const cur = minuteOfDayInZone(now, s.timezone)
        const hit = daily.some((w) => {
          const a = toMinutes(w?.start)
          const b = toMinutes(w?.end)
          if (a === null || b === null) return false
          return a === b ? true : (a < b ? cur >= a && cur < b : cur >= a || cur < b)
        })
        if (!hit) return false
      }
    }
    return true
  } catch {
    // 促销数据异常时当作不生效，不影响模型列表本身。
    return false
  }
}

/** 从 modelPromotions 里挑出作用于该模型、当前生效、优先级最高的一条 promotion。 */
export function primaryPromotion(promotions, modelId, now = new Date()) {
  const list = (Array.isArray(promotions) ? promotions : [])
    .filter((p) => p && Array.isArray(p.modelIds) && p.modelIds.includes(modelId))
    .filter((p) => isPromotionActive(p, now))
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))
  return list[0]
}

/** 促销的 badge（display: always 或生效中）。badge.icon 是 WorkBuddy 自己的小图标（通常为 SVG data URI）。 */
export function promotionBadge(promo, now = new Date()) {
  const b = promo && promo.badge
  if (!b) return null
  const icon = typeof b.icon === 'string' && b.icon ? b.icon : ''
  // WorkBuddy 的 pickPromotionListLabel：中文下 shortLabel 显式为空且带 icon 时只显示图标（不回落 label）。
  const shortLabel = typeof b.shortLabel === 'string' ? b.shortLabel : undefined
  const text = shortLabel !== undefined && shortLabel.trim() === '' && icon
    ? ''
    : ([b.shortLabel, b.label, b.shortLabelEn, b.labelEn].find((x) => typeof x === 'string' && x.trim()) || '')
  if (!text && !icon) return null
  const display = b.display || 'always'
  if (display === 'activeOnly' && !isPromotionActive(promo, now)) return null
  const color = typeof b.color === 'string' && COLOR_RE.test(b.color) ? b.color : '#009273'
  return {
    text: String(text).trim(), color, tone: colorTone(color),
    ...(icon ? { icon } : {}),
  }
}

/** 促销的折扣倍率：discountedCredits 优先，否则按 factor 计算。 */
export function promotionDiscount(promo) {
  const d = promo && promo.discount
  if (!d) return null
  if (typeof d.discountedCredits === 'string' && d.discountedCredits.trim()) {
    return { displayMode: d.displayMode || 'strikethrough', discounted: formatDiscountCredits(d.discountedCredits), original: null, factor: d.factor }
  }
  const f = d.factor
  if (typeof f === 'number' && f > 0 && f < 1) return { displayMode: d.displayMode || 'strikethrough', discounted: formatDiscountCredits(`${f}x`), original: null, factor: f }
  return null
}

/** 模型 tier（订阅优先等）的 badge；WorkBuddy 在 modelTiers 里定义，按优先级选一条。 */
function tierBadgeOf(tier) {
  const b = tier && tier.badge
  if (!b) return null
  const text = [b.shortLabel, b.label, b.shortLabelEn, b.labelEn].find((x) => typeof x === 'string' && x.trim()) || ''
  if (!text) return null
  const level = typeof tier.tier === 'string' && tier.tier ? tier.tier : 'standard'
  const color = typeof b.color === 'string' && COLOR_RE.test(b.color) ? b.color : '#009273'
  return {
    text: text.trim(), color, tone: colorTone(color), tier: level,
    ...(typeof b.icon === 'string' && b.icon ? { icon: b.icon } : {}),
  }
}

/**
 * 把一个 WorkBuddy /models 响应整理为 { modelId: { credits, creditsRaw, badges, ... } }。
 * @param catalog /models 的 data（含 models、modelPromotions）
 * @param busy fetchModelBusy 的返回 { [model]: busy_level }
 * @param now 用于计算促销有效期
 * @param productConfig WorkBuddy 本机解析后的产品配置（含 models[].tags、modelPromotions 等），
 *                      用来补齐 /models 里没有的标签（new）和促销（订阅优先、夜间折扣）。
 */
export function buildModelMeta(catalog, busy = {}, now = new Date(), productConfig = null) {
  const models = Array.isArray(catalog?.models) ? catalog.models : []
  const baseModels = new Map((Array.isArray(productConfig?.models) ? productConfig.models : [])
    .filter((m) => m && typeof m.id === 'string')
    .map((m) => [m.id, m]))
  // 产品配置和实时 /models 的促销按 id 合并；实时接口的同 id 促销优先（可能已更新）。
  const promoById = new Map()
  for (const list of [productConfig?.modelPromotions, catalog?.modelPromotions]) {
    for (const p of Array.isArray(list) ? list : []) {
      if (p && typeof p.id === 'string') promoById.set(p.id, p)
    }
  }
  const promos = [...promoById.values()]
  const tiers = (Array.isArray(productConfig?.modelTiers) ? productConfig.modelTiers : [])
    .filter((t) => t && t.enabled !== false && Array.isArray(t.modelIds) && typeof t.id === 'string')
  const tierFor = (id) => {
    let best = null
    for (const t of tiers) {
      if (!t.modelIds.includes(id)) continue
      if (!best || (t.priority ?? 0) > (best.priority ?? 0)) best = t
    }
    return best
  }
  const out = {}
  for (const m of models) {
    if (!m || typeof m.id !== 'string') continue
    try {
      const base = baseModels.get(m.id)
      // 本机产品配置的标签（如 hy4.1-flash 的 new）排在前，实时接口的标签（限时免费）排在后。
      const badges = badgesFromTags([
        ...(Array.isArray(base?.tags) ? base.tags : []),
        ...(Array.isArray(m.tags) ? m.tags : []),
      ])
      const promo = primaryPromotion(promos, m.id, now)
      const pBadge = promo ? promotionBadge(promo, now) : null
      if (pBadge) {
        // WorkBuddy 的促销 badge 会覆盖同名的模型 tag badge（例如 glm-5.2 的夜间折扣要带图标）。
        const idx = badges.findIndex((b) => b.text.toLowerCase() === pBadge.text.toLowerCase())
        if (idx >= 0) badges[idx] = pBadge
        else badges.push(pBadge)
      }
      const tierBadge = tierBadgeOf(tierFor(m.id))
      if (tierBadge && !badges.some((b) => b.text && b.text.toLowerCase() === tierBadge.text.toLowerCase())) {
        badges.push(tierBadge)
      }
      const discount = promo ? promotionDiscount(promo) : null
      const creditsRaw = typeof m.credits === 'string' ? m.credits
        : (typeof base?.credits === 'string' ? base.credits : '')
      const credits = discount?.displayMode === 'replace' && discount.discounted
        ? discount.discounted
        : formatCredits(creditsRaw)
      // WorkBuddy 不使用 data: 形式的 iconUrl（会退回内置图标）。
      const iconUrl = modelIconUrl(m) || modelIconUrl(base) || ''
      out[m.id] = {
        credits: credits || '',
        creditsRaw,
        creditsBeforeDiscount: discount && discount.displayMode !== 'replace' ? formatCredits(creditsRaw) : undefined,
        badges,
        busy: typeof busy?.[m.id] === 'string' ? busy[m.id] : 'unknown',
        description: m.descriptionZh || m.descriptionEn || '',
        descriptionEn: m.descriptionEn || '',
        contextWindow: m.contextWindow?.defaultLength || m.maxInputTokens,
        iconUrl,
        iconKey: modelIconKey(m.id, m.name || base?.name || ''),
      }
    } catch {
      // 单个模型的标签/促销数据异常时，至少保留模型名与可用字段（前端可正常显示，不崩整行）。
      out[m.id] = {
        credits: '',
        creditsRaw: '',
        badges: [],
        busy: typeof busy?.[m.id] === 'string' ? busy[m.id] : 'unknown',
        description: '',
        descriptionEn: '',
        iconUrl: '',
        iconKey: modelIconKey(m.id, m.name || base?.name || ''),
      }
    }
  }
  return out
}

/** 显示给用户的中文繁忙程度（与 WorkBuddy 官方文案一致）。 */
export function busyLabel(level) {
  switch (level) {
    case 'idle':
    case 'normal': return '空闲'
    case 'busy': return '轻微拥堵'
    case 'congested': return '极度拥堵'
    case 'unavailable': return '不可用'
    default: return ''
  }
}

// ---- 模型品牌图标 ----
// WorkBuddy 的模型列表在名称前显示品牌图标：有 model.iconUrl（非 data:）时用远程图标，
// 否则按名称/ID 匹配内置图标；匹配不到用默认图标。下面是 WorkBuddy 的匹配表与顺序。
const MODEL_ICON_EXACT = {
  openai: 'openai',
  deepseek: 'deepseek',
  gemini: 'gemini',
  claude: 'anthropic',
  kimi: 'kimi',
  hunyuan: 'hunyuan',
  hy3: 'hunyuan',
  hy: 'hunyuan',
  'auto-chat': 'auto',
  auto: 'auto',
  'default-model': 'auto',
  glm: 'glm',
  minimax: 'minimax',
  fast: 'fast',
  'fast-model': 'fast',
  balanced: 'balanced',
  'balanced-model': 'balanced',
  primary: 'primary',
  'primary-model': 'primary',
  deep: 'deep',
  'deep-model': 'deep',
  default: 'default',
}
// 顺序同 WorkBuddy 的 Uq 表（fast/balanced/primary/deep 这四项不参与子串匹配）。
const MODEL_ICON_SUBSTRING = [
  ['openai', 'openai'], ['deepseek', 'deepseek'], ['gemini', 'gemini'], ['claude', 'anthropic'],
  ['kimi', 'kimi'], ['hunyuan', 'hunyuan'], ['hy3', 'hunyuan'], ['hy', 'hunyuan'],
  ['auto-chat', 'auto'], ['auto', 'auto'], ['default-model', 'auto'],
  ['glm', 'glm'], ['minimax', 'minimax'],
  ['fast-model', 'fast'], ['balanced-model', 'balanced'], ['primary-model', 'primary'], ['deep-model', 'deep'],
  ['default', 'default'],
]

function iconKeyBySubstring(text) {
  if (!text) return ''
  // WorkBuddy：名字含 gpt 时把整个字符串替换成 openai 再匹配。
  const query = text.includes('gpt') ? 'openai' : text
  for (const [needle, icon] of MODEL_ICON_SUBSTRING) {
    if (query.includes(needle)) return icon
  }
  return ''
}

/**
 * 按 WorkBuddy getLocalModelIcon / getModelIcon 的规则为模型挑选内置品牌图标。
 * 返回图标键：auto/hunyuan/minimax/deepseek/kimi/glm/openai/anthropic/gemini/grok/fast/balanced/primary/deep/default。
 */
export function modelIconKey(modelId, modelName) {
  try {
    const id = String(modelId || '').toLowerCase()
    const name = String(modelName || '').toLowerCase()
    // WorkBuddy 的 EKe 表：这三个 id 直接走专用图标。
    if (id === 'fast-model') return 'fast'
    if (id === 'balanced-model') return 'balanced'
    if (id === 'deep-model') return 'deep'
    // Step-5 / MiMo 的官方远程图标是彩色图；插件为它们提供单色 official 轮廓以适配深浅主题。
    if (id === 'step-5' || name === 'step-5') return 'step'
    if (id.includes('mimo') || name.includes('mimo')) return 'mimo'
    if (id.includes('qwen') || name.includes('qwen')) return 'qwen'
    // WorkBuddy 先判断 kimi，再判断 grok/xai。
    if (id.includes('kimi') || name.includes('kimi')) return 'kimi'
    if (id.includes('grok') || id.includes('xai') || name.includes('grok') || name.includes('xai')) return 'grok'
    // getModelIcon(id, undefined, undefined, id)：先按 id 精确键，再按 id 子串；
    // 没有命中时再按显示名重试；最后退回 default。
    let key = MODEL_ICON_EXACT[id] || iconKeyBySubstring(id)
    if (!key || key === 'default') key = MODEL_ICON_EXACT[name] || iconKeyBySubstring(name) || key
    return key || 'default'
  } catch {
    return 'default'
  }
}

/** 与 WorkBuddy 一致的模型图标 key（供 model-meta 接口直出，避免各端重复推导）。 */
export function modelIconUrl(model) {
  const url = model && typeof model.iconUrl === 'string' ? model.iconUrl : ''
  return url && !url.startsWith('data:') ? url : ''
}

// ---- 免费/付费双线路（WorkBuddy productFeaturesConfig.ModelRateLimitCap） ----

// 当前 WorkBuddy 已知的免费/付费线路；仅在本地产品和在线 /models 都拿不到配置时兜底。
const BUILTIN_PAID_LINES = [
  { freeId: 'hy4.1-flash', paidId: 'hy4.1-flash-paid', displayName: 'Hy4.1 flash', allowPaidSwitch: true },
]

function rawPaidLines(config) {
  // 完全没有配置来源（文件缺失且在线接口不可用）时返回 null，允许走内置兜底；
  // 有配置但明确没有 ModelRateLimitCap.lines 时返回 []，表示功能关闭，不触发兜底。
  if (config === null || config === undefined) return null
  try {
    if (typeof config !== 'object') return null
    const pfc = config.productFeaturesConfig
    const cap = (pfc && typeof pfc === 'object' ? pfc.ModelRateLimitCap : undefined)
      ?? (typeof config.ModelRateLimitCap === 'object' ? config.ModelRateLimitCap : undefined)
    return cap && Array.isArray(cap.lines) ? cap.lines : []
  } catch {
    // 配置对象异常（例如被不可控代码注入的 getter 抛错）时按“没有配置”处理，走内置兜底。
    return null
  }
}

/**
 * 从 WorkBuddy 产品配置里取 allowPaidSwitch 的双线路定义。
 * 配置缺失/异常时不启用（没有配置就无法确认允许付费切换），不再走内置兜底。
 */
function paidLinesOf(config) {
  try {
    const lines = rawPaidLines(config) || []
    return lines.filter((l) => {
      try {
        return l
          && typeof l === 'object'
          && l.allowPaidSwitch === true
          && typeof l.freeId === 'string' && l.freeId
          && typeof l.paidId === 'string' && l.paidId
      } catch { return false }
    })
  } catch {
    return []
  }
}

/** 某个模型（freeId）在免费额度触顶后应切换到的 paidId；没有配置返回 null。 */
export function paidFallbackFor(modelId, config) {
  try {
    const id = String(modelId || '').replace(/^workbuddy\//, '')
    if (!id) return null
    const line = paidLinesOf(config).find((l) => l.freeId === id)
    return line ? line.paidId : null
  } catch { return null }
}

/** WorkBuddy 用错误码 6004 表示「当前模型免费额度已达上限」（可切付费线路继续）。 */
export function isRateLimitCapError(error) {
  try {
    if (!error) return false
    const code = Number(error.bizCode ?? error.code)
    if (code === 6004) return true
    // 个别响应可能没有 code，只带 WorkBuddy 官方英文/中文 6004 文案。
    const message = String(error.message || '')
    return /daily usage limit/i.test(message) || /今日.*(?:使用量|用量).*(?:上限|限额)/.test(message)
  } catch { return false }
}

/**
 * 免费额度用完期间，把 freeId 的显示元数据整体换成 paidId 的最新元数据
 * （WorkBuddy 的规则：切付费后倍率按付费线路，免费促销标签去掉，繁忙度也用付费线路的）。
 * @param meta buildModelMeta 的结果（包含 freeId 和 paidId）
 * @param config 产品配置（含 ModelRateLimitCap 双线路）
 * @param isCapHit (freeId) => boolean，由调用方传入当前 cap-hit 状态
 */
export function applyPaidFallbackDisplay(meta, config, isCapHit) {
  if (!meta || typeof meta !== 'object' || typeof isCapHit !== 'function') return meta
  try {
    const out = { ...meta }
    for (const id of Object.keys(out)) {
      try {
        if (!isCapHit(id)) continue
        const paidId = paidFallbackFor(id, config)
        if (!paidId || !out[paidId] || typeof out[paidId] !== 'object') continue
        out[id] = { ...out[paidId], paidFallback: true, paidModelId: paidId }
      } catch { /* 单个模型切换失败时保持原显示 */ }
    }
    return out
  } catch {
    return meta
  }
}

/**
 * 按 WorkBuddy 的 filterVisiblePaidLineModels 规则隐藏付费行：
 * 只要配置了 freeId + paidId 且两个模型都在当前列表里，就只展示免费行，paidId 仅作内部回退。
 * 与 allowPaidSwitch 无关（WorkBuddy 同样无条件隐藏 paid 行）。
 */
export function filterVisiblePaidModels(models, config) {
  if (!Array.isArray(models) || models.length === 0) return models
  try {
    const lines = rawPaidLines(config) ?? BUILTIN_PAID_LINES
    const ids = new Set(models.map((m) => m && m.id).filter(Boolean))
    const paid = new Set((Array.isArray(lines) ? lines : [])
      .filter((l) => l && typeof l === 'object'
        && typeof l.freeId === 'string' && l.freeId && typeof l.paidId === 'string' && l.paidId
        && ids.has(l.freeId) && ids.has(l.paidId))
      .map((l) => l.paidId))
    return paid.size ? models.filter((m) => !paid.has(m && m.id)) : models.slice()
  } catch {
    // 配置异常时保持原始模型列表，至少不影响模型可选。
    return models.slice()
  }
}
