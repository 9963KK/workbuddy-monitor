import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

// 隔离 HOME，准备 A/B 两个企业账号。
const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-paid-retry-'))
process.env.HOME = tmpHome
process.env.USERPROFILE = tmpHome
const cfgDir = path.join(tmpHome, '.config', 'dsh-workbuddy-credits')
fs.mkdirSync(cfgDir, { recursive: true })
const far = Date.now() + 30 * 24 * 3600 * 1000
function jwt(payload) {
  const b = (v) => Buffer.from(JSON.stringify(v)).toString('base64url')
  return b({ alg: 'RS256', typ: 'JWT' }) + '.' + b(payload) + '.sig'
}
const TOKEN_A = jwt({ enterprise_id: 'ent-a', sub: 'a' })
const TOKEN_B = jwt({ enterprise_id: 'ent-b', sub: 'b' })
const ACCOUNTS = [
  { id: 'acc-a', name: 'A', access: TOKEN_A, refresh: '', expires: far, uid: 'u-a', domain: 'www.workbuddy.cn' },
  { id: 'acc-b', name: 'B', access: TOKEN_B, refresh: '', expires: far, uid: 'u-b', domain: 'www.workbuddy.cn' },
]
fs.writeFileSync(path.join(cfgDir, 'accounts.json'), JSON.stringify({ mode: 'roundrobin', active: 'acc-a', rr: 0, accounts: ACCOUNTS }))

const auth = await import('../lib/auth.js')
const { WorkBuddyAdapter } = await import('../lib/adapter.js')
const { writeMode } = await import('../lib/mode.js')
const { isCapHit, resetCapHits } = await import('../lib/paidstate.js')
test.after(() => { try { fs.rmSync(tmpHome, { recursive: true, force: true }) } catch {} })

const productConfig = {
  productFeaturesConfig: {
    ModelRateLimitCap: {
      lines: [{ allowPaidSwitch: true, displayName: 'Hy4.1 flash', freeId: 'hy4.1-flash', paidId: 'hy4.1-flash-paid' }],
    },
  },
}

function resetPool() {
  auth.writeState({ mode: 'roundrobin', active: 'acc-a', rr: 0, accounts: ACCOUNTS })
  resetCapHits()
}

function whoOf(opts) {
  const token = String((opts && opts.headers && opts.headers.authorization) || '').replace(/^Bearer /, '')
  return token === TOKEN_A ? 'A' : token === TOKEN_B ? 'B' : '?'
}

function sse(payload) {
  return new Response(payload, { status: 200, headers: { 'content-type': 'text/event-stream' } })
}
const LIMIT_6004 = 'data: {"error":{"code":6004,"message":"daily usage limit reached"}}\n\n'
const SSE_OK = 'data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n'

function makeAdapter({ configFor = () => productConfig, enabled = () => true, seenAccounts } = {}) {
  return new WorkBuddyAdapter({
    connection: () => ({
      displayName: 'WorkBuddy',
      models: [{ id: 'hy4.1-flash', name: 'Hy4.1 flash', inputModalities: ['text'] }],
      defaultContextWindow: 960000,
      maxTokens: 64000,
    }),
    dependencies: {
      productConfig: (account) => {
        if (seenAccounts) seenAccounts.push(account && account.id)
        return configFor(account)
      },
      paidFallbackEnabled: () => enabled(),
    },
  })
}
const messages = [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }]

test('A 免费 6004 后只重试 A 的付费线路：A paid 402 不会落到 B paid', async (t) => {
  resetPool()
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const body = JSON.parse(opts.body)
    const who = whoOf(opts)
    calls.push([body.model, who])
    if (body.model === 'hy4.1-flash' && who === 'A') return sse(LIMIT_6004)
    if (body.model === 'hy4.1-flash-paid' && who === 'A') {
      return new Response('{"error":{"message":"paid balance insufficient"}}', { status: 402, headers: { 'content-type': 'application/json' } })
    }
    if (body.model === 'hy4.1-flash-paid' && who === 'B') return sse(SSE_OK)
    return sse(LIMIT_6004)
  })
  await assert.rejects(
    () => Array.fromAsync(makeAdapter().stream({ model: 'hy4.1-flash', messages })),
    (e) => e && e.status === 402,
  )
  assert.deepEqual(calls, [['hy4.1-flash', 'A'], ['hy4.1-flash-paid', 'A']])
})

