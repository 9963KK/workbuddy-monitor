/**
 * workbuddy-monitor — WorkBuddy 用量监控（积分）+ 可选的原生 LLM 供应商。
 *
 * 防御式设计：所有对外部包的引用都是「可选 + 失败降级」，任何一处缺失或改名都不会让 entry 激活失败。
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { WorkBuddyAdapter } from './adapter.js'
import { MODELS, DEFAULT_MODEL_IDS } from './catalog.js'
import { installLiveSection } from './compat.js'
import { listAccounts, setMode, setActiveAccount, setAutoRotate, getAuth, listFreshAccounts, startLogin, loginPoll, fetchAccount, addAccount, fetchCheckinStatus, claimDailyCheckin, fetchModelCatalog, fetchModelBusy, readWorkBuddyProductConfig, enterpriseIdOf, accountScopeOf, currentAccountScope, currentEnterpriseId } from './auth.js'
import { buildModelMeta, applyPaidFallbackDisplay, filterVisiblePaidModels } from './modelmeta.js'
import { isCapHit } from './paidstate.js'
import { readMode, writeMode, detectMagpie, MAGPIE_INSTALL_URL } from './mode.js'
import { envStatus, isNewerVersion, latestPluginVersion } from './version.js'
import { snapshot } from './snapshot.js'

export const name = 'workbuddy-provider'
export const inject = ['llm', 'webServer']

/** 可选加载 schemastery：link 安装 / 依赖改名 / 未来版本都能降级而不是炸掉。 */
function loadSchemaLib() {
  const home = process.env.DSH_HOME || path.join(os.homedir() || process.env.HOME || '', '.dsh')
  const bases = [import.meta.url]
  try {
    for (const n of fs.readdirSync(path.join(home, 'profiles'))) bases.push(pathToFileURL(path.join(home, 'profiles', n, 'package.json')).href)
  } catch {}
  for (const base of bases) {
    try {
      const req = createRequire(base)
      const m = req('@deepseek-ai/schemastery')
      const z = m && (m.default ?? m)
      if (z && typeof z.object === 'function') return z
    } catch {}
  }
  return null
}

const z = loadSchemaLib()

export const Config = z
  ? z.object({
    displayName: z.string().default('WorkBuddy'),
    knownModels: z.array(z.string()).default(DEFAULT_MODEL_IDS),
    defaultContextWindow: z.number().default(1000000),
    maxTokens: z.number().default(128000),
  })
  : undefined

export { WorkBuddyAdapter }

/** 把内部模型列表投影为 LLM 模型发现接口的结果（兼容 0.2.x 旧字段）。 */
export function discoveryModels(models) {
  return models.map((m) => ({
    provider: 'workbuddy',
    id: m.id,
    name: m.name,
    inputModalities: (m.inputModalities || ['text']).slice(),
    // DSH 0.2.3-alpha.4 和 0.3.0-rc.4 的 LlmDiscoveredModel 使用 contextWindow / maxTokens；
    // 同时保留旧字段，避免仍在用 0.2.x 的宿主丢失上下文元数据。
    contextWindow: m.contextWindow,
    maxTokens: m.maxTokens,
    context: { contextWindow: m.contextWindow },
    defaultMaxTokens: m.maxTokens,
  }))
}

function checkinLogPath() {
  return path.join(os.homedir() || process.env.HOME || '', '.config', 'dsh-workbuddy-credits', 'checkin.json')
}
function readCheckinLog() {
  try { return JSON.parse(fs.readFileSync(checkinLogPath(), 'utf8')) } catch { return null }
}
function writeCheckinLog(v) {
  try { fs.mkdirSync(path.dirname(checkinLogPath()), { recursive: true }); fs.writeFileSync(checkinLogPath(), JSON.stringify(v, null, 2)) } catch {}
}

function markerPath() {
  return path.join(os.homedir() || process.env.HOME || '', '.config', 'dsh-workbuddy-credits', 'dsh-version.json')
}

/** 记录一次环境快照，供定时任务/排查使用。 */
function writeEnvMarker(env) {
  try {
    fs.mkdirSync(path.dirname(markerPath()), { recursive: true })
    fs.writeFileSync(markerPath(), JSON.stringify(env, null, 2))
  } catch {}
}

