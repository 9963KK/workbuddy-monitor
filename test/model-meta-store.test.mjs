import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

// 最小 React hooks 运行时：只渲染 ModelLabel 本层，不展开子组件。
function setup() {
  const listeners = new Map()
  const document = {
    visibilityState: 'visible',
    addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn) },
    removeEventListener(type, fn) { const set = listeners.get(type); if (set) set.delete(fn) },
    querySelector: () => ({ getAttribute: () => '' }),
    dispatch(type) { for (const fn of [...(listeners.get(type) || [])]) fn() },
  }
  const hooks = { values: [], deps: [], refs: [], effects: [], cleanups: [], pending: [] }
  let cursor = 0
  const React = {
    Fragment: Symbol('Fragment'),
    createElement(type, props, ...children) { return { type, props: props || {}, children: children.flat(Infinity) } },
    useState(init) {
      const i = cursor++
      if (!(i in hooks.values)) hooks.values[i] = typeof init === 'function' ? init() : init
      return [hooks.values[i], (next) => { hooks.values[i] = typeof next === 'function' ? next(hooks.values[i]) : next }]
    },
    useEffect(fn, deps) {
      const i = cursor++
      hooks.effects[i] = fn
      const prev = hooks.deps[i]
      const changed = prev === undefined || !Array.isArray(deps) || !Array.isArray(prev)
        || deps.length !== prev.length || deps.some((x, k) => !Object.is(x, prev[k]))
      if (changed) { hooks.deps[i] = deps; hooks.pending.push(i) }
    },
    useRef(init) {
      const i = cursor++
      if (!(i in hooks.refs)) hooks.refs[i] = { current: init }
      return hooks.refs[i]
    },
  }

  const slots = {}
  const window = {
    __ModuleLoader__: {
      load({ factory }) {
        factory((name) => (name === 'react' ? React : null)).apply({
          slots: { inject(_, fn) { fn() }, register(meta, component) { slots[meta.name] = component } },
        })
      },
    },
  }
  const fetchCalls = []
  let respond = () => ({ ok: false })
  const fetch = (url) => {
    fetchCalls.push(String(url))
    return Promise.resolve({ json: async () => respond(String(url)) })
  }
  vm.runInNewContext(fs.readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8'), {
    window, document, fetch,
    setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, clearTimeout() {}, console,
  })
  const component = slots['conversation.input.model.label']
  assert.equal(typeof component, 'function', 'model.label slot registered')

  function frame(props) {
    cursor = 0
    hooks.pending = []
    const tree = component(props)
    for (const i of hooks.pending) {
      if (typeof hooks.cleanups[i] === 'function') { try { hooks.cleanups[i]() } catch {} }
      const out = hooks.effects[i]()
      hooks.cleanups[i] = typeof out === 'function' ? out : null
    }
    return tree
  }
  async function render(props) {
    let tree = frame(props)
    for (let k = 0; k < 4; k++) {
      await new Promise((resolve) => setTimeout(resolve, 0))
      tree = frame(props)
    }
    return tree
  }
  return { render, document, fetchCalls, setRespond: (fn) => { respond = fn } }
}

function textOf(node) {
  if (node === null || node === undefined || node === false) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join(' ')
  if (typeof node === 'object' && node.children) return node.children.map(textOf).join(' ')
  return ''
}

const props = {
  provider: { id: 'workbuddy' },
  model: { id: 'hy4.1-flash', name: 'Hy4.1 flash' },
  placement: 'option',
}
const meta = (credits) => ({ 'hy4.1-flash': { credits, badges: [], busy: 'unknown' } })

test('client model meta store：切号清空旧数据，新账号失败时不保留上一账号元数据', async () => {
  const env = setup()
  let response = { ok: true, scope: 'acc-a|ent-a', models: meta('0.11x') }
  env.setRespond(() => response)

  let tree = await env.render(props)
  assert.match(textOf(tree), /0\.11x/)

  // 切到 B：事件触发清空并重新请求，显示 B 的倍率，不再残留 A 的
  response = { ok: true, scope: 'acc-b|ent-b', models: meta('0.22x') }
  env.document.dispatch('workbuddy-account')
  await new Promise((resolve) => setTimeout(resolve, 0))
  tree = await env.render(props)
  assert.match(textOf(tree), /0\.22x/)
  assert.doesNotMatch(textOf(tree), /0\.11x/)

  // B 请求失败：不保留 B（或 A）的旧元数据，回退到内置模型信息（只剩模型名）
  response = { ok: false, scope: 'acc-b|ent-b', error: 'boom' }
  env.document.dispatch('workbuddy-account')
  await new Promise((resolve) => setTimeout(resolve, 0))
  tree = await env.render(props)
  const text = textOf(tree)
  assert.match(text, /Hy4\.1 flash/)
  assert.doesNotMatch(text, /0\.22x|0\.11x/)
})

test('client model meta store：请求在途时切号，旧账号的迟到响应不会覆盖新账号数据', async () => {
  const env = setup()
  let releaseOld
  let call = 0
  env.setRespond(() => {
    call++
    if (call === 1) return { ok: true, scope: 'acc-a|ent-a', models: meta('0.11x') }
    // 第二次（切号后的旧在途请求）挂起，模拟慢响应
    if (call === 2) return new Promise((resolve) => { releaseOld = () => resolve({ ok: true, scope: 'acc-a|ent-a', models: meta('0.11x') }) })
    return { ok: true, scope: 'acc-b|ent-b', models: meta('0.22x') }
  })
  let tree = await env.render(props)
  assert.match(textOf(tree), /0\.11x/)

  // 触发切号开始一个请求，然后在它返回前再次切号（新请求返回 B）
  env.document.dispatch('workbuddy-account')
  await new Promise((resolve) => setTimeout(resolve, 0))
  env.document.dispatch('workbuddy-account')
  await new Promise((resolve) => setTimeout(resolve, 0))
  // 迟到的旧请求此时才返回 A 的数据
  releaseOld && releaseOld()
  await new Promise((resolve) => setTimeout(resolve, 0))
  tree = await env.render(props)
  assert.match(textOf(tree), /0\.22x/)
  assert.doesNotMatch(textOf(tree), /0\.11x/)
})
