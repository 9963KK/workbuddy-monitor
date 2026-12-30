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
const { snapshot } = await import('../lib/snapshot.js')
test.after(() => { try { fs.rmSync(tmpHome, { recursive: true, force: true }) } catch {} })

test('enterpriseIdOf 只从当前 access JWT 的 enterprise_id claim 读取企业 ID', () => {
  assert.equal(auth.enterpriseIdOf(enterprise), 'ent-123')
  assert.equal(auth.enterpriseIdOf(personal), '')
  assert.equal(auth.enterpriseIdOf(undefined), '')
  assert.equal(auth.enterpriseIdOf({ access: 'x.y.z' }), '')
  // 显式账号字段不可信：normAccount 会丢弃，持久化残留旧值也不应覆盖当前令牌。
  assert.equal(auth.enterpriseIdOf({ ...personal, enterpriseId: 'ent-stale', enterprise_id: 'ent-stale' }), '')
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

test('企业额度缺失或非法时保持未知，不误判为无限额度', async (t) => {
  let payload
  t.mock.method(globalThis, 'fetch', async () => Response.json({ code: 0, data: payload }))
  const cases = [
    {},
    { credit: 2, limitNum: 'invalid' },
    { credit: 2, limitNum: false },
    { credit: 2, limitNum: null },
    { credit: 2, limitNum: '' },
    { credit: 2, limitNum: [] },
    { credit: 2, limitNum: -2 },
  ]
  for (const data of cases) {
    payload = data
    const c = await auth.fetchCredits(enterprise)
    assert.equal(c.credits.unlimited, undefined, JSON.stringify(data))
    assert.equal(c.credits.limit, null, JSON.stringify(data))
    assert.equal(c.credits.remaining, null, JSON.stringify(data))
    assert.equal(c.credits.remainingPercent, undefined, JSON.stringify(data))
    assert.equal(c.credits.usedPercent, undefined, JSON.stringify(data))
  }
  payload = {}
  assert.equal((await auth.fetchCredits(enterprise)).credits.amount, null)
})

test('企业额度保留有效 0 与数值字符串，非法已用量不参与计算', async (t) => {
  let payload
  t.mock.method(globalThis, 'fetch', async () => Response.json({ code: 0, data: payload }))
  payload = { credit: 0, limitNum: 0 }
  let c = await auth.fetchCredits(enterprise)
  assert.equal(c.credits.unlimited, undefined)
  assert.equal(c.credits.limit, 0)
  assert.equal(c.credits.amount, 0)
  assert.equal(c.credits.remaining, 0)
  assert.equal(c.credits.display, '0 / 0')
  assert.equal(c.credits.remainingPercent, undefined)

  payload = { credit: '2', limitNum: '4000' }
  c = await auth.fetchCredits(enterprise)
  assert.equal(c.credits.amount, 2)
  assert.equal(c.credits.limit, 4000)
  assert.equal(c.credits.remaining, 3998)
  assert.equal(c.credits.remainingPercent, 99.95)
  assert.equal(c.credits.display, '2 / 4000')

  for (const credit of ['bad', false, null, -1]) {
    payload = { credit, limitNum: 4000 }
    c = await auth.fetchCredits(enterprise)
    assert.equal(c.credits.unlimited, undefined, String(credit))
    assert.equal(c.credits.limit, 4000, String(credit))
    assert.equal(c.credits.amount, null, String(credit))
    assert.equal(c.credits.remaining, null, String(credit))
    assert.equal(c.credits.display, undefined, String(credit))
  }
})

test('企业账号仅 limitNum=-1 视为无限额度，不伪造剩余比例', async (t) => {
  let payload = { credit: 5, limitNum: -1 }
  t.mock.method(globalThis, 'fetch', async () => Response.json({ code: 0, data: payload }))
  let c = await auth.fetchCredits(enterprise)
  assert.equal(c.credits.unlimited, true)
  assert.equal(c.credits.amount, 5)
  assert.equal(c.credits.limit, null)
  assert.equal(c.credits.remaining, null)
  assert.equal(c.credits.remainingPercent, undefined)
  assert.equal(c.credits.usedPercent, undefined)
  assert.equal(c.credits.display, '5 / 不限')

  payload = { credit: 0, limitNum: -1, cycleResetTime: '2027-01-23 00:00:00' }
  c = await auth.fetchCredits(enterprise)
  assert.equal(c.credits.unlimited, true)
  assert.equal(c.credits.remaining, null)
  assert.equal(c.credits.resetsAt, '2027-01-23 00:00:00')
})

test('snapshot 透传无限额度字段，供徽标与设置页显示“不限”', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ code: 0, data: { credit: 0, limitNum: -1 } }))
  const x = await snapshot()
  assert.equal(x.ok, true)
  assert.equal(x.available, true)
  assert.equal(x.credits.unlimited, true)
  assert.equal(x.credits.remaining, null)
  assert.equal(x.credits.remainingPercent, undefined)
})

test('显式 enterpriseId 字段不再影响接口选择，换令牌不会沿用旧企业 ID', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(url)
    return Response.json({ data: { Packages: [] } })
  })
  await auth.fetchCredits({ ...personal, enterpriseId: 'ent-stale', enterprise_id: 'ent-stale' })
  await auth.fetchCredits({ ...enterprise, access: 'plain-personal-token' })
  assert.deepEqual(calls, [auth.BASE + '/billing/meter/get-user-resource-summary', auth.BASE + '/billing/meter/get-user-resource-summary'])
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
