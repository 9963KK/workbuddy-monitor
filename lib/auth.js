/** WorkBuddy 直连取数 + 多账号令牌池（不经过 Magpie）。 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const BASE = 'https://copilot.tencent.com'
export const APP_VERSION = '5.9.3'
const UA = 'WorkBuddy/' + APP_VERSION
const DEFAULT_DOMAIN = 'www.workbuddy.cn'

function cfgDir() { return path.join(os.homedir() || process.env.HOME || '', '.config', 'dsh-workbuddy-credits') }
export function authPath() { return path.join(cfgDir(), 'auth.json') }
function accountsPath() { return path.join(cfgDir(), 'accounts.json') }

function readJson(p) { try { return JSON.parse(fs.readFileSync(p, 'utf8')) } catch { return null } }
function writeJson(p, v) { fs.mkdirSync(path.dirname(p), { recursive: true }); const t = p + '.tmp'; fs.writeFileSync(t, JSON.stringify(v, null, 2)); fs.renameSync(t, p); try { fs.chmodSync(p, 0o600) } catch {} }

function normAccount(a) {
  return {
    id: a.id || a.uid || ('acc-' + Date.now()),
    name: a.name || a.accountName || 'WorkBuddy',
    access: a.access || '',
    refresh: a.refresh || '',
    expires: a.expires || 0,
    refreshExpiresAt: a.refreshExpiresAt || 0,
    uid: a.uid || '',
    domain: a.domain || DEFAULT_DOMAIN,
    tokenType: a.tokenType || '',
  }
}

/** 账号池状态：{ mode:'roundrobin'|'single', active, accounts:[...], rr }。首次从旧 auth.json 迁移。 */
export function readState() {
  const s = readJson(accountsPath())
  if (s && Array.isArray(s.accounts)) return s
  const legacy = readJson(authPath())
  if (legacy && legacy.access) {
    const acc = normAccount({ ...legacy, id: legacy.uid || 'default', name: legacy.accountName || 'WorkBuddy' })
    const st = { mode: 'roundrobin', active: acc.id, accounts: [acc], rr: 0 }
    writeJson(accountsPath(), st)
    return st
  }
  return { mode: 'roundrobin', active: '', accounts: [], rr: 0 }
}
export function writeState(s) { writeJson(accountsPath(), s) }

export function addAccount(a) {
  const s = readState()
  const acc = normAccount(a)
  const i = s.accounts.findIndex((x) => x.id === acc.id || (acc.uid && x.uid === acc.uid))
  if (i >= 0) s.accounts[i] = { ...s.accounts[i], ...acc }
  else s.accounts.push(acc)
  if (!s.active) s.active = acc.id
  writeState(s)
  return acc
}

export function listAccounts() {
  const s = readState()
  return { mode: s.mode || 'roundrobin', active: selected(s)?.id || '', accounts: s.accounts.map((a) => ({ id: a.id, name: a.name, uid: a.uid, expires: a.expires })) }
}

export function setMode(mode, active) {
  const s = readState()
  if (mode === 'single' || mode === 'roundrobin') s.mode = mode
  if (typeof active === 'string' && active) s.active = active
  s.rr = 0
  writeState(s)
  return listAccounts()
}

/** 按 id / uid / 备注名（精确优先，其次包含，不区分大小写）找账号；找不到返回 null。 */
export function resolveAccount(s, key) {
  const q = String(key || '').trim()
  if (!q) return null
  const lower = q.toLowerCase()
  const name = (a) => String(a.name || '').toLowerCase()
  for (const match of [a => a.id === q, a => a.uid === q, a => name(a) === lower, a => name(a).includes(lower)]) {
    const hits = s.accounts.filter(match)
    if (hits.length) return hits.length === 1 ? hits[0] : null
  }
  return null
}

/** 把某个账号设为「当前账号」：切到 single 模式（仅使用指定账号）。找不到返回 null。 */
export function setActiveAccount(key, exactId = false) {
  const s = readState()
  const acc = exactId ? s.accounts.find(a => String(a.id) === key) : resolveAccount(s, key)
  if (!acc) return null
  s.mode = 'single'
  s.active = acc.id
  s.rr = 0
  writeState(s)
  return listAccounts()
}

