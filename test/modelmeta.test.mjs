import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formatCredits, parseBadgeTag, badgesFromTags, isPromotionActive, primaryPromotion,
  promotionBadge, promotionDiscount, buildModelMeta, busyLabel,
  paidFallbackFor, isRateLimitCapError, applyPaidFallbackDisplay, filterVisiblePaidModels, modelIconKey,
} from '../lib/modelmeta.js'

test('formatCredits 把 "x0.29 credits" 变成 "0.29x"', () => {
  assert.equal(formatCredits('x0.29 credits'), '0.29x')
  assert.equal(formatCredits('x0.00 credits'), '0.00x')
  assert.equal(formatCredits('x1.20'), '1.20x')
  assert.equal(formatCredits(''), '')
  assert.equal(formatCredits(undefined), '')
})

test('parseBadgeTag 解析 badge:<文字>:<#hex>，忽略非 badge 标签', () => {
  assert.deepEqual(parseBadgeTag('badge:限时免费:#FF0000'), { text: '限时免费', color: '#FF0000', tone: 'warning' })
  assert.deepEqual(parseBadgeTag('badge:夜间折扣:#1E90FF'), { text: '夜间折扣', color: '#1E90FF', tone: 'info' })
  assert.deepEqual(parseBadgeTag('badge:订阅优先:#009273'), { text: '订阅优先', color: '#009273', tone: 'success' })
  assert.equal(parseBadgeTag('craft'), null)
  assert.equal(parseBadgeTag('badge:坏:#zzz'), null)
  assert.equal(badgesFromTags(['craft', 'badge:限时免费:#FF0000', 'badge:限时免费:#FF0000']).length, 1)
})

test('isPromotionActive 处理有效期 / daily 时段 / enabled', () => {
  const p = { enabled: true, schedule: { validFrom: '2026-12-01T00:00:00+08:00', validUntil: '2027-02-01T00:00:00+08:00', timezone: 'Asia/Shanghai' } }
  assert.equal(isPromotionActive(p, new Date('2026-12-29T12:00:00+08:00')), true)
  assert.equal(isPromotionActive(p, new Date('2027-02-02T12:00:00+08:00')), false)
  const night = { enabled: true, schedule: { daily: [{ start: '23:00', end: '7:50' }], timezone: 'Asia/Shanghai' } }
  assert.equal(isPromotionActive(night, new Date('2026-12-29T23:30:00+08:00')), true)
  assert.equal(isPromotionActive(night, new Date('2026-12-29T12:00:00+08:00')), false)
  assert.equal(isPromotionActive({ ...night, enabled: false }), false)
})

test('promotionBadge / promotionDiscount 处理含折扣的促销', () => {
  const promo = {
    modelIds: ['hy4.1-flash'], priority: 200, enabled: true, kind: 'discount',
    badge: { color: '#FF0000', display: 'activeOnly', label: '限时免费' },
    discount: { discountedCredits: '0x', displayMode: 'replace', factor: 0 },
    schedule: { validFrom: '2026-12-01T00:00:00+08:00', validUntil: '2027-02-01T00:00:00+08:00' },
  }
  const now = new Date('2026-12-29T12:00:00+08:00')
  assert.equal(primaryPromotion([promo], 'hy4.1-flash', now), promo)
  assert.equal(primaryPromotion([promo], 'glm-5.3', now), undefined)
  assert.deepEqual(promotionBadge(promo, now).text, '限时免费')
  assert.deepEqual(promotionDiscount(promo).displayMode, 'replace')
  assert.equal(promotionDiscount(promo).discounted, '0.00x')
})

