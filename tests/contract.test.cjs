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
  const json=fs.readFileSync('README.md','utf8').split('~~~json')[1].split('~~~')[0]
  assert.equal(normalize(JSON.parse(json)).end,1)
})

test('case chat distinguishes a current failure from browsing other examples',()=>{
  require('../src/chat.js')
  const {intent}=globalThis.CaseChat
  assert.equal(intent('Show me failure cases'),'examples')
  assert.equal(intent('这个反例为什么失败？'),'why')
  assert.equal(intent('那差多少？'),'numbers')
  assert.equal(intent('最后完成了吗？'),'finish')
  assert.equal(intent('How was this verified?'),'evidence')
  assert.equal(intent('Replay the event'),'time')
  assert.equal(intent('unrelated'),'')
})

test('the shipped question classifier works without a browser model', async()=>{
  require('../src/chat.js')
  const {classify,nearest}=globalThis.CaseChat
  for(const [text,category] of [
    ['请问还剩几微米','numbers'],['能带我到那个瞬间吗','time'],['what went wrong here','why'],
    ['还有别的吗','examples'],['这个判断靠谱吗','evidence'],['how did it end','finish'],['unrelated','other']
  ]) assert.equal(nearest(text),category)
  const signal=new AbortController().signal
  let probed=false
  assert.deepEqual(await classify('还剩几微米','why',signal,{availability:async()=>{probed=true}}),
    {topic:'numbers',native:false})
  assert.equal(probed,false)
  for(const status of ['unavailable','downloadable','downloading']){
    let created=false
    const result=await classify('how far off','why',signal,{
      availability:async()=>status,create:async()=>{created=true}
    })
    assert.equal(created,false)
    assert.deepEqual(result,{topic:'numbers',native:false})
  }
})

test('browser model can return only an allowlisted topic and releases the session',async()=>{
  require('../src/chat.js')
  const {classify}=globalThis.CaseChat
  let output='time',released=0
  const model={availability:async()=>'available',create:async()=>({
    prompt:async()=>output,destroy:()=>released++
  })}
  const signal=new AbortController().signal
  assert.deepEqual(await classify('Find that spot','why',signal,model),{topic:'time',native:true})
  output='<img onerror="x">'
  assert.deepEqual(await classify('how did it end','time',signal,model),{topic:'finish',native:false})
  assert.equal(released,2)
})