/** 恢复「自动轮流」：每个请求按 rr 轮换账号。 */
export function setAutoRotate() {
  const s = readState()
  s.mode = 'roundrobin'
  s.rr = 0
  writeState(s)
  return listAccounts()
}

function baseHeaders() { return { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA } }
function meterHeaders(a) {
  return { ...baseHeaders(), authorization: 'Bearer ' + a.access, 'x-user-id': a.uid || '', 'x-domain': a.domain || DEFAULT_DOMAIN, 'x-product': 'SaaS', 'x-ide-type': 'WorkBuddy' }
}
async function wbFetch(pathname, opts) {
  const res = await fetch(BASE + pathname, { method: opts.method || 'GET', headers: opts.headers || baseHeaders(), body: opts.body === undefined ? undefined : JSON.stringify(opts.body), signal: AbortSignal.timeout(opts.timeout || 20000) })
  const text = await res.text(); let env = {}; try { env = JSON.parse(text) } catch {}
  return { status: res.status, ok: res.ok, env, text }
}
function dataOf(r) { if (!r.ok) throw new Error(`WorkBuddy HTTP ${r.status}${r.env && r.env.msg ? ': ' + r.env.msg : ''}`); const code = Number.parseInt(r.env && r.env.code, 10) || 0; if (code) throw new Error(`WorkBuddy 错误 ${code}: ${r.env.msg || ''}`); return r.env.data }

export function isFresh(a) { return !!a && typeof a.access === 'string' && a.access !== '' && (!a.expires || a.expires - Date.now() > 60000) }

export async function refreshAuth(a) {
  if (!a || !a.refresh) throw new Error('没有 refresh 令牌')
  const r = await wbFetch('/v2/plugin/auth/token/refresh', { method: 'POST', headers: { ...baseHeaders(), 'x-refresh-token': a.refresh, 'x-auth-refresh-source': 'plugin', 'x-domain': a.domain || DEFAULT_DOMAIN }, body: {} })
  const d = dataOf(r) || {}
  if (!d.accessToken) throw new Error('刷新未返回 accessToken')
  const now = Date.now()
  return { ...a, access: d.accessToken, refresh: d.refreshToken || a.refresh, expires: d.expiresIn > 0 ? now + d.expiresIn * 1000 : (d.expiresAt || a.expires), refreshExpiresAt: d.refreshExpiresIn > 0 ? now + d.refreshExpiresIn * 1000 : (d.refreshExpiresAt || a.refreshExpiresAt), domain: d.domain || a.domain || DEFAULT_DOMAIN, tokenType: d.tokenType || a.tokenType }
}

async function fresh(raw) {
  const a = normAccount(raw)
  if (isFresh(a) || !a.refresh) return a
  try {
    const next = await refreshAuth(a)
    // 网络等待期间可能已切号或推进轮询，只更新仍匹配的凭据。
    const state = readState()
    const i = state.accounts.findIndex(x => x.id === a.id && x.refresh === a.refresh)
    if (i >= 0) {
      state.accounts[i] = next
      writeState(state)
    }
    return next
  } catch { return a }
}

function selected(s) {
  return s.accounts.find(a => a.id === s.active) || (s.mode === 'single' ? null : s.accounts[0])
}

/** 仅直连模型请求推进轮询。在首次 await 前预留本次位置。 */
export async function getAuthCandidates() {
  const s = readState()
  if (s.mode === 'single') {
    const a = selected(s)
    return a ? [await fresh(a)] : []
  }
  const accounts = s.accounts
  if (accounts.length < 2) return Promise.all(accounts.map(fresh))
  const start = (s.rr || 0) % accounts.length
  s.rr = (start + 1) % accounts.length
  writeState(s)
  return Promise.all(accounts.slice(start).concat(accounts.slice(0, start)).map(fresh))
}

/** 全部账号签到独立于模型请求轮询。 */
export async function listFreshAccounts() {
  const s = readState()
  const a = selected(s)
  return Promise.all((a ? [a, ...s.accounts.filter(x => x !== a)] : s.accounts).map(fresh))
}

/** 展示账号和路由模式取自同一份状态，读取不推进轮询。 */
export async function displayAccount() {
  const s = readState()
  const a = selected(s)
  return { auth: a ? await fresh(a) : null, rotating: s.mode !== 'single' && s.accounts.length > 1 }
}
export async function getAuth() { return (await displayAccount()).auth }

