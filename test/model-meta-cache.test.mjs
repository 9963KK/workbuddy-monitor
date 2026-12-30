import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

// 隔离 HOME，准备企业账号 A/B 和一个令牌过期、需要刷新企业身份账号 R。
const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-meta-cache-'))
process.env.HOME = tmpHome
process.env.USERPROFILE = tmpHome
delete process.env.WORKBUDDY_CONFIG_DIR
delete process.env.CODEBUDDY_CONFIG_DIR
const cfgDir = path.join(tmpHome, '.config', 'dsh-workbuddy-credits')
fs.mkdirSync(cfgDir, { recursive: true })
const far = Date.now() + 30 * 24 * 3600 * 1000
function jwt(payload) {
  const b = (v) => Buffer.from(JSON.stringify(v)).toString('base64url')
  return b({ alg: 'RS256', typ: 'JWT' }) + '.' + b(payload) + '.sig'
}
const TOKEN_A = jwt({ enterprise_id: 'ent-a', sub: 'a' })
const TOKEN_B = jwt({ enterprise_id: 'ent-b', sub: 'b' })
const TOKEN_OLD = jwt({ enterprise_id: 'ent-old', sub: 'r' })
const TOKEN_NEW = jwt({ enterprise_id: 'ent-new', sub: 'r' })
const ACCOUNTS = [
  { id: 'acc-a', name: 'A', access: TOKEN_A, refresh: '', expires: far, uid: 'u-a', domain: 'www.workbuddy.cn' },
  { id: 'acc-b', name: 'B', access: TOKEN_B, refresh: '', expires: far, uid: 'u-b', domain: 'www.workbuddy.cn' },
  { id: 'acc-r', name: 'R', access: TOKEN_OLD, refresh: 'r-old', expires: Date.now() - 5000, uid: 'u-r', domain: 'www.workbuddy.cn' },
]
fs.writeFileSync(path.join(cfgDir, 'accounts.json'), JSON.stringify({ mode: 'single', active: 'acc-a', rr: 0, accounts: ACCOUNTS }))

const auth = await import('../lib/auth.js')
const { apply } = await import('workbuddy-monitor')
test.after(() => { try { fs.rmSync(tmpHome, { recursive: true, force: true }) } catch {} })

const routes = new Map()
apply({
  inject() {},
  effect() {},
  get: () => ({}),
  llm: {
    registerConfigurableProviders() {},
    registerAdapter() {},
    registerModelDiscovery() {},
  },
  webServer: { register({ path, handler }) { routes.set(path, handler); return () => routes.delete(path) } },
}, { knownModels: ['hy4.1-flash'] })

const readMeta = (fresh) => new Promise((resolve, reject) => {
  try {
    const req = { url: '/api/dsh-workbuddy/model-meta' + (fresh ? '?fresh=1' : '') }
    const res = { writeHead() {}, end(s) { resolve(JSON.parse(s)) } }
    Promise.resolve(routes.get('/api/dsh-workbuddy/model-meta')(req, res)).catch(reject)
  } catch (e) { reject(e) }
})

const whoOf = (opts) => {
  const token = String((opts && opts.headers && opts.headers.authorization) || '').replace(/^Bearer /, '')
  if (token === TOKEN_A) return 'A'
  if (token === TOKEN_B) return 'B'
  if (token === TOKEN_NEW) return 'R'
  return '?'
}
let gate = null // { who, promise }
let failWho = null

test.beforeEach(() => {
  gate = null
  failWho = null
  auth.writeState({ mode: 'single', active: 'acc-a', rr: 0, accounts: ACCOUNTS })
})
test.afterEach(() => { /* 无全局状态需要恢复 */ })

