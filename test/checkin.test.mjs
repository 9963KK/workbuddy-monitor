import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

// auth.js 在调用时读取 os.homedir()，import 前把 HOME 指向临时目录以隔离。
const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-checkin-'))
process.env.HOME = tmpHome
const cfgDir = path.join(tmpHome, '.config', 'dsh-workbuddy-credits')
fs.mkdirSync(cfgDir, { recursive: true })

const far = Date.now() + 30 * 24 * 3600 * 1000
const account = { id: 'acc-1', name: '测试号', access: 'token', refresh: '', expires: far, uid: 'u-1', domain: 'www.workbuddy.cn' }
fs.writeFileSync(path.join(cfgDir, 'accounts.json'), JSON.stringify({ mode: 'single', active: account.id, rr: 0, accounts: [account] }))

const auth = await import('../lib/auth.js')
test.after(() => { try { fs.rmSync(tmpHome, { recursive: true, force: true }) } catch {} })

test('签到成功（code 0）记为已领取', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ code: 0, msg: 'OK', data: { today_credit: 100 } }))
  const r = await auth.claimDailyCheckin(account)
  assert.equal(r.ok, true)
  assert.equal(r.already, false)
  assert.equal(r.data.today_credit, 100)
})

test('10001 且消息为今天已签到时记为已签到', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ code: 10001, msg: '今天已签到' }))
  const r = await auth.claimDailyCheckin(account)
  assert.equal(r.ok, true)
  assert.equal(r.already, true)
})

test('10001 但消息为企业账号不支持时记为不能签到，而不是已签到', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ code: 10001, msg: '企业账号不支持该操作' }))
  const r = await auth.claimDailyCheckin(account)
  assert.equal(r.ok, false)
  assert.equal(r.unsupported, true)
  assert.equal(r.already, false)
})

test('其他错误码记为失败', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ code: 500, msg: 'server error' }))
  const r = await auth.claimDailyCheckin(account)
  assert.equal(r.ok, false)
  assert.equal(r.unsupported, undefined)
})
