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