test('buildModelMeta 汇总 credits/badges/busy 并让促销覆盖 credits', () => {
  const catalog = {
    models: [
      { id: 'hy4.1-flash', name: 'Hy4.1 flash', credits: 'x0.00 credits', tags: ['badge:限时免费:#FF0000'], descriptionZh: '描述', contextWindow: { defaultLength: 300000 } },
      { id: 'glm-5.2', name: 'GLM-5.2', credits: 'x0.79 credits', tags: ['craft', 'badge:夜间折扣:#1E90FF'] },
      { id: 'glm-5.3', name: 'GLM-5.3', credits: 'x0.69 credits', tags: ['craft'] },
    ],
    modelPromotions: [
      { id: 'p1', modelIds: ['hy4.1-flash'], priority: 200, enabled: true, badge: { color: '#FF0000', display: 'activeOnly', label: '限时免费' }, discount: { discountedCredits: '0x', displayMode: 'replace', factor: 0 }, schedule: { validFrom: '2026-12-01T00:00:00+08:00', validUntil: '2027-02-01T00:00:00+08:00' } },
    ],
  }
  const meta = buildModelMeta(catalog, { 'hy4.1-flash': 'normal', 'glm-5.3': 'idle' }, new Date('2026-12-29T12:00:00+08:00'))
  assert.equal(meta['hy4.1-flash'].credits, '0.00x')
  assert.equal(meta['hy4.1-flash'].busy, 'normal')
  assert.equal(meta['hy4.1-flash'].description, '描述')
  assert.equal(meta['hy4.1-flash'].badges[0].text, '限时免费')
  assert.equal(meta['glm-5.2'].credits, '0.79x')
  assert.equal(meta['glm-5.2'].badges[0].text, '夜间折扣')
  assert.equal(meta['glm-5.3'].busy, 'idle')
  assert.equal(meta['glm-5.3'].badges.length, 0)
  assert.equal(busyLabel('normal'), '空闲')
  assert.equal(busyLabel('congested'), '极度拥堵')
})

test('buildModelMeta 合并 WorkBuddy 产品配置中的 new、订阅优先和带图标促销', () => {
  const icon = 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='
  const catalog = {
    models: [
      { id: 'hy4.1-flash', credits: 'x0.00 credits', tags: ['badge:限时免费:#FF0000'] },
      { id: 'glm-5.2', credits: 'x0.79 credits', tags: ['badge:夜间折扣:#1E90FF'] },
      { id: 'glm-5.3', credits: 'x0.69 credits', tags: ['craft'] },
    ],
    modelPromotions: [
      {
        id: 'hy4-flash-free-trial-202612', modelIds: ['hy4.1-flash'], priority: 200, enabled: true,
        badge: { color: '#FF0000', display: 'activeOnly', label: '限时免费' },
        discount: { discountedCredits: '0x', displayMode: 'replace', factor: 0 },
        schedule: { validFrom: '2026-12-01T00:00:00+08:00', validUntil: '2027-02-01T00:00:00+08:00' },
      },
    ],
  }
  const productConfig = {
    models: [
      { id: 'hy4.1-flash', tags: ['badge:new:#FF8C00'] },
      { id: 'glm-5.2', tags: ['craft'] },
      { id: 'glm-5.3', tags: ['craft'] },
    ],
    modelPromotions: [
      {
        id: 'glm-52-night-discount-202607', modelIds: ['glm-5.2'], priority: 100, enabled: true, kind: 'discount',
        badge: { color: '#009273', label: '夜间折扣', icon },
        schedule: { daily: [{ start: '23:00', end: '7:50' }], timezone: 'Asia/Shanghai' },
      },
      {
        id: 'glm-52-night-discount-daytime-badge-202607', modelIds: ['glm-5.2'], priority: 50, enabled: true, kind: 'discount',
        badge: { color: '#009273', label: '夜间折扣', icon },
        schedule: { daily: [{ start: '7:50', end: '23:00' }], timezone: 'Asia/Shanghai' },
      },
      {
        id: 'glm-5.3-subscription-priority-badge-202608', modelIds: ['glm-5.3'], priority: 100, enabled: true, kind: 'recommendation',
        badge: { color: '#009273', display: 'always', label: '订阅优先' },
      },
    ],
  }
  const now = new Date('2026-12-29T14:00:00+08:00')
  const meta = buildModelMeta(catalog, {}, now, productConfig)
  assert.deepEqual(meta['hy4.1-flash'].badges.map((b) => b.text), ['new', '限时免费'])
  assert.equal(meta['hy4.1-flash'].credits, '0.00x')
  // 同名 tag badge 被带图标的促销 badge 覆盖；白天走 daytime-badge 那条促销。
  assert.deepEqual(meta['glm-5.2'].badges.map((b) => b.text), ['夜间折扣'])
  assert.equal(meta['glm-5.2'].badges[0].icon, icon)
  assert.equal(meta['glm-5.2'].badges[0].color, '#009273')
  assert.equal(meta['glm-5.3'].badges[0].text, '订阅优先')
  // 重复 id 的促销只保留一份；夜间两条互补时段不会同时生效导致重复标签。
  assert.equal(meta['hy4.1-flash'].badges.length, 2)
})