const round2 = (n) => Math.round(n * 100) / 100
/** 只接受 JSON 数值或非空十进制数值字符串；布尔、null、空串等一律视为非法。 */
const finiteNumber = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN
  if (typeof v === 'string' && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v.trim())) {
    const n = Number(v)
    return Number.isFinite(n) ? n : NaN
  }
  return NaN
}

/** 只从当前 access JWT 的 claims 里读企业 ID（不验签，只用于选择计费接口）。
 * 不读取账号对象上的 enterpriseId/enterprise_id：normAccount() 会丢弃它们，手动持久化的旧值还可能绑定到新令牌。 */
export function enterpriseIdOf(a) {
  try {
    const part = String((a && a.access) || '').split('.')[1]
    if (!part) return ''
    const claims = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))
    return typeof claims?.enterprise_id === 'string' ? claims.enterprise_id : ''
  } catch { return '' }
}

/**
 * 账号作用域键：把缓存、额度状态绑定到具体账号/企业（切号或 JWT 里的企业 ID 变化时失效）。
 * 只用于内存缓存的 key，不参与鉴权。
 */
export function accountScopeOf(a) {
  try {
    if (!a) return ''
    return String(a.id || a.uid || '') + '|' + enterpriseIdOf(a)
  } catch { return '' }
}

/** 当前选中账号的只读快照（不刷新令牌，给同步缓存 key 用）。 */
export function currentAccount() {
  try { return selected(readState()) || null } catch { return null }
}
/** 当前选中账号的作用域键（同步）。 */
export function currentAccountScope() {
  try { return accountScopeOf(currentAccount()) } catch { return '' }
}
/** 当前选中账号的企业 ID（同步，空字符串表示个人账号）。 */
export function currentEnterpriseId() {
  try { return enterpriseIdOf(currentAccount()) } catch { return '' }
}

/** 企业账号的用量走企业接口（官方桌面客户端同样用 X-Enterprise-Id 请求）。 */
async function fetchEnterpriseCredits(a, enterpriseId) {
  const r = await wbFetch('/v2/billing/meter/get-enterprise-user-usage', {
    method: 'POST', headers: { ...meterHeaders(a), 'X-Enterprise-Id': enterpriseId }, body: {},
  })
  const data = dataOf(r) || {}
  // 官方客户端读 limitNum / credit，另一条旧调用路径用 limit_num / used_num；两种都接受。
  const total = finiteNumber(data.limitNum ?? data.limit_num)
  const used = finiteNumber(data.credit ?? data.used_num)
  const resetsAt = typeof data.cycleResetTime === 'string' ? data.cycleResetTime
    : typeof data.cycle_reset_time === 'string' ? data.cycle_reset_time : undefined
  const amount = Number.isFinite(used) && used >= 0 ? round2(used) : null
  const credits = { name: 'Total credits', amount, limit: null, remaining: null }
  if (resetsAt) credits.resetsAt = resetsAt
  if (total === -1) {
    credits.unlimited = true
    credits.display = amount !== null ? amount + ' / 不限' : '不限'
    return { credits, creditWindows: [], plan: '企业账号', isPaid: null }
  }
  if (!Number.isFinite(total) || total < 0) {
    // 缺失、非法或其它负值保持未知；只有官方约定的 -1 代表无限额度。
    return { credits, creditWindows: [], plan: '企业账号', isPaid: null }
  }
  credits.limit = total
  if (amount !== null) {
    credits.remaining = round2(total - used)
    credits.display = amount + ' / ' + total
    if (total > 0) {
      credits.remainingPercent = round2(credits.remaining / total * 100)
      credits.usedPercent = round2(amount / total * 100)
    }
  }
  return { credits, creditWindows: [], plan: '企业账号', isPaid: null }
}

