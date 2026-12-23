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

test('single 模式下 getAuthCandidates 把 active 排第一，getAuth 也只返回它且不推进 rr', async () => {
  auth.setActiveAccount('个人号')
  for (let i = 0; i < 3; i++) {
    const c = await auth.getAuthCandidates()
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
