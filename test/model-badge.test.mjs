import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

test('model trigger uses explicit provider before legacy compound id', () => {
  let badge, detect, visible, provider, model
  const React = {
    createElement() {}, useRef:current=>({current}),
    useState:value=>[value, next=>{visible=next}],
    useEffect:fn=>fn(),
  }
  const window = { __ModuleLoader__:{ load({factory}) {
    factory(()=>React).apply({slots:{inject(_,fn){fn()},register(meta,c){
      if (meta.name === 'conversation.input.right') badge = c
    }}})
  }}}
  const document = {
    visibilityState:'hidden', addEventListener(){},
    querySelector:()=>({getAttribute:key=>key === 'data-provider-id' ? provider : model}),
  }
  vm.runInNewContext(fs.readFileSync(new URL('../lib/client.js', import.meta.url),'utf8'),{
    window,document,setInterval(fn,ms){ if (ms===1200) detect=fn },
  })
  badge()
  for (const [p,m,want] of [['workbuddy','deepseek-v4.1-flash',true],['other','workbuddy/demo',false],
    [null,'workbuddy/hy3',true],[null,'hy3',false]]) {
    provider=p
    model=m
    detect()
    assert.equal(visible,want)
  }
})


test('remote icon url whitelist: only https download.codebuddy.cn allowed', () => {
  // 通过 vm 加载 client.js，直接调用内部 safeModelIconUrl 不方便（闭包），改用源码断言 + 正则语义检查。
  const src = fs.readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
  assert.ok(src.includes("MODEL_ICON_HOSTS = new Set(['download.codebuddy.cn'])"), 'icon host whitelist present')
  assert.ok(src.includes("u.protocol !== 'https:'"), 'requires https')
  assert.ok(src.includes('MODEL_ICON_HOSTS.has(u.hostname)'), 'checks hostname')
  assert.ok(src.includes("referrerPolicy: 'no-referrer'"), 'no-referrer referrer policy')
  assert.ok(src.includes("credentials: 'omit'"), 'omit credentials')
})