export async function fetchCredits(a0) {
  const a = a0 || (await getAuth())
  if (!a) throw new Error('WorkBuddy 未登录')
  const enterpriseId = enterpriseIdOf(a)
  if (enterpriseId) return fetchEnterpriseCredits(a, enterpriseId)
  const r = await wbFetch('/billing/meter/get-user-resource-summary', { method: 'POST', headers: meterHeaders(a), body: {} })
  const data = dataOf(r) || {}
  const pkgs = Array.isArray(data.Packages) ? data.Packages : []
  const groups = Array.isArray(data.CreditGroups) ? data.CreditGroups : []
  const number = v => (typeof v === 'number' || (typeof v === 'string' && v.trim())) ? Number(v) : NaN
  const sum = key => pkgs.reduce((n, p) => n + number(p?.[key]), 0)
  const total = sum('CycleTotalCapacity')
  const limit = Number.isFinite(total) && total > 0 ? total : undefined
  const used = pkgs.length ? sum('CycleUsedCapacity') : NaN
  const remain = pkgs.length ? sum('CycleRemainCapacity') : number(data.TotalCredits)
  const amount = Number.isFinite(used) ? round2(used) : null
  const remaining = Number.isFinite(remain) ? round2(remain) : null
  const credits = {
    name: 'Total credits', amount, limit, remaining,
    remainingPercent: limit && remaining !== null ? round2(remain / limit * 100) : undefined,
    usedPercent: limit && amount !== null ? round2(used / limit * 100) : undefined,
    display: amount !== null ? (limit ? amount + ' / ' + limit : String(amount)) : undefined,
  }
  const creditWindows = groups.flatMap(g => {
    const t = number(g?.CycleTotalCapacity)
    const u = number(g?.CycleUsedCapacity)
    if (!Number.isFinite(u) || !(t > 0 || u > 0)) return []
    const limit = Number.isFinite(t) && t > 0 ? t : undefined
    return [{
      name: g.Name || 'Credits', amount: round2(u), limit,
      remainingPercent: limit ? round2((t - u) / t * 100) : undefined,
      display: limit ? round2(u) + ' / ' + limit : String(round2(u)),
    }]
  })
  return { credits, creditWindows, plan: data.SubscriptionPackageName || '', isPaid: typeof data.IsPaidUser === 'boolean' ? data.IsPaidUser : null }
}

// ---- 登录（lib/login.js 用）----
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export function startLogin() {
  return wbFetch('/v2/plugin/auth/state?platform=workbuddy', { method: 'POST', headers: { ...baseHeaders(), 'x-no-authorization': 'true', 'x-no-user-id': 'true', 'x-no-enterprise-id': 'true', 'x-no-department-info': 'true' }, body: {} }).then((r) => {
    const d = dataOf(r) || {}
    if (!d.state || !d.authUrl) throw new Error('WorkBuddy 未返回登录地址')
    const url = new URL(d.authUrl)
    url.searchParams.set('version', APP_VERSION)
    url.searchParams.set('loginSessionId', crypto.getRandomValues(new Uint8Array(16)).reduce((s, x) => s + x.toString(16).padStart(2, '0'), ''))
    return { state: d.state, authUrl: url.toString() }
  })
}
export async function pollLoginToken(state, timeoutMs = 180000) {
  const deadline = Date.now() + timeoutMs; const q = encodeURIComponent(state)
  while (Date.now() < deadline) {
    const r = await wbFetch(`/v2/plugin/auth/token?state=${q}`, { method: 'GET', headers: baseHeaders() })
    if (r.ok) { const code = Number.parseInt(r.env && r.env.code, 10) || 0; const d = r.env && r.env.data; if (!code && d && d.accessToken) return d; if (code && code !== 11217) throw new Error(`登录失败 ${code}: ${r.env.msg || ''}`) }
    await sleep(2000)
  }
  throw new Error('登录超时')
}
export async function fetchAccount(state, access, domain) {
  const q = encodeURIComponent(state)
  const r = await wbFetch(`/v2/plugin/login/account?state=${q}`, { method: 'GET', headers: { ...baseHeaders(), authorization: 'Bearer ' + access, 'x-domain': domain || DEFAULT_DOMAIN, 'x-no-user-id': 'true', 'x-no-enterprise-id': 'true' } })
  return dataOf(r) || {}
}

