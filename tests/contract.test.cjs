const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {createHash}=require('node:crypto')
const {evaluate}=require('./worker.cjs')
const {normalize,readCases,sample,locate}=require('../src/format.js')
const {example,templates}=require('../src/templates.js')
const scripts=Object.fromEntries(['kinematics','insertion','withdrawal'].map(role=>[role,templates[role+'.js']]))
const run=(extra={},job={})=>evaluate({raw:JSON.stringify(example),scripts:{...scripts,...extra},...job})

test('the templates return the illustration, join once, and preserve the event times',async()=>{
  const data=normalize(await run())
  assert.equal(data.frames.length,example.frames.length)
  assert.deepEqual(data.frames.map(f=>f.tip),example.frames.map(f=>f.tip))
  assert.deepEqual(data.events.map(e=>e.time),[4,5])
  assert.equal(data.end,example.frames.at(-1).time)
})
test('the guest receives the selected row and only value APIs',async()=>{
  const body = "export default {role:'insertion',run({data,index,start}){return {frames:[start],halt:true,"+
    "note:[index,data.tag,typeof document,typeof window,typeof process,typeof require,typeof fetch,typeof WebSocket,"+
    "typeof XMLHttpRequest,typeof localStorage,typeof indexedDB,typeof postMessage,typeof importScripts,typeof Worker].join('|')}}}"
  const second={...example,tag:'SECOND'}
  const result=await run({insertion:body},{raw:JSON.stringify({cases:[example,second]}),index:1})
  assert.equal(result.note,['1','SECOND',...Array(12).fill('undefined')].join('|'))
})
test('case integrity helper agrees with standard SHA-256 on UTF-8',async()=>{
  const input='AΩ·行🙂\ud800'
  const code="export default {role:'insertion',run({start,data}){const bytes=new TextEncoder().encode(data.input);"+
    "return {frames:[start],halt:true,note:Array.from(caseSHA256(bytes),b=>b.toString(16).padStart(2,'0')).join('')}}}"
  const r=await run({insertion:code},{raw:JSON.stringify({...example,input})})
  assert.equal(r.note,createHash('sha256').update(input).digest('hex'))
})
test('an immediate halt keeps the initial frame and skips the next run hook',async()=>{
  const output=await run({
    insertion:"export default {role:'insertion',run({start}){return {frames:[start],events:[{time:0,title:'halt'}],halt:true}}}",
    withdrawal:"export default {role:'withdrawal',run(){throw Error('unreachable')}}"
  })
  const data=normalize(output)
  assert.equal(data.frames.length,1)
  assert.equal(data.start,data.end)
  assert.equal(data.events[0].time,0)
})
test('both individual stages can run from a prepared state',async()=>{
  const a=await run({withdrawal:null},{mode:'insertion'})
  assert.equal(a.frames.at(-1).time,5)
  const b=await run({insertion:null},{mode:'withdrawal'})
  assert.equal(b.frames.at(-1).time,9.5)
})
test('asynchronous state and repeated chapter times cross the boundary intact',async()=>{
  const data=await run({
    insertion:"export default {role:'insertion',async run({start}){return {frames:[start,{q:[1],time:1}],state:await Promise.resolve(87)}}}",
    withdrawal:"export default {role:'withdrawal',run({start,previous}){return {frames:[start,{time:2,q:[2]}],chapters:[{time:1,name:'A'},{time:1,name:'B'}],note:String(previous.state)}}}"
  })
  assert.equal(data.note,'87')
  assert.equal(normalize(data).chapters.length,2)
})
test('stale clocks, a state reset and decreasing timestamps fail',async()=>{
  const wrong=src=>"export default {role:'withdrawal',run({start}){return {frames:"+src+"}}}"
  for (const src of ['[{...start,time:0}]','[{...start,q:[0]}]']) {
    await assert.rejects(run({withdrawal:wrong(src)}),/reached time and state/)
  }
  await assert.rejects(run({withdrawal:wrong('[start,{time:1,q:[1]}]')}),/must increase/)
})
test('an invalid module, a missing export, or an unresolved hook fails locally',async()=>{
  for (const code of ['export default {','export default {}','export const n=1','import x from "./other.mjs"']) {
    await assert.rejects(run({insertion:code}))
  }
  await assert.rejects(run({insertion:"export default {role:'insertion',run(){return new Promise(()=>{})}}"}),/settle/)
})
test('a fresh runtime is used even after a failed run',async()=>{
  await assert.rejects(run({insertion:"globalThis.marker=1; throw Error('end')"}))
  const r=await run({insertion:"export default {role:'insertion',run({start}){return {frames:[start],halt:true,note:typeof globalThis.marker}}}"})
  assert.equal(r.note,'undefined')
})
test('recording mode can call a custom reader without either run hook',async()=>{
  const r=await run({kinematics:"export default {role:'kinematics',async replay({data}){return data.record}}",insertion:null,withdrawal:null},
    {mode:'recorded',raw:JSON.stringify({record:example})})
  assert.deepEqual(r,example)
})
test('a large asynchronous job completes with a disposable context',async()=>{
  const code="export default {role:'insertion',async run({start}){const frames=[start];for(let time=1;time<=11000;time++) frames.push({time,q:[1]});return {frames,halt:true}}}"
  const r=await run({insertion:code})
  assert.equal(normalize(r).frames.length,11001)
})
test('only display values are retained and event observations are never inferred',()=>{
  const data=normalize({...example,events:[],internal:'hidden'})
  assert.equal(data.internal,undefined)
  assert.equal(data.events.length,0)
  assert.equal(locate(data.frames,4),3)
  assert.equal(sample(data.frames,4),data.frames[3])
  const middle=sample(data.frames,4.5)
  assert.equal(middle.interpolated,true)
  assert.equal(middle.gap,null)
})
test('reject malformed documents, invalid geometry, nonfinite values and out-of-range events',()=>{
  for(const invalid of ['{','null','[]','[1]','{"cases":null,"label":{}}']) assert.throws(()=>readCases(invalid))
  const frame=example.frames[0]
  const guide=example.scene.guide
  for(const bad of [
    {frames:[]},{frames:[frame,frame]}, {frames:[{...frame,tip:[0,Infinity,0]}]},
    {frames:[{...frame,axis:[0,0,0]}]}, {events:[{time:-1}]}, {events:[{time:10}]},
    {chapters:[{time:20}]}, {scene:{...example.scene,guide:{...guide,inner:guide.outer}}},
    {scene:{...example.scene,guide:{...guide,sections:[{length:3,outer:1}]}}}
  ]) assert.throws(()=>normalize({...example,...bad}))
})
test('the documented recording is playable',()=>{
  const json=fs.readFileSync(fs.existsSync('GUIDE.md')?'GUIDE.md':'README.md','utf8').split('~~~json')[1].split('~~~')[0]
  assert.equal(normalize(JSON.parse(json)).end,1)
})

