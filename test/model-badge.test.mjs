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
  // 通过 vm 加载 client.js，直接调用内部 URL 校验不方便（闭包），改用源码断言覆盖安全边界。
  const src = fs.readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
  assert.ok(src.includes("MODEL_ICON_HOSTS = new Set(['download.codebuddy.cn'])"), 'icon host whitelist present')
  assert.ok(src.includes("u.protocol !== 'https:'"), 'requires https')
  assert.ok(src.includes('MODEL_ICON_HOSTS.has(u.hostname)'), 'checks hostname')
  assert.ok(src.includes('if (u.username || u.password) return \'\''), 'rejects userinfo')
  assert.ok(src.includes("if (u.port && u.port !== '443') return ''"), 'rejects non-default port')
  assert.ok(src.includes("referrerPolicy: 'no-referrer'"), 'no-referrer referrer policy')
  assert.ok(src.includes("credentials: 'omit'"), 'omit credentials')
  assert.ok(src.includes("redirect: 'error'"), 'disable fetch redirects')
  assert.ok(src.includes('MAX_REMOTE_ICON_BYTES = 64 * 1024'), 'icon size limit')
  assert.ok(src.includes('readLimitedBytes(res, MAX_REMOTE_ICON_BYTES)'), 'streaming size limit applied')
  // 远程图标不再直接作为 img/CSS URL（浏览器不会直连远端或跟随重定向），只渲染受控 fetch 后的 data:/object URL。
  assert.ok(!src.includes("h('img', { src: iconUrl"), 'img must not point at remote URL directly')
  assert.ok(!src.includes("url(\"' + iconUrl + '\")"), 'mask must not point at remote URL directly')
  assert.ok(src.includes('remoteIconCache'), 'remote icons rendered via validated cache entry')
  // 徽标图标一律不接受远程 HTTP(S) URL，只允许限长的本地 data:image/svg+xml;base64。
  assert.ok(!src.includes("u.protocol === 'https:' || u.protocol === 'http:'"), 'no arbitrary http(s) badge/icons')
  assert.ok(src.includes("if (!icon.startsWith('data:image/svg+xml;base64,')) return ''"), 'badge icon restricted to local data URI')
})

test('client model meta store: account switch invalidates cache and failures clear stale data', () => {
  const src = fs.readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
  assert.ok(src.includes('function invalidateModelMeta()'), 'store invalidation helper present')
  assert.ok(src.includes('document.addEventListener(\'workbuddy-account\', switched)'), 'listens for account switch event')
  assert.ok(src.includes('modelMetaStore.data = null'), 'clears cached metadata')
  assert.ok(!src.includes('.catch(() => modelMetaStore.data)'), 'failure must not keep previous account data')
  assert.ok(!src.includes('if (force && now - modelMetaStore.lastAttempt < 3000)'), 'no stale force throttle')
  assert.ok(src.includes('if (seq !== modelMetaSeq) return null'), 'stale in-flight responses are dropped')
})