/** 单次轮询登录令牌（给面板用，不阻塞）。 */
export async function loginPoll(state) {
  const q = encodeURIComponent(state)
  const r = await wbFetch(`/v2/plugin/auth/token?state=${q}`, { method: 'GET', headers: baseHeaders() })
  if (!r.ok) return { status: 'pending' }
  const code = Number.parseInt(r.env && r.env.code, 10) || 0
  const d = r.env && r.env.data
  if (!code && d && d.accessToken) return { status: 'done', token: d }
  if (code && code !== 11217) return { status: 'error', message: (r.env && r.env.msg) || ('code ' + code) }
  return { status: 'pending' }
}

// ---- 每日签到 ----
async function meterPost(pathname, a) {
  const r = await wbFetch(pathname, { method: 'POST', headers: meterHeaders(a), body: {} })
  const code = Number.parseInt((r.env && r.env.code), 10) || 0
  return { status: r.status, code, msg: (r.env && r.env.msg) || '', data: (r.env && r.env.data) || null }
}

/** 签到状态：{active, today_checked_in, streak_days, daily_credit, today_credit, ...} */
export async function fetchCheckinStatus(a0) {
  const a = a0 || (await getAuth())
  if (!a) throw new Error('WorkBuddy 未登录')
  const r = await meterPost('/v2/billing/meter/checkin-activity-status', a)
  if (r.code) throw new Error(`签到状态查询失败 ${r.code}: ${r.msg}`)
  return r.data || {}
}

/** 领取每日签到。已签到（10001）不算失败。 */
export async function claimDailyCheckin(a0) {
  const a = a0 || (await getAuth())
  if (!a) throw new Error('WorkBuddy 未登录')
  const r = await meterPost('/v2/billing/meter/daily-checkin', a)
  if (r.code === 0) return { ok: true, already: false, msg: r.msg || 'OK', data: r.data }
  if (r.code === 10001) {
    // 10001 既可能是「今天已签到」，也可能是「企业账号不支持该操作」等拒绝；按消息区分，避免把不能签显示成已签到。
    const unsupported = /不支持|企业账号|未开启|无法/.test(r.msg || '')
    if (unsupported) return { ok: false, already: false, unsupported: true, msg: r.msg || '该账号不支持签到', data: null }
    return { ok: true, already: true, msg: r.msg || '今天已签到', data: null }
  }
  return { ok: false, already: false, msg: `${r.code}: ${r.msg}`, data: null }
}

// ---- 模型选择器的显示元数据（倍率 / 标签 / 繁忙程度），与 WorkBuddy 客户端同源 ----

/** 账号的企业 ID：取 access JWT 的 enterprise_id claim（没有就是个人账号 personal）。 */
function enterpriseIdFromToken(a) {
  try {
    const claims = JSON.parse(Buffer.from(String(a?.access || '').split('.')[1] || '', 'base64url').toString('utf8'))
    return typeof claims?.enterprise_id === 'string' ? claims.enterprise_id : ''
  } catch { return '' }
}

/** 模型列表（/console/enterprises/<id>/models）——含 credits、tags、modelPromotions 等选择器显示字段。 */
export async function fetchModelCatalog(a0) {
  const a = a0 || (await getAuth())
  if (!a) throw new Error('WorkBuddy 未登录')
  const ent = enterpriseIdFromToken(a) || 'personal'
  const headers = {
    ...baseHeaders(), accept: 'application/json, text/plain, */*',
    authorization: 'Bearer ' + a.access, 'x-user-id': a.uid || '', 'x-domain': a.domain || DEFAULT_DOMAIN,
    'x-requested-with': 'XMLHttpRequest',
  }
  const r = await wbFetch(`/console/enterprises/${encodeURIComponent(ent)}/models`, { method: 'GET', headers })
  const j = r.env && r.env.data
  return j && typeof j === 'object' ? j : {}
}

/** 模型的繁忙程度：POST /v2/chat/busy { models: [...] } → { [model]: busy_level }。 */
export async function fetchModelBusy(modelIds, a0) {
  const a = a0 || (await getAuth())
  if (!a) return {}
  const ids = [...new Set((modelIds || []).filter((x) => typeof x === 'string' && x))].slice(0, 50)
  if (ids.length === 0) return {}
  const headers = {
    ...baseHeaders(), authorization: 'Bearer ' + a.access, 'x-user-id': a.uid || '',
    'x-domain': a.domain || DEFAULT_DOMAIN, 'x-product': 'SaaS', 'x-ide-type': 'WorkBuddy',
  }
  const r = await wbFetch('/v2/chat/busy', { method: 'POST', headers, body: { models: ids } })
  const out = {}
  for (const row of Array.isArray(r.env && r.env.data) ? r.env.data : []) {
    if (row && typeof row.model === 'string') out[row.model] = row.busy_level
  }
  return out
}

