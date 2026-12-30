import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DEFAULT_REASONING_EFFORT,
  REASONING_EFFORTS,
  reasoningEfforts,
  reasoningFromCatalog,
  resolveModelMetadata,
} from '../lib/catalog.js'
import { WorkBuddyAdapter } from '../lib/adapter.js'
import { wireReasoningEffort } from '../lib/engine.js'

// 取自 WorkBuddy 在线 /models 的真实 reasoning 字段形状。
const CATALOG = [
  { id: 'deepseek-v4-pro', supportsReasoning: true, reasoning: { supportedEfforts: ['high', 'xhigh'], defaultEffort: 'high', canDisableThinking: true } },
  { id: 'deepseek-v4.1-flash', supportsReasoning: true, reasoning: { supportedEfforts: ['low', 'high', 'max'], defaultEffort: 'high', canDisableThinking: true } },
  { id: 'qwen4-max', supportsReasoning: true, reasoning: { supportedEfforts: ['low', 'high', 'xhigh'], defaultEffort: 'high', canDisableThinking: false } },
  { id: 'hy4.1-flash', supportsReasoning: true, reasoning: { supportedEfforts: ['high'], defaultEffort: 'high', canDisableThinking: false } },
  { id: 'auto', supportsReasoning: true, reasoning: { effort: 'high', summary: 'auto' } },
  { id: 'kimi-k3-1', supportsReasoning: true, reasoning: { supportedEfforts: ['low', 'high', 'max'], defaultEffort: 'high', canDisableThinking: true } },
  { id: 'kimi-k2.8-preview', supportsReasoning: true, reasoning: { supportedEfforts: ['low', 'high', 'max'], defaultEffort: 'high', canDisableThinking: true } },
  { id: 'no-reasoning', supportsReasoning: false, reasoning: { supportedEfforts: ['high'], defaultEffort: 'high' } },
  { id: 'odd-ids', reasoning: { supportedEfforts: ['high', 'ultra', 'low', 'high', ''], defaultEffort: 'ultra' } },
  { id: 'no-default', reasoning: { supportedEfforts: ['low', 'max'] } },
  { id: 'off-default', reasoning: { supportedEfforts: ['low', 'high'], canDisableThinking: true } },
  { id: 'empty-reasoning', supportsReasoning: true },
]

function ids(efforts) {
  return efforts.map((e) => e.id)
}

test('按官方 /models 解析每个模型自己的推理档位与默认值', () => {
  const pro = reasoningFromCatalog('deepseek-v4-pro', CATALOG)
  assert.deepEqual(ids(pro.efforts), ['high', 'xhigh', 'off'])
  assert.equal(pro.defaultEffort, 'high')
  assert.equal(pro.efforts.find((e) => e.id === 'xhigh').name, 'Extra High')
  assert.equal(pro.efforts.find((e) => e.id === 'off').name, 'Off')

  const qwen = reasoningFromCatalog('qwen4-max', CATALOG)
  assert.deepEqual(ids(qwen.efforts), ['low', 'high', 'xhigh'])
  assert.equal(qwen.defaultEffort, 'high')

  const hy = reasoningFromCatalog('hy4.1-flash', CATALOG)
  assert.deepEqual(ids(hy.efforts), ['high'])
  assert.equal(hy.defaultEffort, 'high')

  const auto = reasoningFromCatalog('auto', CATALOG)
  assert.deepEqual(ids(auto.efforts), ['high'])
  assert.equal(auto.defaultEffort, 'high')
})

test('只有 canDisableThinking 的模型才提供 off，且 off 不会成为默认档', () => {
  const disableable = reasoningFromCatalog('deepseek-v4.1-flash', CATALOG)
  assert.deepEqual(ids(disableable.efforts), ['low', 'high', 'max', 'off'])
  assert.equal(disableable.defaultEffort, 'high')

  const locked = reasoningFromCatalog('hy4.1-flash', CATALOG)
  assert.ok(!ids(locked.efforts).includes('off'))

  const noDefault = reasoningFromCatalog('off-default', CATALOG)
  assert.deepEqual(ids(noDefault.efforts), ['low', 'high', 'off'])
  assert.equal(noDefault.defaultEffort, 'high')

  // 只要官方 canDisableThinking 为 true 就提供 Off；服务端是否真正关闭思考属于上游行为。
  for (const id of ['kimi-k3-1', 'kimi-k2.8-preview']) {
    const kimi = reasoningFromCatalog(id, CATALOG)
    assert.deepEqual(ids(kimi.efforts), ['low', 'high', 'max', 'off'])
    assert.equal(kimi.defaultEffort, 'high')
  }
})