export function apply(ctx, config) {
  try {
    applyInner(ctx, config)
  } catch (error) {
    // 绝不因为我们的问题让宿主 entry 激活失败
    ctx.logger?.warn?.('[workbuddy] apply degraded: ' + (error && error.message ? error.message : error))
  }
}

function applyInner(ctx, config) {
  const cfg = config || {}
  // 模型 id 直接用裸名（deepseek-v4.1-flash），provider 已经是 "workbuddy"，
  // 再拼前缀会变成 workbuddy/workbuddy/xxx 这种重复显示。旧版 knownModels 里若残留
  // "workbuddy/" 前缀，这里统一剥掉做兼容。
  const known = Array.isArray(cfg.knownModels) && cfg.knownModels.length ? cfg.knownModels : DEFAULT_MODEL_IDS
  const allModels = known.map((full) => {
    const bare = String(full).replace(/^workbuddy\//, '')
    const meta = MODELS.find((m) => m.id === bare) || { id: bare }
    return {
      id: bare,
      name: meta.name || bare,
      contextWindow: meta.contextWindow || cfg.defaultContextWindow || 1000000,
      maxTokens: meta.maxTokens || cfg.maxTokens || 128000,
      inputModalities: (meta.inputModalities || ['text']).slice(),
      reasoning: !!meta.reasoning,
    }
  })
  let models = allModels
  try {
    // WorkBuddy 的规则：同一个模型有 freeId + paidId 时只展示免费行，paid 行只做内部回退。
    models = filterVisiblePaidModels(allModels, readWorkBuddyProductConfig(currentEnterpriseId()))
  } catch { /* 没有产品配置时保持原列表 */ }
  const connection = () => ({
    displayName: cfg.displayName || 'WorkBuddy',
    models,
    defaultContextWindow: cfg.defaultContextWindow || 1000000,
    maxTokens: cfg.maxTokens || 128000,
  })
  // 最近一次 /models 返回（含 productFeaturesConfig.ModelRateLimitCap），本地配置缺失时兜底。
  // 与账号作用域绑定：切号或企业身份变化时自动失效，避免用上一个账号的目录。
  let lastCatalog = null
  let lastCatalogScope = ''
  const catalogForScope = (account) => {
    const scope = account ? accountScopeOf(account) : currentAccountScope()
    return lastCatalog && lastCatalogScope === scope ? lastCatalog : null
  }
  // 推理档位数据源：按需确保官方 /models 已加载；失败时返回 undefined，由 catalog 走内置兜底。
  let ensureCatalogModels = async () => {
    const c = catalogForScope()
    return c && Array.isArray(c.models) ? c.models : undefined
  }
  const adapter = new WorkBuddyAdapter({
    connection,
    dependencies: {
      resolveAttachments: () => ctx.get('attachments'),
      // 免费/付费双线路配置（ModelRateLimitCap），用于免费额度触顶时切到 paidId。
      productConfig: (account) => {
        // /models 的 productFeaturesConfig 是服务端最新值，优先使用；没有时再读本地产品配置（只认该账号企业）。
        // 注意：在线明确返回 productFeaturesConfig（即使没有 ModelRateLimitCap）也以在线为准，
        // 表示服务端没有启用免费/付费双线路，不能再用本地旧配置把功能“补回来”。
        const cat = catalogForScope(account)
        if (cat?.productFeaturesConfig && typeof cat.productFeaturesConfig === 'object') {
          return { productFeaturesConfig: cat.productFeaturesConfig }
        }
        try {
          const local = readWorkBuddyProductConfig(account ? enterpriseIdOf(account) : currentEnterpriseId())
          if (local) return local
        } catch {}
        return null
      },
      catalogModels: () => ensureCatalogModels(),
      // 免费额度用完后是否自动改用付费线路：由用户在用量面板里明确开启（默认关闭）。
      paidFallbackEnabled: () => readMode().paidFallback === true,
    },
    onImageError: (error) => ctx.logger?.warn?.('[workbuddy] image load failed: ' + (error && error.message ? error.message : error)),
  })
  ctx.llm.registerAdapter(['workbuddy'], adapter)
  ctx.llm.registerConfigurableProviders([{ provider: 'workbuddy', displayName: cfg.displayName || 'WorkBuddy', settingsNs: 'workbuddy-provider', settingsPath: [] }])
  try {
    ctx.llm.registerModelDiscovery('workbuddy-provider', async () => discoveryModels(models))
  } catch (error) {
    ctx.logger?.warn?.('[workbuddy] model discovery refused: ' + (error && error.message ? error.message : error))
  }
  if (Config) {
    ctx.inject(['settings'], (settingsCtx) => {
      try {
        installLiveSection(settingsCtx.settings, ctx, 'workbuddy-provider', Config, cfg, {})
      } catch (error) {
        ctx.logger?.warn?.('[workbuddy] settings section failed: ' + (error && error.message ? error.message : error))
      }
    })
  } else {
    ctx.logger?.warn?.('[workbuddy] schemastery 不可用，已跳过设置表单（模型列表不受影响）')
  }

  // ── 版本自检 ──
  const env0 = envStatus(ctx)
  writeEnvMarker(env0)
  if (env0.needsUpdate) {
    ctx.logger?.warn?.('[workbuddy] 需要检查更新：reason=' + env0.reason + ' dsh=' + (env0.dsh || 'unknown') + ' verified=' + JSON.stringify(env0.verified) + ' missing=' + JSON.stringify(env0.capabilities && env0.capabilities.missing))
  } else {
    ctx.logger?.info?.('[workbuddy] env ok: dsh=%s plugin=%s', env0.dsh || 'unknown', env0.plugin)
  }
  let latestCache = { at: 0, version: '' }
  const latestOnce = async () => {
    if (Date.now() - latestCache.at < 6 * 3600 * 1000) return latestCache.version
    latestCache = { at: Date.now(), version: await latestPluginVersion() }
    return latestCache.version
  }

  const sendJSON = (res, v) => { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(v)) }

  /** 对所有支持签到的账号跑一次签到：企业账号直接跳过，已签到的跳过，未签到的领取。 */
  const runCheckin = async (reason) => {
    const out = { at: Date.now(), reason, results: [] }
    try {
      const cands = await listFreshAccounts()
      for (const a of cands) {
        // 企业账号不支持签到：按 JWT 里的企业标识直接跳过，不再调用签到状态/领取接口。
        if (enterpriseIdOf(a)) {
          out.results.push({ name: a.name || a.id, status: 'unsupported', msg: '企业账号不支持签到', credit: 0 })
          continue
        }
        try {
          const st = await fetchCheckinStatus(a)
          if (st && st.active === false) {
            out.results.push({ name: a.name || a.id, status: 'unsupported', msg: '该账号未开启签到', streak: st.streak_days, credit: 0 })
            continue
          }
          if (st && st.today_checked_in) {
            out.results.push({ name: a.name || a.id, status: 'already', streak: st.streak_days, credit: st.today_credit })
            continue
          }
          const r = await claimDailyCheckin(a)
          out.results.push({ name: a.name || a.id, status: r.ok ? (r.already ? 'already' : 'claimed') : (r.unsupported ? 'unsupported' : 'failed'), msg: r.msg, credit: (r.data && r.data.today_credit) || st.daily_credit })
        } catch (e) {
          out.results.push({ name: a.name || a.id, status: 'error', msg: e && e.message ? e.message : String(e) })
        }
      }
    } catch (e) {
      out.results.push({ name: '-', status: 'error', msg: e && e.message ? e.message : String(e) })
    }
    writeCheckinLog(out)
    return out
  }

  const panel = async () => {
    const acc = listAccounts()
    let detected = false
    try { detected = await detectMagpie() } catch {}
    const env = envStatus(ctx)
    const latest = await latestOnce()
    const mode = readMode()
    let checkinStatus = null
    try {
      const account = await getAuth()
      if (account) checkinStatus = await fetchCheckinStatus(account)
    } catch {}
    return {
      ...acc,
      viaMagpie: mode.viaMagpie,
      paidFallback: mode.paidFallback === true,
      magpie: { detected, url: MAGPIE_INSTALL_URL },
      checkin: { enabled: mode.autoCheckin, status: checkinStatus, last: readCheckinLog() },
      env: { ...env, latestPlugin: latest, pluginOutdated: !!latest && isNewerVersion(latest, env.plugin) },
      capabilities: { imageInput: typeof ctx.get('attachments')?.readImageRequest === 'function' },
    }
  }

  const loginStates = new Map()
  // ── 模型选择器显示元数据（倍率 / 标签 / 繁忙）：同 WorkBuddy 客户端的模型接口 ──
  // 完成态与 in-flight 都按「实际请求账号」的作用域分隔：
  // 切号、刷新企业身份或无账号时不会复用旧账号的数据；失败也不回退到旧作用域的值。
  const modelMetaDone = new Map() // scope -> { at, data }
  const modelMetaInflight = new Map() // scope -> Promise
  let modelMetaSeq = 0
  const readModelMeta = async (force) => {
    // 先通过 getAuth() 解析本次实际使用的账号（可能刷新令牌并改变企业 ID），再用它计算作用域。
    const account = await Promise.resolve().then(() => getAuth()).catch(() => null)
    const scope = account ? accountScopeOf(account) : ''
    const done = modelMetaDone.get(scope)
    if (!force && done && Date.now() - done.at < 30000) return { scope, meta: done.data }
    const pending = modelMetaInflight.get(scope)
    if (!force && pending) return pending
    const seq = ++modelMetaSeq
    const task = (async () => {
      try {
        // paid 行被隐藏了，但它也要有最新繁忙度（切到付费显示时用），所以查全部模型 id。
        // 繁忙度失败不影响模型显示（busy 退化为 unknown）。
        const busyPromise = Promise.resolve()
          .then(() => fetchModelBusy(allModels.map((m) => m.id), account || undefined))
          .catch(() => ({}))
        let catalog = null
        let catalogError = null
        try { catalog = await fetchModelCatalog(account || undefined) } catch (error) { catalogError = error }
        let productConfig = null
        try { productConfig = readWorkBuddyProductConfig(account ? enterpriseIdOf(account) : '') } catch {}
        if (!catalog || typeof catalog !== 'object') {
          // 在线 /models 失败或返回异常：先用本机产品配置里的模型列表兜底，再不行才让接口返回失败
          // （前端此时退回普通模型名，不会报错/白屏）。
          if (productConfig && Array.isArray(productConfig.models) && productConfig.models.length) {
            catalog = { models: productConfig.models }
          } else if (catalogError) {
            throw catalogError
          } else {
            catalog = { models: [] }
          }
        }
        const busy = await busyPromise
        if (seq === modelMetaSeq) { lastCatalog = catalog; lastCatalogScope = accountScopeOf(account) }
        let baseMeta = {}
        try {
          baseMeta = buildModelMeta(catalog, busy, new Date(), productConfig)
        } catch (error) {
          ctx.logger?.warn?.('[workbuddy] model meta build failed: ' + (error && error.message ? error.message : error))
          try { baseMeta = buildModelMeta({ models: catalog.models }, {}, new Date(), null) } catch { baseMeta = {} }
        }
        // 免费/付费线路：在线 /models 的 productFeaturesConfig 优先；在线没有这个字段时才用本地配置。
        const onlinePfc = catalog.productFeaturesConfig
        const paidConfig = onlinePfc && typeof onlinePfc === 'object' && !Array.isArray(onlinePfc)
          ? { productFeaturesConfig: onlinePfc }
          : productConfig
        let meta = baseMeta
        try {
          // cap-hit 状态按当前账号作用域查询：只反映这个账号的免费额度是否用完。
          meta = applyPaidFallbackDisplay(baseMeta, paidConfig, (id) => isCapHit(id, Date.now(), scope))
        } catch (error) {
          // 付费线路显示切换失败时保留免费线路的显示，绝不影响模型列表。
          ctx.logger?.warn?.('[workbuddy] paid fallback display failed: ' + (error && error.message ? error.message : error))
        }
        modelMetaDone.set(scope, { at: Date.now(), data: meta })
        return { scope, meta }
      } finally {
        if (modelMetaInflight.get(scope) === task) modelMetaInflight.delete(scope)
      }
    })()
    modelMetaInflight.set(scope, task)
    return task.catch((error) => {
      if (error && typeof error === 'object') { try { error.scope = scope } catch {} }
      throw error
    })
  }
  ensureCatalogModels = async () => {
    const scoped = catalogForScope()
    if (scoped && Array.isArray(scoped.models) && scoped.models.length) return scoped.models
    try {
      // 首次解析模型元数据时等待官方 /models 就绪（readModelMeta 内部已有缓存与本地配置兜底）。
      // 超时或失败都只影响推理档位/倍率等元数据，不影响模型列表与对话请求。
      await Promise.race([
        readModelMeta(false),
        new Promise((resolve) => { const t = setTimeout(resolve, 6000); try { t.unref?.() } catch {} }),
      ])
    } catch (error) {
      ctx.logger?.warn?.('[workbuddy] reasoning catalog unavailable, using fallback: ' + (error && error.message ? error.message : error))
    }
    const after = catalogForScope()
    return after && Array.isArray(after.models) ? after.models : undefined
  }
  // 路由各自独立注册 + 记录 disposer：热重载（disable→enable）时旧实例的路由会被释放，
  // 也不会因为某一条路径重复而让后面的路由全部注册失败。
  const routeDisposers = []
  const route = (opts) => {
    try {
      // 热重载（disable→enable）会留下上一个实例的旧路由；宿主 register 对同名路径会抛错。
      // 先清掉本插件命名空间下同名的旧路由，保证重载后 handler 绑定的是当前活动 ctx。
      const table = opts.kind === 'exact' ? ctx.webServer?.exact : ctx.webServer?.prefixes
      if (table && typeof table.delete === 'function' && table.has(opts.path)) table.delete(opts.path)
      const d = ctx.webServer.register(opts)
      if (typeof d === 'function') routeDisposers.push(d)
    } catch (error) {
      ctx.logger?.warn?.('[workbuddy] route ' + opts.path + ' skipped: ' + (error && error.message ? error.message : error))
    }
  }
  try { ctx.effect(() => () => { for (const d of routeDisposers) { try { d() } catch {} } }) } catch {}
  try {
    // 用量快照（原 dsh-workbuddy-credits 的 GET /api/workbuddy-credits，合并进本插件）
    route({ kind: 'exact', path: '/api/workbuddy-credits', handler: async (req, res) => {
      try {
        const mode = readMode()
        const options = { mode: mode.viaMagpie ? 'magpie' : 'direct' }
        const payload = await snapshot(options)
        sendJSON(res, payload)
      } catch (error) {
        sendJSON(res, { ok: false, error: { message: error && error.message ? error.message : String(error) }, fetchedAt: new Date().toISOString() })
      }
    } })
    route({ kind: 'exact', path: '/api/dsh-workbuddy/panel', handler: async (req, res) => {
      try {
        if (req.method === 'POST') {
          let body = ''
          for await (const chunk of req) body += chunk
          let j = {}
          try { j = JSON.parse(body || '{}') } catch {}
          if (typeof j.viaMagpie === 'boolean') {
            if (j.viaMagpie && !(await detectMagpie())) return sendJSON(res, { ok: false, error: 'magpie-not-detected' })
            writeMode({ viaMagpie: j.viaMagpie })
          }
          if (typeof j.autoCheckin === 'boolean') writeMode({ autoCheckin: j.autoCheckin })
          if (typeof j.paidFallback === 'boolean') writeMode({ paidFallback: j.paidFallback })
          if (typeof j.active === 'string' && j.active) {
            // 「使用此账号」：切到 single 模式并把它设为当前账号（找不到就报错，不改状态）
            if (!setActiveAccount(j.active, true)) return sendJSON(res, { ok: false, error: 'account-not-found' })
          } else if (j.mode === 'roundrobin') {
            setAutoRotate()
          } else if (typeof j.mode === 'string') {
            setMode(j.mode, j.active)
          }
          if (j.checkinNow === true) await runCheckin('manual')
          return sendJSON(res, { ok: true, ...(await panel()) })
        }
        sendJSON(res, { ok: true, ...(await panel()) })
      } catch (e) {
        sendJSON(res, { ok: false, error: e && e.message ? e.message : String(e) })
      }
    } })
    route({ kind: 'exact', path: '/api/dsh-workbuddy/diag', handler: (req, res) => {
      sendJSON(res, { ok: true, attachments: typeof ctx.get('attachments')?.readImageRequest === 'function', provider: 'workbuddy', at: Date.now() })
    } })
    route({ kind: 'exact', path: '/api/dsh-workbuddy/model-meta', handler: async (req, res) => {
      try {
        const url = new URL(req.url || '/', 'http://localhost')
        const { scope, meta } = await readModelMeta(url.searchParams.get('fresh') === '1')
        sendJSON(res, { ok: true, at: Date.now(), scope, models: meta })
      } catch (e) {
        sendJSON(res, { ok: false, scope: (e && e.scope) || currentAccountScope(), error: e && e.message ? e.message : String(e) })
      }
    } })
    route({ kind: 'exact', path: '/api/dsh-workbuddy/login/start', handler: async (req, res) => {
      if (req.method !== 'POST') return sendJSON(res, { ok: false, error: 'method-not-allowed' })
      try { const s = await startLogin(); loginStates.set(s.state, Date.now()); sendJSON(res, { ok: true, state: s.state, url: s.authUrl }) }
      catch (e) { sendJSON(res, { ok: false, error: e && e.message ? e.message : String(e) }) }
    } })
    route({ kind: 'exact', path: '/api/dsh-workbuddy/login/poll', handler: async (req, res) => {
      try {
        let body = ''
        for await (const chunk of req) body += chunk
        let j = {}
        try { j = JSON.parse(body || '{}') } catch {}
        const state = j.state
        if (!state) return sendJSON(res, { ok: false, error: 'no-state' })
        const created = loginStates.get(state) || 0
        if (created && Date.now() - created > 300000) { loginStates.delete(state); return sendJSON(res, { ok: false, status: 'expired' }) }
        const r = await loginPoll(state)
        if (r.status === 'pending') return sendJSON(res, { ok: true, status: 'pending' })
        if (r.status === 'error') { loginStates.delete(state); return sendJSON(res, { ok: false, status: 'error', error: r.message }) }
        const t = r.token
        const domain = t.domain || 'www.workbuddy.cn'
        let acct = {}
        try { acct = await fetchAccount(state, t.accessToken, domain) } catch {}
        const now = Date.now()
        const acc = addAccount({
          id: acct.uid || t.uid || undefined,
          name: (j.name || acct.nickname || acct.nickName || acct.name || 'WorkBuddy'),
          access: t.accessToken,
          refresh: t.refreshToken || '',
          expires: t.expiresIn > 0 ? now + t.expiresIn * 1000 : (t.expiresAt || 0),
          refreshExpiresAt: t.refreshExpiresIn > 0 ? now + t.refreshExpiresIn * 1000 : (t.refreshExpiresAt || 0),
          domain,
          uid: acct.uid || t.uid || '',
          tokenType: t.tokenType || '',
        })
        loginStates.delete(state)
        sendJSON(res, { ok: true, status: 'done', account: acc, ...(await panel()) })
      } catch (e) { sendJSON(res, { ok: false, error: e && e.message ? e.message : String(e) }) }
    } })
  } catch (error) {
    ctx.logger?.warn?.('[workbuddy] routes failed: ' + (error && error.message ? error.message : error))
  }

  // 每日自动签到（开关打开时才动作；每 30 分钟检查一次，启动 15 秒后先跑一遍）
  const tick = () => { if (readMode().autoCheckin) runCheckin('tick').catch(() => {}) }
  const bootTimer = setTimeout(tick, 15000)
  bootTimer.unref?.()
  const interval = setInterval(tick, 30 * 60 * 1000)
  interval.unref?.()

  ctx.logger?.info?.('[workbuddy] provider "workbuddy" registered (%d models)', models.length)
}
