import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

// 隔离 HOME，并准备一个可用账号，供适配器真实走一次请求。
const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-robustness-'))
process.env.HOME = tmpHome
process.env.USERPROFILE = tmpHome
const cfgDir = path.join(tmpHome, '.config', 'dsh-workbuddy-credits')
fs.mkdirSync(cfgDir, { recursive: true })
const far = Date.now() + 30 * 24 * 3600 * 1000
fs.writeFileSync(path.join(cfgDir, 'accounts.json'), JSON.stringify({
  mode: 'single', active: 'acc-robust', rr: 0,
  accounts: [{ id: 'acc-robust', name: '测试号', access: 'tok-robust', refresh: '', expires: far, uid: 'u-robust', domain: 'www.workbuddy.cn' }],
}))

const auth = await import('../lib/auth.js')
const modelmeta = await import('../lib/modelmeta.js')
const paid = await import('../lib/paidstate.js')
const { WorkBuddyAdapter } = await import('../lib/adapter.js')

function withEnv(vars, fn) {
  const saved = {}
  for (const key of Object.keys(vars)) {
    saved[key] = process.env[key]
    if (vars[key] === undefined) delete process.env[key]
    else process.env[key] = vars[key]
  }
  try { return fn() } finally {
    for (const key of Object.keys(vars)) {
      if (saved[key] === undefined) delete process.env[key]
      else process.env[key] = saved[key]
    }
  }
}

function mkdirTmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

test.after(() => { try { fs.rmSync(tmpHome, { recursive: true, force: true }) } catch {} })