test.before(async () => {
  const originalFetch = globalThis.fetch
  globalThis.__wbMetaOriginalFetch = originalFetch
})
test('模型元数据缓存：切号后的并发读取不会把 A 的数据当成 B', async (t) => {
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url)
    if (u.includes('/v2/plugin/auth/token/refresh')) {
      return Response.json({ code: 0, data: { accessToken: TOKEN_NEW, refreshToken: 'r-new', expiresIn: 3600, refreshExpiresIn: 3600 } })
    }
    if (u.includes('/console/enterprises/') && u.endsWith('/models')) {
      const who = whoOf(opts)
      if (failWho === who) throw new Error('network down')
      if (gate && gate.who === who) await gate.promise
      const credits = who === 'A' ? 'x0.11 credits' : who === 'B' ? 'x0.22 credits' : 'x0.33 credits'
      return Response.json({ data: { models: [{ id: 'hy4.1-flash', name: 'Hy4.1 flash', credits }] } })
    }
    if (u.includes('/v2/chat/busy')) return Response.json({ data: [] })
    return Response.json({ data: {} })
  }
  t.after(() => { globalThis.fetch = globalThis.__wbMetaOriginalFetch })

  // A 的元数据先完成并缓存
  const first = await readMeta(false)
  assert.equal(first.ok, true)
  assert.equal(first.scope, 'acc-a|ent-a')
  assert.equal(first.models['hy4.1-flash'].credits, '0.11x')

  // 切到 B，并让 B 的目录请求暂时挂起
  auth.setActiveAccount('acc-b', true)
  let release
  gate = { who: 'B', promise: new Promise((resolve) => { release = resolve }) }
  const p1 = readMeta(false)
  await new Promise((r) => setTimeout(r, 20))
  // 第一个 B 请求还在途时并发再读：必须等待 B 的结果，不能拿 A 的缓存
  const p2 = readMeta(false)
  await new Promise((r) => setTimeout(r, 20))
  gate = null
  release()
  const [r1, r2] = await Promise.all([p1, p2])
  for (const r of [r1, r2]) {
    assert.equal(r.ok, true)
    assert.equal(r.scope, 'acc-b|ent-b')
    assert.equal(r.models['hy4.1-flash'].credits, '0.22x')
  }

  // 切回 A：A 的完成态缓存仍在，不会被 B 覆盖
  auth.setActiveAccount('acc-a', true)
  const back = await readMeta(false)
  assert.equal(back.scope, 'acc-a|ent-a')
  assert.equal(back.models['hy4.1-flash'].credits, '0.11x')
})

test('模型元数据缓存：令牌刷新后按新企业身份作用域缓存', async (t) => {
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url)
    if (u.includes('/v2/plugin/auth/token/refresh')) {
      assert.equal(opts.headers['x-refresh-token'], 'r-old')
      return Response.json({ code: 0, data: { accessToken: TOKEN_NEW, refreshToken: 'r-new', expiresIn: 3600, refreshExpiresIn: 3600 } })
    }
    if (u.includes('/console/enterprises/') && u.endsWith('/models')) {
      assert.equal(whoOf(opts), 'R')
      return Response.json({ data: { models: [{ id: 'hy4.1-flash', name: 'Hy4.1 flash', credits: 'x0.33 credits' }] } })
    }
    if (u.includes('/v2/chat/busy')) return Response.json({ data: [] })
    return Response.json({ data: {} })
  }
  t.after(() => { globalThis.fetch = globalThis.__wbMetaOriginalFetch })

  auth.setActiveAccount('acc-r', true)
  const res = await readMeta(true)
  assert.equal(res.ok, true)
  // 实际请求账号的企业是刷新后的 ent-new（不是刷新前读取到的 ent-old）
  assert.equal(res.scope, 'acc-r|ent-new')
  assert.equal(res.models['hy4.1-flash'].credits, '0.33x')
})

test('模型元数据缓存：切号后请求失败不返回旧账号元数据', async (t) => {
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url)
    if (u.includes('/console/enterprises/') && u.endsWith('/models')) {
      const who = whoOf(opts)
      if (failWho === who) throw new Error('network down')
      return Response.json({ data: { models: [{ id: 'hy4.1-flash', name: 'Hy4.1 flash', credits: 'x0.11 credits' }] } })
    }
    if (u.includes('/v2/chat/busy')) return Response.json({ data: [] })
    return Response.json({ data: {} })
  }
  t.after(() => { globalThis.fetch = globalThis.__wbMetaOriginalFetch })

  const a = await readMeta(false)
  assert.equal(a.ok, true)
  assert.equal(a.scope, 'acc-a|ent-a')

  auth.setActiveAccount('acc-b', true)
  failWho = 'B'
  const b = await readMeta(true)
  assert.equal(b.ok, false)
  assert.equal(b.scope, 'acc-b|ent-b')
  assert.equal('models' in b, false)
})

test('模型元数据缓存：无账号时不返回旧元数据', async (t) => {
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url)
    if (u.includes('/v2/chat/busy')) return Response.json({ data: [] })
    return Response.json({ data: {} })
  }
  t.after(() => { globalThis.fetch = globalThis.__wbMetaOriginalFetch })

  // 先让 A 有一份缓存
  auth.setActiveAccount('acc-a', true)
  const a = await readMeta(false)
  assert.equal(a.ok, true)
  // 所有账号都被移除
  auth.writeState({ mode: 'single', active: '', rr: 0, accounts: [] })
  const none = await readMeta(false)
  assert.equal(none.ok, false)
  assert.equal(none.scope, '')
  assert.equal('models' in none, false)
})