test('promotionBadge：shortLabel 显式为空且带图标时只显示图标（WorkBuddy 规则）', () => {
  const icon = 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='
  const promo = {
    id: 'icon-only', modelIds: ['x'], priority: 10, enabled: true,
    badge: { shortLabel: '', label: '很长标签', color: '#FF0000', icon },
  }
  const badge = promotionBadge(promo, new Date())
  assert.equal(badge.text, '')
  assert.equal(badge.icon, icon)
  assert.equal(badge.color, '#FF0000')
  // 没有图标时仍回落到 label，不会变空
  const noIcon = promotionBadge({ ...promo, badge: { shortLabel: '', label: '回落标签' } }, new Date())
  assert.equal(noIcon.text, '回落标签')
})

test('buildModelMeta 合并 modelTiers 标签并带 tier 级别（订阅优先等）', () => {
  const catalog = {
    models: [
      { id: 'glm-5.3', credits: 'x0.69 credits', tags: ['craft'] },
      { id: 'glm-5.4', credits: 'x0.69 credits', tags: [] },
    ],
    modelPromotions: [],
  }
  const productConfig = {
    models: [{ id: 'glm-5.3', tags: ['craft'] }, { id: 'glm-5.4', tags: [] }],
    modelTiers: [
      { id: 'tier-std', enabled: true, modelIds: ['glm-5.3'], priority: 20, tier: 'standard', badge: { label: '订阅优先' } },
      { id: 'tier-flagship', enabled: true, modelIds: ['glm-5.4'], priority: 30, tier: 'flagship', badge: { label: '旗舰优先' } },
      { id: 'tier-off', enabled: false, modelIds: ['glm-5.3'], priority: 99, tier: 'flagship', badge: { label: '不应出现' } },
    ],
  }
  const meta = buildModelMeta(catalog, {}, new Date('2026-12-29T14:00:00+08:00'), productConfig)
  assert.equal(meta['glm-5.3'].badges[0].text, '订阅优先')
  assert.equal(meta['glm-5.3'].badges[0].tier, 'standard')
  assert.equal(meta['glm-5.4'].badges[0].text, '旗舰优先')
  assert.equal(meta['glm-5.4'].badges[0].tier, 'flagship')
})

test('busyLabel 覆盖所有繁忙级别，未知值安全返回空', () => {
  const cases = {
    idle: '空闲', normal: '空闲', busy: '轻微拥堵', congested: '极度拥堵', unavailable: '不可用',
    unknown: '', '': '', unexpected: '',
  }
  for (const [level, expected] of Object.entries(cases)) assert.equal(busyLabel(level), expected, level)
})

