import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

// auth.js 在调用时读取 os.homedir()，import 前把 HOME 指向临时目录以隔离。
const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-enterprise-credits-'))
process.env.HOME = tmpHome
const cfgDir = path.join(tmpHome, '.config', 'dsh-workbuddy-credits')
fs.mkdirSync(cfgDir, { recursive: true })

function jwt(payload) {
  const b = (v) => Buffer.from(JSON.stringify(v)).toString('base64url')
  return b({ alg: 'RS256', typ: 'JWT' }) + '.' + b(payload) + '.sig'
}
const far = Date.now() + 30 * 24 * 3600 * 1000
const personal = { id: 'acc-personal', name: '个人号', access: 'plain-personal-token', refresh: '', expires: far, uid: 'u-personal', domain: 'www.workbuddy.cn' }
const enterprise = {
  id: 'acc-enterprise', name: '企业号', access: jwt({ enterprise_id: 'ent-123', sub: 'acc-enterprise' }),
  refresh: '', expires: far, uid: 'u-enterprise', domain: 'www.workbuddy.cn',
}
fs.writeFileSync(path.join(cfgDir, 'accounts.json'), JSON.stringify({ mode: 'single', active: enterprise.id, rr: 0, accounts: [personal, enterprise] }))

const auth = await import('../lib/auth.js')
test.after(() => { try { fs.rmSync(tmpHome, { recursive: true, force: true }) } catch {} })

test('enterpriseIdOf 只从带 enterprise_id 的 access JWT 里拿到企业 ID', () => {
  assert.equal(auth.enterpriseIdOf(enterprise), 'ent-123')
  assert.equal(auth.enterpriseIdOf(personal), '')
  assert.equal(auth.enterpriseIdOf(undefined), '')
  assert.equal(auth.enterpriseIdOf({ access: 'x.y.z' }), '')
})

test('企业账号 fetchCredits 走 get-enterprise-user-usage 并带 X-Enterprise-Id', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    calls.push([url, opts.headers])
    return Response.json({ code: 0, msg: 'OK', data: { credit: 811.59, limitNum: 4000, cycleStartTime: '2026-12-22 00:00:00', cycleResetTime: '2027-01-23 00:00:00' } })
  })
  const c = await auth.fetchCredits(enterprise)
  assert.equal(calls.length, 1)
  assert.equal(calls[0][0], auth.BASE + '/v2/billing/meter/get-enterprise-user-usage')
  assert.equal(calls[0][1]['X-Enterprise-Id'], 'ent-123')
  assert.equal(calls[0][1].authorization, 'Bearer ' + enterprise.access)
  assert.equal(c.credits.amount, 811.59)
  assert.equal(c.credits.limit, 4000)
  assert.equal(c.credits.remaining, 3188.41)
  assert.equal(c.credits.remainingPercent, 79.71)
  assert.equal(c.credits.usedPercent, 20.29)
  assert.equal(c.credits.display, '811.59 / 4000')
  assert.equal(c.credits.resetsAt, '2027-01-23 00:00:00')
  assert.equal(c.plan, '企业账号')
  assert.deepEqual(c.creditWindows, [])
})

test('企业账号 limitNum=-1 视为无限额度', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ code: 0, data: { credit: 0, limitNum: -1 } }))
  const c = await auth.fetchCredits(enterprise)
  assert.equal(c.credits.unlimited, true)
  assert.equal(c.credits.remaining, null)
})

test('个人账号仍走 get-user-resource-summary，不受企业分支影响', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    calls.push(url)
    return Response.json({ data: { Packages: [{ CycleTotalCapacity: 100, CycleUsedCapacity: 30, CycleRemainCapacity: 70 }], IsPaidUser: false } })
  })
  const c = await auth.fetchCredits(personal)
  assert.deepEqual(calls, [auth.BASE + '/billing/meter/get-user-resource-summary'])
  assert.equal(c.credits.remaining, 70)
  assert.equal(c.credits.limit, 100)
  assert.equal(c.credits.amount, 30)
})