test('官方数据缺失、非法或非推理模型时安全降级', () => {
  assert.equal(reasoningFromCatalog('no-reasoning', CATALOG), null)
  assert.equal(reasoningFromCatalog('empty-reasoning', CATALOG), null)
  assert.equal(reasoningFromCatalog('missing-from-catalog', CATALOG), null)
  assert.equal(reasoningFromCatalog('qwen4-max', undefined), null)
  assert.equal(reasoningFromCatalog('qwen4-max', 'bad'), null)
  assert.equal(reasoningFromCatalog('', CATALOG), null)
  assert.equal(reasoningFromCatalog('qwen4-max', [null, 42, { id: 'qwen4-max' }]), null)
  // 去掉非法 id 后仍可用，默认档位非法时回退到 high（或列表最后一个）。
  const odd = reasoningFromCatalog('odd-ids', CATALOG)
  assert.deepEqual(ids(odd.efforts), ['high', 'low'])
  assert.equal(odd.defaultEffort, 'high')
  const noDefault = reasoningFromCatalog('no-default', CATALOG)
  assert.deepEqual(ids(noDefault.efforts), ['low', 'max'])
  assert.equal(noDefault.defaultEffort, 'max')
  // 前缀形式的模型 id 也能匹配。
  assert.deepEqual(ids(reasoningFromCatalog('workbuddy/qwen4-max', CATALOG).efforts), ['low', 'high', 'xhigh'])
})

test('reasoningEfforts 优先官方档位，无官方数据时退回内置兜底', () => {
  const official = reasoningEfforts('qwen4-max', { reasoning: true }, CATALOG)
  assert.deepEqual(ids(official), ['low', 'high', 'xhigh'])

  const fallback = reasoningEfforts('qwen4-max', { reasoning: true })
  assert.deepEqual(ids(fallback), ids(REASONING_EFFORTS))

  // 内置目录标记为非推理的模型，在没有官方数据时不提供推理档位。
  assert.deepEqual(reasoningEfforts('space-bunny'), [])
  // 但官方 /models 说它是推理模型时以官方为准。
  assert.deepEqual(ids(reasoningEfforts('space-bunny', undefined, [{ id: 'space-bunny', supportsReasoning: true, reasoning: { supportedEfforts: ['low', 'high', 'xhigh', 'max', 'low'], defaultEffort: 'max' } }])), ['low', 'high', 'xhigh', 'max'])
})

test('resolveModelMetadata 使用官方默认档位，兜底沿用内置默认值', () => {
  const fallback = { contextWindow: 1000000, maxTokens: 128000 }
  const official = resolveModelMetadata('workbuddy', 'qwen4-max', {}, fallback, CATALOG)
  assert.deepEqual(ids(official.reasoning.efforts), ['low', 'high', 'xhigh'])
  assert.equal(official.reasoning.defaultEffort, 'high')

  const generic = resolveModelMetadata('workbuddy', 'qwen4-max', {}, fallback)
  assert.deepEqual(ids(generic.reasoning.efforts), ids(REASONING_EFFORTS))
  assert.equal(generic.reasoning.defaultEffort, DEFAULT_REASONING_EFFORT)

  const nonReasoning = resolveModelMetadata('workbuddy', 'space-bunny', {}, fallback)
  assert.equal(nonReasoning.reasoning, undefined)
})

test('adapter 通过依赖注入拿到官方模型目录，失败时自动兜底', async () => {
  const models = [{ id: 'qwen4-max', name: 'Qwen4-Max', contextWindow: 1000000, maxTokens: 128000, inputModalities: ['text', 'image'] }]
  const connection = () => ({ displayName: 'WorkBuddy', models, defaultContextWindow: 1000000, maxTokens: 128000 })
  const ok = new WorkBuddyAdapter({ connection, dependencies: { catalogModels: async () => CATALOG } })
  const info = await ok.resolveModel('workbuddy', 'qwen4-max')
  assert.deepEqual(ids(info.reasoning.efforts), ['low', 'high', 'xhigh'])
  assert.equal(info.reasoning.defaultEffort, 'high')

  const broken = new WorkBuddyAdapter({ connection, dependencies: { catalogModels: async () => { throw new Error('network') } } })
  const fallback = await broken.resolveModel('workbuddy', 'qwen4-max')
  assert.deepEqual(ids(fallback.reasoning.efforts), ids(REASONING_EFFORTS))
  assert.equal(fallback.reasoning.defaultEffort, DEFAULT_REASONING_EFFORT)

  const absent = new WorkBuddyAdapter({ connection })
  const none = await absent.resolveModel('workbuddy', 'qwen4-max')
  assert.deepEqual(ids(none.reasoning.efforts), ids(REASONING_EFFORTS))
})

test('关闭思考的 off 档映射为 WorkBuddy 接口接受的 reasoning_effort:"none"', () => {
  assert.equal(wireReasoningEffort('off'), 'none')
  assert.equal(wireReasoningEffort('high'), 'high')
  assert.equal(wireReasoningEffort('xhigh'), 'xhigh')
  assert.equal(wireReasoningEffort(undefined), undefined)
  assert.equal(wireReasoningEffort(null), undefined)
  assert.equal(wireReasoningEffort(''), undefined)
})