test('paidFallbackFor：仅 allowPaidSwitch 且 freeId 匹配时返回 paidId', () => {
  const config = {
    productFeaturesConfig: {
      ModelRateLimitCap: {
        lines: [
          { allowPaidSwitch: true, displayName: 'Hy4.1 flash', freeId: 'hy4.1-flash', paidId: 'hy4.1-flash-paid' },
          { allowPaidSwitch: false, freeId: 'off-free', paidId: 'off-paid' },
        ],
      },
    },
  }
  assert.equal(paidFallbackFor('hy4.1-flash', config), 'hy4.1-flash-paid')
  assert.equal(paidFallbackFor('workbuddy/hy4.1-flash', config), 'hy4.1-flash-paid')
  assert.equal(paidFallbackFor('hy4.1-flash-paid', config), null)
  assert.equal(paidFallbackFor('off-free', config), null)
  // 产品配置和在线配置都拿不到时，使用当前已知线路兜底
  assert.equal(paidFallbackFor('hy4.1-flash', null), 'hy4.1-flash-paid')
  // 有配置但明确没有 ModelRateLimitCap.lines 时，视为功能关闭，不启用内置兜底
  assert.equal(paidFallbackFor('hy4.1-flash', { productFeaturesConfig: {} }), null)
})

test('isRateLimitCapError：识别 WorkBuddy 6004 和对应文案', () => {
  assert.equal(isRateLimitCapError({ code: 6004 }), true)
  assert.equal(isRateLimitCapError({ bizCode: '6004' }), true)
  assert.equal(isRateLimitCapError(new Error('The current model daily usage limit has been reached.')), true)
  assert.equal(isRateLimitCapError({ code: 6003, message: 'hourly usage limit' }), false)
  assert.equal(isRateLimitCapError(null), false)
})

test('applyPaidFallbackDisplay：免费额度用完后整体切到 paid 线路的最新显示', () => {
  const meta = {
    'hy4.1-flash': {
      credits: '0.00x', badges: [{ text: 'new' }, { text: '限时免费' }], busy: 'congested',
      description: 'free描述',
    },
    'hy4.1-flash-paid': {
      credits: '0.03x', badges: [{ text: 'new' }], busy: 'idle',
      description: 'paid描述',
    },
  }
  const config = {
    productFeaturesConfig: {
      ModelRateLimitCap: {
        lines: [{ allowPaidSwitch: true, displayName: 'Hy4.1 flash', freeId: 'hy4.1-flash', paidId: 'hy4.1-flash-paid' }],
      },
    },
  }
  const shown = applyPaidFallbackDisplay(meta, config, (id) => id === 'hy4.1-flash')
  assert.equal(shown['hy4.1-flash'].credits, '0.03x')
  assert.deepEqual(shown['hy4.1-flash'].badges.map((b) => b.text), ['new'])
  assert.equal(shown['hy4.1-flash'].busy, 'idle')
  assert.equal(shown['hy4.1-flash'].description, 'paid描述')
  assert.equal(shown['hy4.1-flash'].paidFallback, true)
  assert.equal(shown['hy4.1-flash'].paidModelId, 'hy4.1-flash-paid')
  const free = applyPaidFallbackDisplay(meta, config, () => false)
  assert.equal(free['hy4.1-flash'].credits, '0.00x')
  assert.equal(free['hy4.1-flash'].paidFallback, undefined)
})

test('filterVisiblePaidModels：按配置通用隐藏任意免费/付费模型的 paid 行', () => {
  const models = [{ id: 'a' }, { id: 'a-paid' }, { id: 'b' }, { id: 'b-paid' }, { id: 'c' }]
  const config = {
    productFeaturesConfig: {
      ModelRateLimitCap: {
        lines: [
          { freeId: 'a', paidId: 'a-paid', allowPaidSwitch: true },
          { freeId: 'b', paidId: 'b-paid', allowPaidSwitch: false },
          { freeId: 'missing', paidId: 'missing-paid' },
        ],
      },
    },
  }
  assert.deepEqual(filterVisiblePaidModels(models, config).map((m) => m.id), ['a', 'b', 'c'])
  assert.deepEqual(filterVisiblePaidModels(models, null).map((m) => m.id), ['a', 'a-paid', 'b', 'b-paid', 'c'])
  // 没有配置时内置兜底仍能隐藏已知的 hy4.1-flash-paid
  assert.deepEqual(
    filterVisiblePaidModels([{ id: 'hy4.1-flash' }, { id: 'hy4.1-flash-paid' }], null).map((m) => m.id),
    ['hy4.1-flash'],
  )
})

