import assert from 'node:assert/strict'
import test from 'node:test'
import { DEFAULT_MODEL_IDS, MODELS, catalogEntry } from '../lib/catalog.js'

test('默认模型清单为 WorkBuddy 当前的可选模型，且不单独展示付费线路', () => {
  assert.equal(DEFAULT_MODEL_IDS.length, 20)
  assert.equal(new Set(DEFAULT_MODEL_IDS).size, DEFAULT_MODEL_IDS.length)
  assert.equal(DEFAULT_MODEL_IDS[0], 'auto')
  assert.ok(DEFAULT_MODEL_IDS.includes('hy4.1-flash'))
  assert.ok(!DEFAULT_MODEL_IDS.includes('hy4.1-flash-paid'))
  assert.equal(catalogEntry('hy4.1-flash-paid').name, 'Hy4.1 flash')
  for (const id of DEFAULT_MODEL_IDS) assert.ok(catalogEntry(id), `missing catalog entry: ${id}`)
})

test('目录保留历史模型但默认不展示', () => {
  for (const id of ['hy3', 'hy3-x', 'hy4free', 'kimi-k3', 'kimi-k2.6', 'step-5-preview']) {
    assert.ok(catalogEntry(id), `legacy entry should stay: ${id}`)
    assert.ok(!DEFAULT_MODEL_IDS.includes(id), `legacy entry should not be default: ${id}`)
  }
  assert.equal(new Set(MODELS.map((m) => m.id)).size, MODELS.length)
})
