import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-product-config-'))
process.env.HOME = tmpHome
const snapshotDir = path.join(tmpHome, '.workbuddy', 'product-snapshots')
const cacheDir = path.join(tmpHome, '.workbuddy', 'cache')
fs.mkdirSync(snapshotDir, { recursive: true })
fs.mkdirSync(cacheDir, { recursive: true })
const snapshot = { enterpriseId: 'ent-1', models: [{ id: 'hy4.1-flash', tags: ['badge:new:#FF8C00'] }], modelPromotions: [{ id: 'p-snapshot' }] }
const cache = { enterpriseId: 'ent-2', models: [{ id: 'glm-5.3' }], modelPromotions: [{ id: 'p-cache' }] }
fs.writeFileSync(path.join(snapshotDir, 'acc-product-config-v3-1-aaaaaaaa.json'), JSON.stringify(snapshot))
fs.writeFileSync(path.join(cacheDir, 'acc-product-config-v3-2-bbbbbbbb.json'), JSON.stringify(cache))
// 让 cache 文件更新，验证企业账号匹配优先于 mtime。
const old = new Date(Date.now() - 60000)
fs.utimesSync(path.join(snapshotDir, 'acc-product-config-v3-1-aaaaaaaa.json'), old, old)

const auth = await import('../lib/auth.js')
test.after(() => { try { fs.rmSync(tmpHome, { recursive: true, force: true }) } catch {} })

test('readWorkBuddyProductConfig 优先读取匹配企业账号的产品快照', () => {
  const cfg = auth.readWorkBuddyProductConfig('ent-1')
  assert.equal(cfg.enterpriseId, 'ent-1')
  assert.equal(cfg.modelPromotions[0].id, 'p-snapshot')
})

test('没有匹配企业账号时不拿其他企业的快照（返回 null）', () => {
  assert.equal(auth.readWorkBuddyProductConfig('ent-unknown'), null)
  // 个人账号（enterpriseId 为空）也不匹配企业快照
  assert.equal(auth.readWorkBuddyProductConfig(''), null)
})

test('忽略非产品配置文件', () => {
  fs.writeFileSync(path.join(snapshotDir, 'not-a-config.json'), JSON.stringify({ enterpriseId: 'ent-1', models: [{ id: 'bad' }] }))
  assert.equal(auth.readWorkBuddyProductConfig('ent-1').models[0].id, 'hy4.1-flash')
})

test('支持 WORKBUDDY_CONFIG_DIR 覆盖（WorkBuddy 的自定义目录 / Windows 环境）', () => {
  const envRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-env-config-'))
  const dir = path.join(envRoot, 'product-snapshots')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'acc-product-config-v3-9-cccccccc.json'), JSON.stringify({
    enterpriseId: 'ent-env', models: [{ id: 'env-model' }],
  }))
  const old = process.env.WORKBUDDY_CONFIG_DIR
  process.env.WORKBUDDY_CONFIG_DIR = envRoot
  try {
    assert.equal(auth.readWorkBuddyProductConfig('ent-env').models[0].id, 'env-model')
  } finally {
    if (old === undefined) delete process.env.WORKBUDDY_CONFIG_DIR
    else process.env.WORKBUDDY_CONFIG_DIR = old
    fs.rmSync(envRoot, { recursive: true, force: true })
  }
})

test('直接目录没有快照时，兼容 rootDir/<userDir>/product-snapshots', () => {
  const home2 = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-userdir-'))
  const nested = path.join(home2, '.workbuddy', 'user-hash', 'product-snapshots')
  fs.mkdirSync(nested, { recursive: true })
  fs.writeFileSync(path.join(nested, 'acc-product-config-v3-5-dddddddd.json'), JSON.stringify({
    enterpriseId: 'ent-nested', models: [{ id: 'nested-model' }],
  }))
  const oldHome = process.env.HOME
  process.env.HOME = home2
  try {
    assert.equal(auth.readWorkBuddyProductConfig('ent-nested').models[0].id, 'nested-model')
  } finally {
    process.env.HOME = oldHome
    fs.rmSync(home2, { recursive: true, force: true })
  }
})