const {factsFor,endpoint,settings,payload,publicQuestion}=require('../src/model.js')
test('model connections are explicit and require a clean HTTPS address',()=>{
  assert.equal(endpoint('https://gateway.invalid'),'https://gateway.invalid/v1/chat/completions')
  for(const tail of ['','/','/chat/completions','/chat/completions/']){
    assert.equal(endpoint('https://gateway.invalid/custom/v1'+tail),'https://gateway.invalid/custom/v1/chat/completions')
  }
  for(const bad of ['http://example.invalid','ftp://x','https://u:p@x','https://x/?secret','https://x/#a','/relative'])
    assert.throws(()=>endpoint(bad))
  assert.throws(()=>settings('https://x','','model'))
  assert.throws(()=>settings('https://x','invalid key','model'))
  assert.throws(()=>settings('https://x','temporary','model\nnot-allowed'))
})
test('model context contains only fixed observations, including a terminal state distinct from contact',()=>{
  const privateText='never-share-this'
  const r={events:[{code:'touch',title:privateText,actual:privateText,requested:privateText,detail:privateText,time:17}],
    start:3,end:30,frames:[{time:17,gap:-6.78345}],status:'Controller finished',note:privateText,evidence:privateText,comparison:privateText}
  const facts=factsFor(r,0)
  const data=payload('example',facts,[],'请解释还有哪些可能性。')
  assert.match(data.messages[0].content,/几何接触告警/)
  assert.match(data.messages[0].content,/控制器报告完成/)
  assert.match(data.messages[0].content,/间隙为负/)
  assert.doesNotMatch(JSON.stringify(data),/never-share-this|6\.78345|17|30/)
  assert.deepEqual(factsFor(r,0,true),['示意标记，不能用于判断真实故障'])
  r.events[0].code='evContact'
  r.events[0].axisCheck=true
  const projected=factsFor(r,0).join(' ')
  assert.match(projected,/支点到针轴的距离超限/)
  assert.doesNotMatch(projected,/几何接触告警|never-share-this|\d/)
  delete r.events[0].axisCheck
  r.events[0].code='evDenied'
  r.events[0].title='预检拒绝，零动作'
  r.events[0].time=r.end=r.start
  assert.match(factsFor(r,0).join(' '),/预检未通过.*零时长记录/)
  r.events[0].title='Second feed rejected'
  assert.match(factsFor(r,0).join(' '),/后续进给被拒/)
})
test('question guard rejects values, credentials and code and retains free-form follow-ups',()=>{
  for(const q of ['12 mm','１．２毫米','零点五毫米','API Key test','sk-secret','code(){}','a+b=c','const x','运动学数据','退针策略','https://x'])
    assert.throws(()=>publicQuestion(q))
  const q='能用中文举例解释这里的风险吗。'
  assert.equal(publicQuestion(q),q)
  const earlier=['首轮','追问','再问'].map(question=>({question,answer:'模型答复'}))
  const msgs=payload('example',[],earlier,q).messages
  assert.deepEqual(msgs.map(m=>m.role),['system','user','assistant','user','assistant','user'])
  assert.equal(msgs.at(-1).content,q)
  assert.doesNotMatch(JSON.stringify(msgs),/首轮/)
})
