import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-paid-fallback-'))
process.env.HOME = tmpHome
const cfgDir = path.join(tmpHome, '.config', 'dsh-workbuddy-credits')
fs.mkdirSync(cfgDir, { recursive: true })
const far = Date.now() + 30 * 24 * 3600 * 1000
fs.writeFileSync(path.join(cfgDir, 'accounts.json'), JSON.stringify({
  mode: 'single', active: 'acc-paid', rr: 0,
  accounts: [{ id: 'acc-paid', name: '测试号', access: 'tok-paid', refresh: '', expires: far, uid: 'u-paid', domain: 'www.workbuddy.cn' }],
}))

const { WorkBuddyAdapter } = await import('../lib/adapter.js')
const { isCapHit, clearCapHit, resetCapHits, parseResetAt, markCapHit } = await import('../lib/paidstate.js')
test.after(() => { try { fs.rmSync(tmpHome, { recursive: true, force: true }) } catch {} })

const productConfig = {
  productFeaturesConfig: {
    ModelRateLimitCap: {
      lines: [{ allowPaidSwitch: true, displayName: 'Hy4.1 flash', freeId: 'hy4.1-flash', paidId: 'hy4.1-flash-paid' }],
    },
  },
}

function makeAdapter(config = productConfig) {
  return new WorkBuddyAdapter({
    connection: () => ({
      displayName: 'WorkBuddy',
      models: [{ id: 'hy4.1-flash', name: 'Hy4.1 flash', inputModalities: ['text', 'image'] }],
      defaultContextWindow: 960000,
      maxTokens: 64000,
    }),
    dependencies: { productConfig: () => config },
  })
}

test('免费线路返回 6004 时自动切到 paidId 重试一次', async (t) => {
  resetCapHits()
  const models = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const body = JSON.parse(opts.body)
    models.push(body.model)
    if (body.model === 'hy4.1-flash') {
      const payload = 'data: {"error":{"code":6004,"message":"The current model daily usage limit has been reached"}}\n\n'
      return new Response(payload, { status: 200, headers: { 'content-type': 'text/event-stream' } })
    }
    const payload = 'data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n'
    return new Response(payload, { status: 200, headers: { 'content-type': 'text/event-stream' } })
  })
  const events = await Array.fromAsync(makeAdapter().stream({ model: 'hy4.1-flash', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }] }))
  assert.deepEqual(models, ['hy4.1-flash', 'hy4.1-flash-paid'])
  assert.ok(events.some((e) => e.type === 'text-delta' && e.text === 'ok'))
  assert.equal(events.at(-1).type, 'finish')
  assert.equal(isCapHit('hy4.1-flash'), true)
})

test('本地/在线产品配置都没有时，内置兜底仍能完成 6004 切 paid', async (t) => {
  resetCapHits()
  const models = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const body = JSON.parse(opts.body)
    models.push(body.model)
    if (body.model === 'hy4.1-flash') {
      const payload = 'data: {"error":{"code":6004,"message":"daily usage limit reached"}}\n\n'
      return new Response(payload, { status: 200, headers: { 'content-type': 'text/event-stream' } })
    }
    const payload = 'data: {"choices":[{"delta":{"content":"builtin-paid-ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n'
    return new Response(payload, { status: 200, headers: { 'content-type': 'text/event-stream' } })
  })
  const events = await Array.fromAsync(makeAdapter(null).stream({ model: 'hy4.1-flash', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }] }))
  assert.deepEqual(models, ['hy4.1-flash', 'hy4.1-flash-paid'])
  assert.ok(events.some((e) => e.type === 'text-delta' && e.text === 'builtin-paid-ok'))
})

test('没有 allowPaidSwitch 或不是 6004 时不重试', async (t) => {
  resetCapHits()
  const models = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const body = JSON.parse(opts.body)
    models.push(body.model)
    const payload = 'data: {"error":{"code":6003,"message":"Hourly usage limit reached"}}\n\n'
    return new Response(payload, { status: 200, headers: { 'content-type': 'text/event-stream' } })
  })
  await assert.rejects(() => Array.fromAsync(makeAdapter().stream({ model: 'hy4.1-flash', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }] })))
  assert.deepEqual(models, ['hy4.1-flash'])
  assert.equal(isCapHit('hy4.1-flash'), false)
})

test('HTTP 200 + JSON 形式的 6004 也能触发 paid 重试', async (t) => {
  resetCapHits()
  const models = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const body = JSON.parse(opts.body)
    models.push(body.model)
    if (body.model === 'hy4.1-flash') {
      return Response.json({ code: 6004, msg: '当前模型今日使用量已达到上限' })
    }
    const payload = 'data: {"choices":[{"delta":{"content":"paid-ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n'
    return new Response(payload, { status: 200, headers: { 'content-type': 'text/event-stream' } })
  })
  const events = await Array.fromAsync(makeAdapter().stream({ model: 'hy4.1-flash', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }] }))
  assert.deepEqual(models, ['hy4.1-flash', 'hy4.1-flash-paid'])
  assert.ok(events.some((e) => e.type === 'text-delta' && e.text === 'paid-ok'))
  assert.equal(isCapHit('hy4.1-flash'), true)
})

test('免费额度恢复（免费请求成功）后清除 cap-hit，显示可切回免费', async (t) => {
  resetCapHits()
  markCapHit('hy4.1-flash', Date.now() + 3600000)
  assert.equal(isCapHit('hy4.1-flash'), true)
  t.mock.method(globalThis, 'fetch', async () => {
    const payload = 'data: {"choices":[{"delta":{"content":"free-ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n'
    return new Response(payload, { status: 200, headers: { 'content-type': 'text/event-stream' } })
  })
  const events = await Array.fromAsync(makeAdapter().stream({ model: 'hy4.1-flash', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }] }))
  assert.ok(events.some((e) => e.type === 'text-delta' && e.text === 'free-ok'))
  assert.equal(isCapHit('hy4.1-flash'), false)
})

test('parseResetAt：解析 WorkBuddy 的 UTC+8 重置时间 / 时间戳，并自动过期', () => {
  const at = parseResetAt('免费额度将在 2026-12-30 00:00:00 (UTC+8) 重置')
  assert.equal(at, Date.UTC(2026, 11, 30, 0, 0, 0) - 8 * 3600 * 1000)
  resetCapHits()
  markCapHit('hy4.1-flash', Date.now() + 3600000)
  assert.equal(isCapHit('hy4.1-flash'), true)
  assert.equal(isCapHit('hy4.1-flash', Date.now() + 7200000), false)
  markCapHit('hy4.1-flash', Date.now() - 1000)
  assert.equal(isCapHit('hy4.1-flash'), false)
  clearCapHit('hy4.1-flash')
})