test('modelIconKey：按 WorkBuddy 品牌图标规则从模型 ID/名称推导图标', () => {
  const cases = [
    ['auto', 'Auto', 'auto'],
    ['hy4std', 'Hy4', 'hunyuan'],
    ['hy4.1-flash', 'Hy4.1 flash', 'hunyuan'],
    ['hy4.1-flash-paid', 'Hy4.1 flash', 'hunyuan'],
    ['minimax-m4', 'MiniMax-M4', 'minimax'],
    ['minimax-m3.1-flash', 'MiniMax-M3.1-Flash', 'minimax'],
    ['qwen4-max', 'Qwen4-Max', 'qwen'],
    ['deepseek-v4.1-flash', 'DeepSeek-V4.1-Flash', 'deepseek'],
    ['deepseek-v4-pro', 'DeepSeek-V4-Pro', 'deepseek'],
    ['kimi-k3.2-flash', 'Kimi-K3.2-Flash', 'kimi'],
    ['kimi-k3-1', 'Kimi-K3-1', 'kimi'],
    ['glm-5.4', 'GLM-5.4', 'glm'],
    ['glm-5.3', 'GLM-5.3', 'glm'],
    ['space-bunny', 'Space-Bunny', 'default'],
    ['step-5', 'Step-5', 'step'],
    ['mimo-v2.6-pro', 'MiMo-V2.6-Pro', 'mimo'],
    ['hunyuan-2.0-instruct', 'Hunyuan-2.0-Instruct', 'hunyuan'],
    ['grok-4', 'Grok-4', 'grok'],
    ['xai-grok', 'Grok', 'grok'],
    ['fast-model', 'Fast', 'fast'],
    ['balanced-model', 'Balanced', 'balanced'],
    ['deep-model', 'Deep', 'deep'],
    ['gpt-4o', 'GPT-4o', 'openai'],
    ['claude-4', 'Claude-4', 'anthropic'],
    ['gemini-2', 'Gemini-2', 'gemini'],
    ['unknown', 'Unknown', 'default'],
    [null, null, 'default'],
  ]
  for (const [id, name, expected] of cases) {
    assert.equal(modelIconKey(id, name), expected, String(id))
  }
})

test('buildModelMeta 带出 iconUrl/iconKey，并忽略 data: 图标地址', () => {
  const remote = 'https://download.codebuddy.cn/codebuddy/ide/model-icons/qwen4-max-icon.svg'
  const local = 'https://example.test/glm.svg'
  const catalog = {
    models: [
      { id: 'qwen4-max', name: 'Qwen4-Max', iconUrl: remote },
      { id: 'hy4.1-flash', name: 'Hy4.1 flash', iconUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' },
      { id: 'glm-5.4', name: 'GLM-5.4' },
    ],
  }
  const meta = buildModelMeta(catalog, {}, new Date(), { models: [{ id: 'glm-5.4', iconUrl: local }] })
  assert.equal(meta['qwen4-max'].iconUrl, remote)
  assert.equal(meta['qwen4-max'].iconKey, 'qwen')
  assert.equal(meta['hy4.1-flash'].iconUrl, '')
  assert.equal(meta['hy4.1-flash'].iconKey, 'hunyuan')
  assert.equal(meta['glm-5.4'].iconUrl, local)
  assert.equal(meta['glm-5.4'].iconKey, 'glm')
})
