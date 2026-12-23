import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

// auth.js 在调用时读取 os.homedir()，所以在 import 前把 HOME 指到临时目录即可隔离。
const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-account-switch-'))
process.env.HOME = tmpHome
const cfgDir = path.join(tmpHome, '.config', 'dsh-workbuddy-credits')
fs.mkdirSync(cfgDir, { recursive: true })
const far = Date.now() + 30 * 24 * 3600 * 1000
fs.writeFileSync(path.join(cfgDir, 'accounts.json'), JSON.stringify({
  mode: 'roundrobin',
  active: 'acc-a',
  rr: 0,
  accounts: [
    { id: 'acc-a', name: '工作号', access: 'tok-a', refresh: '', expires: far, uid: 'u-a', domain: 'www.workbuddy.cn' },
    { id: 'acc-b', name: '个人号', access: 'tok-b', refresh: '', expires: far, uid: 'u-b', domain: 'www.workbuddy.cn' },
  ],
}))

const auth = await import('../lib/auth.js')

test.after(() => { try { fs.rmSync(tmpHome, { recursive: true, force: true }) } catch {} })

test('setActiveAccount 按备注名切换为 single 模式', () => {
  const st = auth.setActiveAccount('个人号')
  assert.equal(st.mode, 'single')
  assert.equal(st.active, 'acc-b')
  assert.equal(auth.readState().rr, 0)
})

test('setActiveAccount 按 id / uid / 部分名字也能找到账号，找不到返回 null 且不改状态', () => {
  assert.equal(auth.setActiveAccount('acc-a').active, 'acc-a')
  assert.equal(auth.setActiveAccount('u-b').active, 'acc-b')
  assert.equal(auth.setActiveAccount('工作').active, 'acc-a')
  const before = JSON.stringify(auth.readState())
  assert.equal(auth.setActiveAccount('不存在'), null)
  assert.equal(JSON.stringify(auth.readState()), before)
})

test('single 模式下 getAuthCandidates 仅使用 active，getAuth 也只返回它且不推进 rr', async () => {
  auth.setActiveAccount('个人号')
  for (let i = 0; i < 3; i++) {
    const c = await auth.getAuthCandidates()
    assert.equal(c.length, 1)
    assert.equal(c[0].id, 'acc-b')
    assert.equal((await auth.getAuth()).id, 'acc-b')
  }
  assert.equal(auth.readState().rr, 0, '读当前账号不应推进轮询计数')
})

test('listFreshAccounts 把 active 排第一且不推进 rr；roundrobin 下 getAuthCandidates 仍会轮换', async () => {
  auth.setActiveAccount('工作号')
  auth.setAutoRotate()
  const fresh = await auth.listFreshAccounts()
  assert.equal(fresh[0].id, 'acc-a')
  assert.equal(auth.readState().rr, 0)
  const first = await auth.getAuthCandidates()
  assert.equal(first[0].id, 'acc-a')
  assert.equal(auth.readState().rr, 1)
  const second = await auth.getAuthCandidates()
  assert.equal(second[0].id, 'acc-b')
})

test('setAutoRotate 恢复 roundrobin 并清零 rr', () => {
  const st = auth.setAutoRotate()
  assert.equal(st.mode, 'roundrobin')
  assert.equal(auth.readState().rr, 0)
})

const { streamChatRaw } = await import('../lib/engine.js')
const { snapshot } = await import('../lib/snapshot.js')
async function send() {
  for await (const _ of streamChatRaw({ model: 'hy3', messages: [{ role: 'user', content: 'test' }] })) {}
}

test('固定账号失败不会换号，也不会改写旧窗口文件', async t => {
  auth.setActiveAccount('acc-b')
  const legacy = path.join(cfgDir, 'window.json')
  fs.writeFileSync(legacy, '{"resetAt":1999999999}')
  const calls = []
  let status
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    calls.push([url, opts.headers.authorization])
    if (!status) throw Error('offline')
    return new Response('{"reset_at":1999999999}', { status })
  })
  for (status of [401, 402, 429, 500, 0]) {
    await assert.rejects(send(), status ? { status } : /offline/)
    assert.deepEqual(calls.splice(0), [[auth.BASE + '/v2/chat/completions', 'Bearer tok-b']])
  }
  assert.equal(fs.readFileSync(legacy,'utf8'), '{"resetAt":1999999999}')
})

test('无效或不唯一的账号不能隐式选中其他账号', async () => {
  assert.equal(auth.setActiveAccount('号'), null)
  assert.equal(auth.setActiveAccount('工作号', true), null)
  auth.setMode('single', 'removed')
  assert.deepEqual(await auth.getAuthCandidates(), [])
  assert.equal(await auth.getAuth(), null)
  assert.equal((await snapshot()).available, false)
  auth.setActiveAccount('acc-b')
})

test('并发请求预留各自轮询位置，面板显示指定账号，直连失败不借用网关余额', async t => {
  auth.setAutoRotate()
  const [a,b] = await Promise.all([auth.getAuthCandidates(), auth.getAuthCandidates()])
  assert.deepEqual([a[0].id,b[0].id], ['acc-a','acc-b'])
  await auth.getAuthCandidates()
  const calls = []
  let data
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    calls.push([url, opts.headers.authorization])
    if (!data) throw Error('offline')
    return Response.json({ data })
  })
  for (const [payload, expected] of [[{},null],[{TotalCredits:null},null],[{TotalCredits:0},0],
    [{Packages:[{CycleTotalCapacity:100}]},null],[{Packages:[{CycleTotalCapacity:100,CycleRemainCapacity:23}]},23]]) {
    data = payload
    const x = await snapshot()
    assert.equal(x.credits.remaining, expected)
    assert.equal(x.accountId, 'acc-b')
    assert.equal(x.rotating, true)
    assert.equal(x.credits.amount, null)
    assert.equal('token' in x,false)
  }
  data = null
  assert.equal((await snapshot()).ok,false)
  assert.equal(calls.length,6)
  for (const call of calls) assert.deepEqual(call,[auth.BASE+'/billing/meter/get-user-resource-summary','Bearer tok-b'])
  assert.equal(auth.readState().rr,1)
})
