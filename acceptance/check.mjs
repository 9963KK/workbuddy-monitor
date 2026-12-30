import assert from 'node:assert/strict'
import fs from 'node:fs'
import semver from 'semver'
import vm from 'node:vm'

const creditsOnly = process.argv[3] === 'credits-only'
// 明确的 specimen 参数（由 run.py 按被测对象传入）：legacy = 历史对照包，candidate = 候选包。
// 不再按版本号阈值判断（已发布的 0.5.3-alpha.1 与候选同版本号，但前者仍是旧 5 route/3 slot）。
const surface = process.argv[4] === 'legacy' ? 'legacy' : 'candidate'
const suite = { versions: {}, tests: [], unexpected: [], surface }
const check = async (name, fn, info=false) => {
  try { suite.tests.push({ name, status:'PASS', observed:await fn() }) }
  catch (e) { suite.tests.push({ name, status:info?'INFO':'FAIL', error:e.message }) }
}
let request
const tool = {id:'t',index:0,type:'function',function:{name:'lookup',arguments:'{"q":1}'}}
global.fetch = async (url, opts={}) => {
  if (url==='https://registry.npmjs.org/workbuddy-monitor/latest') return Response.json({version:'0.3.9'})
  if (url==='http://127.0.0.1:3425/v1/models') return new Response('',{status:404})
  const base='https://copilot.tencent.com'
  if (url===base+'/v2/billing/meter/checkin-activity-status') return Response.json({data:{}})
  if (url===base+'/billing/meter/get-user-resource-summary') {
    const id=opts.headers['x-user-id']
    assert.equal(opts.headers.authorization,'Bearer mock'+id)
    return Response.json({data:{TotalCredits:id==='A'?80:20,IsPaidUser:false}})
  }
  if (url===base+'/v2/chat/completions') {
    request=JSON.parse(opts.body)
    const event={choices:[{delta:{content:'hello',tool_calls:[tool]},finish_reason:'tool_calls'}],
      usage:{prompt_tokens:17,completion_tokens:2,prompt_tokens_details:{cached_tokens:5}}}
    return new Response('data: '+JSON.stringify(event)+'\n\ndata: [DONE]\n\n',
      {status:200, headers:{'content-type':'text/event-stream'}})
  }
  suite.unexpected.push(url)
  throw Error('unexpected request')
}
const timers=[]
for (const name of ['setTimeout','setInterval']) {
  const original=global[name]
  global[name]=(fn,ms,...args)=>{
    if ([15000,1800000].includes(ms)) { timers.push(ms); return {unref(){}} }
    return original(fn,ms,...args)
  }
}
const { apply }=await import('workbuddy-monitor')
const dir='./node_modules/workbuddy-monitor/'
const { envStatus }=await import(dir+'lib/version.js')
const { writeState }=await import(dir+'lib/auth.js')
const manifest=JSON.parse(fs.readFileSync(dir+'package.json'))
// 历史对照包只有 5 个 route、3 个 slot；候选包新增 /api/dsh-workbuddy/model-meta 路由与 conversation.input.model.label 槽位。
const expectedRoutes=surface==='legacy'?5:6
const expectedSlots=surface==='legacy'
  ?['conversation.input.right','settings.section','settings.section.icon']
  :['conversation.input.model.label','conversation.input.right','settings.section','settings.section.icon']