/**
 * 读取 WorkBuddy 桌面端本机解析好的产品配置（/v3/config 与内置 product.json 合并后的结果）。
 * 里面有 /models 没有的标签与促销，例如 hy4.1-flash 的 new、GLM 的 订阅优先、夜间折扣图标。
 * 只读本机最新快照，不修改 WorkBuddy 的任何文件；没有快照时返回 null，调用方退回 /models。
 *
 * 路径规则与 WorkBuddy 一致：WORKBUDDY_CONFIG_DIR / CODEBUDDY_CONFIG_DIR 优先，
 * 否则 os.homedir()/.workbuddy（Windows 即 %USERPROFILE%\\.workbuddy）；全部用 Node 的
 * path.join 处理分隔符，不写死 Mac/Linux 的 "/"。WorkBuddy 某些版本会把用户数据放在
 * rootDir/<userDir> 下，所以直接目录找不到时再找一层子目录。
 */
export function readWorkBuddyProductConfig(enterpriseId = '') {
  // 任何异常（环境变量异常、路径非法、权限不足、目录/文件读取失败、JSON 损坏等）都静默返回 null，
  // 调用方据此退回在线 /models 或内置兜底，绝不因为读取本机配置而让插件或请求失败。
  try {
    const roots = []
    const envDir = (process.env.WORKBUDDY_CONFIG_DIR || process.env.CODEBUDDY_CONFIG_DIR || '').trim()
    if (envDir) roots.push(path.resolve(envDir))
    const home = os.homedir() || process.env.USERPROFILE || process.env.HOME || ''
    const folder = (process.env.WORKBUDDY_DATA_FOLDER_NAME || '').trim() || '.workbuddy'
    if (home) roots.push(path.join(home, folder))
    const seenRoots = [...new Set(roots)]
    for (const root of seenRoots) {
      const direct = readProductConfigFromRoots([root], enterpriseId)
      if (direct) return direct
      // WorkbuddyPathService 可能把当前用户目录放在 rootDir/<userDir>；直接目录没有快照时再看一层。
      let subs = []
      try {
        subs = fs.readdirSync(root, { withFileTypes: true })
          .filter((d) => d && typeof d.isDirectory === 'function' && d.isDirectory())
          .map((d) => path.join(root, d.name))
      } catch {}
      if (subs.length) {
        const nested = readProductConfigFromRoots(subs, enterpriseId)
        if (nested) return nested
      }
    }
  } catch {}
  return null
}

function readProductConfigFromRoots(roots, enterpriseId) {
  try {
  const candidates = []
  for (const root of roots) {
    for (const { sub, rank } of [{ sub: 'product-snapshots', rank: 0 }, { sub: 'cache', rank: 1 }]) {
      const dir = path.join(root, sub)
      let names = []
      try { names = fs.readdirSync(dir) } catch { continue }
      for (const name of names) {
        if (!/^acc-product-config-v3-.*\.json$/.test(name)) continue
        const file = path.join(dir, name)
        try {
          const st = fs.statSync(file)
          if (st.isFile()) candidates.push({ file, mtime: st.mtimeMs, rank })
        } catch {}
      }
    }
  }
  candidates.sort((a, b) => (b.mtime - a.mtime) || (a.rank - b.rank))
  const want = String(enterpriseId || '')
  for (const c of candidates.slice(0, 20)) {
    let j
    try { j = JSON.parse(fs.readFileSync(c.file, 'utf8')) } catch { continue }
    const d = j && typeof j === 'object' && j.data && typeof j.data === 'object' ? j.data : j
    if (!d || !Array.isArray(d.models) || d.models.length === 0) continue
    // 只接受与当前账号企业匹配的快照（个人账号只认 enterpriseId 为空的）；不拿其他企业的快照。
    if (String(d.enterpriseId || '') === want) return d
  }
  return null
  } catch { return null }
}