test('readWorkBuddyProductConfig：损坏 JSON、非法目录、非法环境变量都不抛错', () => {
  const root = mkdirTmp('wb-robust-bad-')
  const snap = path.join(root, 'product-snapshots')
  fs.mkdirSync(snap, { recursive: true })
  fs.writeFileSync(path.join(snap, 'acc-product-config-v3-1-broken.json'), '{not json')
  fs.writeFileSync(path.join(snap, 'acc-product-config-v3-2-empty.json'), JSON.stringify({ models: [] }))
  fs.writeFileSync(path.join(snap, 'acc-product-config-v3-3-array.json'), JSON.stringify([1, 2, 3]))
  const fileRoot = path.join(root, 'not-a-dir.txt')
  fs.writeFileSync(fileRoot, 'x')

  try {
    withEnv({ WORKBUDDY_CONFIG_DIR: root, WORKBUDDY_DATA_FOLDER_NAME: '.workbuddy-nope' }, () => {
      assert.equal(auth.readWorkBuddyProductConfig(''), null)
    })
    withEnv({ WORKBUDDY_CONFIG_DIR: fileRoot }, () => {
      assert.equal(auth.readWorkBuddyProductConfig(''), null)
    })
    // 含 NUL 的非法路径：即使 path 解析抛错也必须被吞掉并返回 null。
    withEnv({ WORKBUDDY_CONFIG_DIR: path.join(root, 'bad\u0000dir') }, () => {
      assert.equal(auth.readWorkBuddyProductConfig(''), null)
    })
    // 目录里放一个同名子目录：statSync().isFile() 为 false，不应被当成配置读取。
    fs.mkdirSync(path.join(snap, 'acc-product-config-v3-4-dir.json'), { recursive: true })
    withEnv({ WORKBUDDY_CONFIG_DIR: root }, () => {
      assert.equal(auth.readWorkBuddyProductConfig(''), null)
    })
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('readWorkBuddyProductConfig：支持 WORKBUDDY_DATA_FOLDER_NAME 自定义数据目录', () => {
  const home2 = mkdirTmp('wb-robust-folder-')
  const dir = path.join(home2, '.workbuddy-alt', 'product-snapshots')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'acc-product-config-v3-1-aaaa.json'), JSON.stringify({
    enterpriseId: 'ent-alt', models: [{ id: 'alt-model' }],
  }))
  try {
    withEnv({
      HOME: home2, USERPROFILE: home2,
      WORKBUDDY_CONFIG_DIR: undefined, CODEBUDDY_CONFIG_DIR: undefined,
      WORKBUDDY_DATA_FOLDER_NAME: '.workbuddy-alt',
    }, () => {
      assert.equal(auth.readWorkBuddyProductConfig('ent-alt').models[0].id, 'alt-model')
    })
  } finally {
    fs.rmSync(home2, { recursive: true, force: true })
  }
})

test('付费线路解析：异常配置不抛错，且不会让已知线路失效', () => {
  const throwingConfig = {}
  Object.defineProperty(throwingConfig, 'productFeaturesConfig', {
    get() { throw new Error('boom') }, enumerable: true,
  })
  assert.equal(modelmeta.paidFallbackFor('hy4.1-flash', throwingConfig), 'hy4.1-flash-paid')
  const throwingModel = { toString() { throw new Error('boom') } }
  assert.equal(modelmeta.paidFallbackFor(throwingModel, null), null)
  assert.doesNotThrow(() => modelmeta.paidFallbackFor(Symbol('m'), null))

  const throwingError = {}
  Object.defineProperty(throwingError, 'bizCode', { get() { throw new Error('boom') } })
  Object.defineProperty(throwingError, 'code', { get() { throw new Error('boom') } })
  Object.defineProperty(throwingError, 'message', { get() { throw new Error('boom') } })
  assert.equal(modelmeta.isRateLimitCapError(throwingError), false)
  for (const value of [null, undefined, 0, 'x', {}, []]) {
    assert.doesNotThrow(() => modelmeta.isRateLimitCapError(value))
  }

  const models = [{ id: 'hy4.1-flash' }, { id: 'hy4.1-flash-paid' }, { id: 'other' }]
  assert.deepEqual(modelmeta.filterVisiblePaidModels(models, throwingConfig).map((m) => m.id), ['hy4.1-flash', 'other'])
  assert.deepEqual(modelmeta.filterVisiblePaidModels(null, null), null)
  assert.doesNotThrow(() => modelmeta.filterVisiblePaidModels([{ id: 'a' }, null, { id: 'a-paid' }], {
    productFeaturesConfig: { ModelRateLimitCap: { lines: [null, 5, 'x', { freeId: 'a', paidId: 'a-paid' }] } },
  }))

  const meta = {
    'hy4.1-flash': { credits: '0.00x', badges: [{ text: '限时免费' }], busy: 'busy' },
    'hy4.1-flash-paid': { credits: '0.03x', badges: [], busy: 'idle' },
  }
  // isCapHit 抛错：保持原元数据，不向上抛。
  const unchanged = modelmeta.applyPaidFallbackDisplay(meta, null, () => { throw new Error('boom') })
  assert.equal(unchanged['hy4.1-flash'].credits, '0.00x')
  // paid 元数据不是对象：跳过切换。
  const badPaid = modelmeta.applyPaidFallbackDisplay({ ...meta, 'hy4.1-flash-paid': 'oops' }, null, () => true)
  assert.equal(badPaid['hy4.1-flash'].credits, '0.00x')
  // 配置读取抛错：退回内置已知线路，付费显示仍生效。
  const switched = modelmeta.applyPaidFallbackDisplay(meta, throwingConfig, (id) => id === 'hy4.1-flash')
  assert.equal(switched['hy4.1-flash'].credits, '0.03x')
  assert.equal(switched['hy4.1-flash'].paidFallback, true)
})

test('buildModelMeta：畸形标签/促销/繁忙度数据不抛错，模型行仍保留', () => {
  const catalog = {
    models: [
      { id: 'x', tags: ['badge:new:#FF8C00', null, 5, 'badge::#000000'], credits: 'x0.00 credits' },
      { id: 'y' },
      null,
      { id: 5 },
      { id: 'z', tags: 'not-array', credits: 123 },
    ],
    modelPromotions: [null, 'x', { id: 'p', modelIds: ['x'], badge: 'broken' }, { id: 'q', modelIds: ['x'], discount: 5, badge: { label: '夜间折扣' } }],
  }
  const productConfig = {
    models: 'not-array',
    modelPromotions: [{ id: 'p', modelIds: ['x'], badge: null }, { id: 'r', modelIds: 'x' }],
    modelTiers: [null, { id: 't', modelIds: ['x'], badge: 5 }],
  }
  let out
  assert.doesNotThrow(() => { out = modelmeta.buildModelMeta(catalog, null, null, productConfig) })
  assert.ok(out.x && out.y && out.z)
  assert.ok(Array.isArray(out.x.badges))
  assert.ok(out.x.badges.some((b) => b.text === 'new'))
  assert.equal(out.x.busy, 'unknown')
  assert.equal(out.y.busy, 'unknown')
  assert.deepEqual(out.z.badges, [])
  assert.equal(out.x.credits, '0.00x')
  // 正常数据不受影响。
  const ok = modelmeta.buildModelMeta({ models: [{ id: 'm', tags: ['badge:new:#FF8C00'] }] }, { m: 'idle' }, new Date(), null)
  assert.equal(ok.m.busy, 'idle')
  assert.equal(ok.m.badges[0].text, 'new')
  assert.doesNotThrow(() => modelmeta.isPromotionActive({ enabled: true, schedule: 'bad' }, 'not-a-date'))
  assert.doesNotThrow(() => modelmeta.promotionBadge({ badge: { label: 'x' } }, null))
})

test('parseResetAt 与 cap-hit 状态：异常输入不抛错，按规则过期', () => {
  assert.equal(paid.parseResetAt({ toString() { throw new Error('boom') } }), undefined)
  assert.equal(paid.parseResetAt(Symbol('x')), undefined)
  assert.equal(paid.parseResetAt(''), undefined)
  assert.equal(paid.parseResetAt('not a date'), undefined)
  paid.resetCapHits()
  const weirdId = { toString() { throw new Error('boom') } }
  assert.equal(paid.isCapHit(weirdId), false)
  assert.doesNotThrow(() => paid.markCapHit('hy4.1-flash', { toString() { throw new Error('boom') } }))
  assert.equal(paid.isCapHit('hy4.1-flash'), true)
  assert.doesNotThrow(() => paid.markCapHit(weirdId, Date.now() + 1000))
  assert.doesNotThrow(() => paid.clearCapHit(weirdId))
  paid.resetCapHits()
  assert.equal(paid.isCapHit('hy4.1-flash'), false)
})

function makeAdapter(productConfig) {
  return new WorkBuddyAdapter({
    connection: () => ({
      displayName: 'WorkBuddy',
      models: [{ id: 'hy4.1-flash', name: 'Hy4.1 flash', inputModalities: ['text'] }],
      defaultContextWindow: 960000,
      maxTokens: 64000,
    }),
    dependencies: { productConfig },
  })
}

test('适配器：productConfig 依赖抛错时免费请求仍正常完成，不触发付费重试', async (t) => {
  paid.resetCapHits()
  const sent = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    sent.push(JSON.parse(opts.body).model)
    return new Response('data: {"choices":[{"delta":{"content":"free-ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n', {
      status: 200, headers: { 'content-type': 'text/event-stream' },
    })
  })
  const adapter = makeAdapter(() => { throw new Error('config boom') })
  const events = await Array.fromAsync(adapter.stream({ model: 'hy4.1-flash', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }] }))
  assert.deepEqual(sent, ['hy4.1-flash'])
  assert.ok(events.some((e) => e.type === 'text-delta' && e.text === 'free-ok'))
})

test('适配器：productConfig 依赖抛错时遇到 6004 仍按内置线路切 paid', async (t) => {
  paid.resetCapHits()
  const sent = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const model = JSON.parse(opts.body).model
    sent.push(model)
    if (model === 'hy4.1-flash') {
      return new Response('data: {"error":{"code":6004,"message":"daily usage limit reached"}}\n\n', {
        status: 200, headers: { 'content-type': 'text/event-stream' },
      })
    }
    return new Response('data: {"choices":[{"delta":{"content":"paid-ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n', {
      status: 200, headers: { 'content-type': 'text/event-stream' },
    })
  })
  const adapter = makeAdapter(() => { throw new Error('config boom') })
  const events = await Array.fromAsync(adapter.stream({ model: 'hy4.1-flash', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }] }))
  assert.deepEqual(sent, ['hy4.1-flash', 'hy4.1-flash-paid'])
  assert.ok(events.some((e) => e.type === 'text-delta' && e.text === 'paid-ok'))
  assert.equal(paid.isCapHit('hy4.1-flash'), true)
  paid.resetCapHits()
})