const routes=new Map(), disposers=[]
let adapter, discover, budget
const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
const ctx={
  inject(){}, effect(fn){disposers.push(fn())},
  get(){return {async readImageRequest(ref,target){
    budget=target
    if(ref.attachmentId==='bad') throw Error('unreadable')
    return {mediaType:'image/png',data:new Uint8Array(image)}
  }}},
  llm:{registerAdapter(_,a){adapter=a},registerConfigurableProviders(){},registerModelDiscovery(_,fn){discover=fn}},
  webServer:{register({path,handler}){ assert(!routes.has(path));routes.set(path,handler);return ()=>routes.delete(path) }},
}
for(const v of JSON.parse(process.argv[2])){
  if(v) process.env.DSH_VERSION=v
  else delete process.env.DSH_VERSION
  const e=envStatus(ctx)
  // Extracted dsh-app-boot/src/plugin-compatibility.ts policy for both fixed manifests.
  const peers=Object.entries(manifest.peerDependencies).filter(([k])=>/^@deepseek-ai\/dsh(-|$)/.test(k)).map(([,r])=>r)
  const ranges=manifest.engines.dsh?[manifest.engines.dsh]:peers
  const gate=v?ranges.every(r=>semver.satisfies(v,r,{includePrerelease:true})):null
  suite.versions[v]={gate,badge:e.status??(e.verifiedOk?'verified':'unverified')}
}
delete process.env.DSH_VERSION
const activate=()=>apply(ctx,{knownModels:['hy3']})
const read=async path=>{
  let result
  await routes.get('/api/'+path)({method:'GET'},{writeHead(n){assert.equal(n,200)},end(s){result=JSON.parse(s)}})
  assert.equal(result.ok,true)
  return result
}
const select=active=>writeState({mode:'single',active,accounts:['A','B'].map(uid=>({uid,id:uid,access:'mock'+uid}))})
select('A')
await check('enable/dispose/re-enable',async()=>{
  activate(); assert.equal(routes.size,expectedRoutes)
  disposers.splice(0).forEach(fn=>fn()); assert.equal(routes.size,0)
  activate(); assert.equal(routes.size,expectedRoutes)
  assert.equal((await read('dsh-workbuddy/diag')).attachments,true)
})
await check('panel without injected version',async()=>{
  const panel=await read('dsh-workbuddy/panel')
  assert.equal(panel.env.dsh,'')
  assert.equal(panel.env.verifiedOk,false)
  assert.equal(panel.checkin.enabled,false)
  assert.equal(panel.env.pluginOutdated,false)
})
await check('client slot registration',()=>{
  const slots=[]
  const window={__ModuleLoader__:{load({factory}){
    factory(()=>({})).apply({slots:{inject(_,fn){fn()},register(meta,component){
      assert.equal(typeof component,'function'); slots.push(meta.name)
    }}})
  }}}
  vm.runInNewContext(fs.readFileSync(dir+'lib/client.js','utf8'),{window})
  assert.deepEqual(slots.sort(),expectedSlots)
  return slots
})
await check('discovery',async()=>{
  const [m]=await discover({provider:'workbuddy'})
  assert.equal(m.contextWindow,192000); assert.equal(m.maxTokens,48000)
  assert.equal(m.context.contextWindow,192000);assert.equal(m.defaultMaxTokens,48000)
})
const block=id=>({type:'image',attachment:{attachmentId:id,bytes:image.length,width:1,height:1,mediaType:'image/jpeg'}})
const send=async content=>{
  request=null
  return Array.fromAsync(adapter.stream({model:'hy3',messages:[{role:'user',content}],tools:[{name:'lookup',parameters:{type:'object'}}]}))
}
await check('text, tool call, reply and usage',async()=>{
  const events=await send([{type:'text',text:'ping'}])
  assert.equal(request.messages.at(-1).content,'ping')
  assert.equal(request.tools[0].function.name,'lookup')
  assert.equal(events.find(e=>e.type==='text-delta').text,'hello')
  const call=events.find(e=>e.block?.type==='tool-call').block
  assert.deepEqual(call,{type:'tool-call',id:'t',name:'lookup',arguments:'{"q":1}'})
  assert.equal(events.at(-1).reason.kind,'tool-calls')
  assert.deepEqual(events.find(e=>e.type==='usage').usage,{inputTokens:12,outputTokens:2,cacheReadTokens:5})
  await Array.fromAsync(adapter.stream({model:'hy3',messages:[{role:'assistant',content:[call]},
    {role:'tool',toolCallId:'t',content:[{type:'text',text:'result'}]}]}))
  assert.deepEqual(request.messages.at(-1),{role:'tool',tool_call_id:'t',content:'result'})
  assert.equal(request.messages.at(-2).tool_calls[0].id,'t')
})
await check('image payload with permissive reader',async()=>{
  await send([block('ok'),block('bad')])
  const parts=request.messages.at(-1).content
  assert.equal(parts[0].image_url.url,'data:image/png;base64,'+image.toString('base64'))
  assert.match(parts[1].text,/could not be loaded/)
  return {bytes:image.length,budget}
})
await check('legacy and current image budgets',()=>{
  for(const field of ['maxBytes','maxImageBytes','imageTargetBytes']) assert.equal(budget[field],image.length,field)
})
if (creditsOnly) {
  await check('credits only, no local quota even without logs',async()=>{
    assert.equal(fs.existsSync(dir+'lib/tokenwindow.js'),false)
    const x=await read('workbuddy-credits')
    for (const key of ['token','window','windows','capApplies']) assert.equal(key in x,false)
    assert.equal(x.credits.remaining,80)
    assert.equal(x.credits.remainingPercent,undefined)
    assert.equal(x.credits.amount,null)
  })
} else await check('missing logs must not imply full balance',async()=>{
  const x=await read('workbuddy-credits')
  assert.notEqual(x.token.remainingPercent,100,'zero samples shown as 100% remaining (local estimate only)')
},true)
await check(creditsOnly?'shared logs ignored, only account credits shown':'shared local 24h estimate vs per-account credits',async()=>{
  const sessions=process.env.DSH_HOME+'/sessions'
  fs.mkdirSync(sessions,{recursive:true})
  const rows=['A','B'].map((uid,i)=>JSON.stringify({type:'assistant/message',time:Date.now()-1000,
    data:{usage:{inputTokens:i?15:5,outputTokens:3,cacheReadTokens:2},
    message:{source:{provider:'workbuddy',model:'deepseek-v4.1-flash',uid}}}}))
  fs.writeFileSync(sessions+'/session.jsonl',rows.join('\n'))
  const observed=[]
  for(const uid of ['A','B']){
    select(uid)
    const x=await read('workbuddy-credits')
    if (creditsOnly) {
      assert.equal(x.accountId,uid)
      assert.equal(x.rotating,false)
      assert.equal('token' in x,false)
      observed.push([x.user,x.credits.remaining])
    } else observed.push([x.user,x.credits.remaining,x.token.amount,x.token.samples])
  }
  assert.deepEqual(observed,creditsOnly?[['A',80],['B',20]]:[['A',80,30,2],['B',20,30,2]])
  return observed
})
if (creditsOnly) await check('fixed vs rotated requests, read-only panel and 429',async()=>{
  const auth=await import(dir+'lib/auth.js')
  const {streamChatRaw}=await import(dir+'lib/engine.js')
  const send=async()=>{for await(const _ of streamChatRaw({model:'hy3',messages:[{role:'user',content:'test'}]})){}}
  const mock=global.fetch, calls=[]
  global.fetch=async(url,opts)=>{
    if (url==='https://copilot.tencent.com/v2/chat/completions') {
      calls.push(opts.headers['x-user-id'])
      if (calls.at(-1)==='B') return new Response('{"reset_at":1999999999}',{status:429})
    }
    return mock(url,opts)
  }
  try {
    await assert.rejects(send(),{status:429})
    assert.deepEqual(calls,['B'])
    auth.setAutoRotate()
    await send()
    await read('dsh-workbuddy/panel')
    const x=await read('workbuddy-credits')
    assert.equal(x.rotating,true)
    assert.equal(x.accountId,'B')
    assert.equal(x.credits.remaining,20)
    assert.equal(auth.readState().rr,1)
    await send()
    assert.deepEqual(calls,['B','A','B','A'])
    return calls
  } finally {global.fetch=mock;select('B')}
})
await check('React panel and quota rings on mock routes', async()=>{
  const {default:React}=await import('react')
  const {default:renderer}=await import('react-test-renderer')
  const slots={}
  const window={__ModuleLoader__:{load({factory}){
    factory(name=>name==='react'?React:null).apply({slots:{
      inject(_,fn){fn()},register(meta,c){slots[meta.name]=c},
    }})
  }}}
  const document={addEventListener(){},removeEventListener(){},querySelector:()=>({getAttribute:()=> 'workbuddy/hy3'})}
  const fetch=async url=>{
    if(!['/api/workbuddy-credits','/api/dsh-workbuddy/panel'].includes(url)) {
      suite.unexpected.push(url);throw Error('unexpected client request')
    }
    return Response.json(await read(url.slice(5)))
  }
  vm.runInNewContext(fs.readFileSync(dir+'lib/client.js','utf8'),{
    window,document,fetch,setInterval:()=>1,clearInterval(){},clearTimeout(){},
  })
  let panel,badge
  try {
    await renderer.act(async()=>{
      panel=renderer.create(React.createElement(slots['settings.section']))
      badge=renderer.create(React.createElement(slots['conversation.input.right']))
    })
    const labels=badge.root.findAllByType('button').map(x=>x.props['aria-label']).filter(Boolean)
    if (creditsOnly) {
      assert.equal(labels.length,1)
      assert.equal(badge.root.findAllByProps({className:'wb-badge'}).length,1)
      assert.match(labels[0],/剩余 20 积分/)
      assert.doesNotMatch(JSON.stringify([panel.toJSON(),badge.toJSON()]),/24h|窗口重置|本机估算|200M/i)
      assert.doesNotMatch(fs.readFileSync(dir+'lib/client.js','utf8'),/24h|tokenSection|capApplies|本机估算/i)
    } else assert.ok(labels.some(x=>x.includes('24h')))
    assert.ok(labels.some(x=>x.includes('积分总量')))
    assert.match(JSON.stringify(panel.toJSON()),/环境自检/)
    return labels
  } finally {
    await renderer.act(async()=>{panel?.unmount();badge?.unmount()})
  }
})
await check('no unexpected transport',()=>assert.deepEqual(suite.unexpected,[]))
suite.suppressedTimers=timers
console.log(JSON.stringify(suite))
