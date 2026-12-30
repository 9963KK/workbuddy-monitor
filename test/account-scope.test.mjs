import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

// auth.js 在调用时读取 os.homedir()，import 前把 HOME 指向临时目录以隔离。
const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-account-scope-'))
process.env.HOME = tmpHome
const cfgDir = path.join(tmpHome, '.config', 'dsh-workbuddy-credits')
fs.mkdirSync(cfgDir, { recursive: true })
const far = Date.now() + 30 * 24 * 3600 * 1000

function jwt(payload) {
  const b = (v) => Buffer.from(JSON.stringify(v)).toString('base64url')
  return b({ alg: 'RS256', typ: 'JWT' }) + '.' + b(payload) + '.sig'
}

fs.writeFileSync(path.join(cfgDir, 'accounts.json'), JSON.stringify({
  mode: 'roundrobin', active: 'acc-a', rr: 0,
  accounts: [
    { id: 'acc-a', name: 'A', access: jwt({ enterprise_id: 'ent-a', sub: 'a' }), refresh: '', expires: far, uid: 'u-a', domain: 'www.workbuddy.cn' },
    { id: 'acc-b', name: 'B', access: jwt({ enterprise_id: 'ent-b', sub: 'b' }), refresh: '', expires: far, uid: 'u-b', domain: 'www.workbuddy.cn' },
  ],
}))

const auth = await import('../lib/auth.js')
const { isCapHit, markCapHit, resetCapHits } = await import('../lib/paidstate.js')
test.after(() => { try { fs.rmSync(tmpHome, { recursive: true, force: true }) } catch {} })

test('accountScopeOf 把账号 id 与企业 ID 绑定在一起', () => {
  const st = auth.readState()
  const a = st.accounts[0]
  const b = st.accounts[1]
  assert.equal(auth.accountScopeOf(a), 'acc-a|ent-a')
  assert.equal(auth.accountScopeOf(b), 'acc-b|ent-b')
  assert.equal(auth.accountScopeOf(null), '')
})

test('cap-hit 按账号作用域隔离：A 的扣满不影响 B 的显示', () => {
  resetCapHits()
  markCapHit('hy4.1-flash', Date.now() + 3600000, 'acc-a|ent-a')
  assert.equal(isCapHit('hy4.1-flash', Date.now(), 'acc-a|ent-a'), true)
  assert.equal(isCapHit('hy4.1-flash', Date.now(), 'acc-b|ent-b'), false)
  assert.equal(isCapHit('hy4.1-flash'), false)
  resetCapHits()
})

test('currentAccountScope 跟着当前账号 / 企业身份变化', () => {
  auth.setMode('single', 'acc-a')
  assert.equal(auth.currentAccountScope(), 'acc-a|ent-a')
  assert.equal(auth.currentEnterpriseId(), 'ent-a')
  auth.setMode('single', 'acc-b')
  assert.equal(auth.currentAccountScope(), 'acc-b|ent-b')
  assert.equal(auth.currentEnterpriseId(), 'ent-b')
})

test('账号企业 ID 变化（刷新身份）后作用域随之变化，旧 cap-hit 不再命中', () => {
  resetCapHits()
  auth.setMode('single', 'acc-a')
  markCapHit('hy4.1-flash', Date.now() + 3600000, auth.currentAccountScope())
  assert.equal(isCapHit('hy4.1-flash', Date.now(), auth.currentAccountScope()), true)
  const st = auth.readState()
  st.accounts[0].access = jwt({ enterprise_id: 'ent-a2', sub: 'a' })
  auth.writeState(st)
  assert.equal(auth.currentAccountScope(), 'acc-a|ent-a2')
  assert.equal(isCapHit('hy4.1-flash', Date.now(), auth.currentAccountScope()), false)
  // 还原 A 的企业身份，避免影响后续测试。
  st.accounts[0].access = jwt({ enterprise_id: 'ent-a', sub: 'a' })
  auth.writeState(st)
  resetCapHits()
})

test('readWorkBuddyProductConfig 只认匹配企业的快照，不跨企业回退', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-scope-snap-'))
  const snap = path.join(root, 'product-snapshots')
  fs.mkdirSync(snap, { recursive: true })
  fs.writeFileSync(path.join(snap, 'acc-product-config-v3-1-aaa.json'), JSON.stringify({
    enterpriseId: 'ent-other', models: [{ id: 'other-model' }],
  }))
  const old = process.env.WORKBUDDY_CONFIG_DIR
  process.env.WORKBUDDY_CONFIG_DIR = root
  try {
    assert.equal(auth.readWorkBuddyProductConfig('ent-a'), null)
    assert.equal(auth.readWorkBuddyProductConfig(''), null)
  } finally {
    if (old === undefined) delete process.env.WORKBUDDY_CONFIG_DIR
    else process.env.WORKBUDDY_CONFIG_DIR = old
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('轮询中 A 的免费请求 6004 后，付费重试仍用 A（不重新轮询到 B）', async (t) => {
  const { WorkBuddyAdapter } = await import('../lib/adapter.js')
  const { resetCapHits: reset2, isCapHit: hit2 } = await import('../lib/paidstate.js')
  reset2()
  // two accounts: acc-a first (rr=0), acc-b second
  const st = auth.readState(); st.mode = 'roundrobin'; st.rr = 0; auth.writeState(st)
  const seen = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const body = JSON.parse(opts.body)
    seen.push([body.model, String(opts.headers.authorization || '').slice(-10)])
    if (body.model === 'hy4.1-flash') {
      return new Response('data: {"error":{"code":6004,"message":"daily usage limit reached"}}\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } })
    }
    return new Response('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } })
  })
  const adapter = new WorkBuddyAdapter({
    connection: () => ({ displayName: 'WorkBuddy', models: [{ id: 'hy4.1-flash', name: 'Hy4.1 flash', inputModalities: ['text'] }], defaultContextWindow: 960000, maxTokens: 64000 }),
    dependencies: {
      paidFallbackEnabled: () => true,
      productConfig: () => ({ productFeaturesConfig: { ModelRateLimitCap: { lines: [{ allowPaidSwitch: true, freeId: 'hy4.1-flash', paidId: 'hy4.1-flash-paid' }] } } }),
    },
  })
  const events = await Array.fromAsync(adapter.stream({ model: 'hy4.1-flash', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }] }))
  assert.equal(seen.length, 2)
  assert.equal(seen[0][0], 'hy4.1-flash')
  assert.equal(seen[1][0], 'hy4.1-flash-paid')
  // 同一账号：两次请求的 authorization 一样
  assert.equal(seen[0][1], seen[1][1])
  assert.ok(events.some((e) => e.type === 'text-delta' && e.text === 'ok'))
  // cap hit 作用域为 A (acc-a|ent-a)
  assert.equal(hit2('hy4.1-flash', Date.now(), 'acc-a|ent-a'), true)
  reset2()
})