test('A 免费 401 → B 免费 6004：付费只重试 B，并用 B 企业的配置解析 paidId', async (t) => {
  resetPool()
  const calls = []
  const seenAccounts = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const body = JSON.parse(opts.body)
    const who = whoOf(opts)
    calls.push([body.model, who])
    if (body.model === 'hy4.1-flash' && who === 'A') {
      return new Response('{"error":{"message":"unauthorized"}}', { status: 401, headers: { 'content-type': 'application/json' } })
    }
    if (body.model === 'hy4.1-flash' && who === 'B') return sse(LIMIT_6004)
    if (body.model === 'hy4.1-flash-paid' && who === 'B') return sse(SSE_OK)
    return sse(SSE_OK)
  })
  const adapter = makeAdapter({
    seenAccounts,
    configFor: (account) => (account && auth.enterpriseIdOf(account) === 'ent-b' ? productConfig : null),
  })
  const events = await Array.fromAsync(adapter.stream({ model: 'hy4.1-flash', messages }))
  assert.deepEqual(calls, [['hy4.1-flash', 'A'], ['hy4.1-flash', 'B'], ['hy4.1-flash-paid', 'B']])
  assert.ok(events.some((e) => e.type === 'text-delta' && e.text === 'ok'))
  assert.deepEqual(seenAccounts, ['acc-b'])
  assert.equal(isCapHit('hy4.1-flash', Date.now(), 'acc-b|ent-b'), true)
  assert.equal(isCapHit('hy4.1-flash', Date.now(), 'acc-a|ent-a'), false)
})

test('请求在途期间关闭付费开关后不再发付费请求，只返回 QUOTA', async (t) => {
  resetPool()
  let enabled = true
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const body = JSON.parse(opts.body)
    calls.push([body.model, whoOf(opts)])
    if (body.model === 'hy4.1-flash') {
      enabled = false // 模拟用户在免费请求在途时关掉开关
      return sse(LIMIT_6004)
    }
    return sse(SSE_OK)
  })
  await assert.rejects(
    () => Array.fromAsync(makeAdapter({ enabled: () => enabled }).stream({ model: 'hy4.1-flash', messages })),
    (e) => e && e.code === 'QUOTA',
  )
  assert.deepEqual(calls, [['hy4.1-flash', 'A']])
  assert.equal(isCapHit('hy4.1-flash', Date.now(), 'acc-a|ent-a'), false)
})

test('请求被取消（abort）后不付费重试', async (t) => {
  resetPool()
  const controller = new AbortController()
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const body = JSON.parse(opts.body)
    calls.push([body.model, whoOf(opts)])
    if (body.model === 'hy4.1-flash') {
      controller.abort()
      return sse(LIMIT_6004)
    }
    return sse(SSE_OK)
  })
  await assert.rejects(
    () => Array.fromAsync(makeAdapter().stream({ model: 'hy4.1-flash', messages, signal: controller.signal })),
    (e) => e && e.code === 6004,
  )
  assert.deepEqual(calls, [['hy4.1-flash', 'A']])
})

test('无法识别账号或走 Magpie 时不自动切付费（明确 fail-closed）', async (t) => {
  resetPool()
  const adapter = makeAdapter()
  const st = auth.readState()
  // 不传账号：无法确认归属，不切换。
  assert.equal(adapter.paidFallback('hy4.1-flash', null), null)
  assert.equal(adapter.paidFallback('hy4.1-flash'), null)
  // 有账号时正常解析。
  assert.equal(adapter.paidFallback('hy4.1-flash', st.accounts[0]), 'hy4.1-flash-paid')

  // Magpie 模式：即便开关开启且有账号，也不自动切付费；6004 只返回 QUOTA。
  writeMode({ viaMagpie: true, paidFallback: true })
  try {
    assert.equal(adapter.paidFallback('hy4.1-flash', st.accounts[0]), null)
    const calls = []
    t.mock.method(globalThis, 'fetch', async (url, opts) => {
      calls.push([String(url), JSON.parse(opts.body).model])
      return sse(LIMIT_6004)
    })
    await assert.rejects(
      () => Array.fromAsync(adapter.stream({ model: 'hy4.1-flash', messages })),
      (e) => e && e.code === 'QUOTA',
    )
    assert.equal(calls.length, 1)
    assert.match(calls[0][0], /^http:\/\/127\.0\.0\.1:3425\/v1\/chat\/completions$/)
    assert.equal(calls[0][1], 'workbuddy/hy4.1-flash')
  } finally {
    writeMode({ viaMagpie: false })
  }
})
