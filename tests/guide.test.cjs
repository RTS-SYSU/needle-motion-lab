const test = require('node:test')
const assert = require('node:assert/strict')
const {evaluate} = require('./worker.cjs')
const {normalize, sample, axisDistance} = require('../src/format.js')
const {example, templates} = require('../src/templates.js')
const {stopsFor,historyReading,fileReading} = require('../src/reading.js')
const {factsFor} = require('../src/model.js')

const scripts = Object.fromEntries(['kinematics', 'insertion', 'withdrawal']
  .map(role => [role, templates[role + '.js']]))

test('the case guide can seek to samples without changing findings or model facts',()=>{
  const raw=structuredClone(example)
  const first=raw.frames[0].time
  const text={title:'local-only',summary:'private detail',why:'x'.repeat(1500)}
  raw.events[1].time=raw.events[0].time
  raw.reading={zh:text,en:text,sample:first,href:'unused'}
  raw.events[0].translation={language:'zh',title:'translated',detail:'local-only'}
  const result=normalize(raw), stops=stopsFor(result,k=>k)
  assert.equal(result.reading.zh.why.length,1200)
  assert.equal(result.reading.href,undefined)
  assert.equal(result.events[0].translation.title,'translated')
  assert.equal(stops.find(x=>x.sample).time,first)
  assert.deepEqual(stops.filter(x=>x.index!=null).map(x=>x.index),[0,1])
  assert.equal(result.events.length,2)
  assert.doesNotMatch(JSON.stringify(factsFor(result,0)),/private detail|local-only|translated/)
  raw.reading.sample=raw.frames.at(-1).time+1
  assert.throws(()=>normalize(raw),/inspection sample/)
  delete raw.reading
  assert.equal(normalize(raw).reading,null)
})

test('an archived touch retains the historical interpretation',()=>{
  const reading=historyReading({events:[{code:'touch',title:'Old event'}]},k=>k)
  assert.equal(reading.summary,'historicalOverlap')
})

test('unannotated files quote the selected alert without guessing a contact object',()=>{
  const row=normalize({...example,events:[
    {time:0,title:'First observation'},
    {time:1,level:'alert',title:'Flag',code:'touch',requested:'left',actual:'right'}
  ]})
  const page=fileReading(row,key=>key,time=>time+' s')
  assert.equal(page.title,'1 s · Flag')
  assert.equal(page.summary,'request left · actual right')
  assert.doesNotMatch(JSON.stringify(page),/eye|tube|hub/i)
  assert.equal(fileReading({events:[]},key=>key,String).summary,'fileOnly')
})

test('axis measurements use the perpendicular, including a projection ahead of the tip',()=>{
  const raw=structuredClone(example)
  raw.scene.guide.start=[2,3,4]
  raw.scene.guide.axisLimit=2
  Object.assign(raw.frames[0],{tip:[0,1,4],axis:[5,0,0],axisPeak:true})
  raw.events[0].axisCheck=true
  const {scene,frames,events}=normalize(raw)
  assert.deepEqual(axisDistance(scene.guide,frames[0]),{foot:[2,1,4],ahead:2,value:2})
  assert.equal(frames[0].axisPeak,true)
  assert.equal(events[0].axisCheck,true)
  assert.equal(sample(frames,(frames[0].time+frames[1].time)/2).axisPeak,undefined)
  assert.equal(normalize(example).events[0].axisCheck,false)
  const onAxis={tip:[8,3,4],axis:[1,0,0]}
  assert.deepEqual(axisDistance(scene.guide,onAxis),{foot:[2,3,4],ahead:-6,value:0})
  raw.frames[0].turn=[0,raw.frames[1].time]
  assert.deepEqual(normalize(raw).frames[0].turn,raw.frames[0].turn)
  raw.frames[0].turn=[0,raw.frames.at(-1).time+1]
  assert.throws(()=>normalize(raw),/turn window/)
  delete raw.frames[0].turn
  raw.scene.guide.axisLimit=-1
  assert.throws(()=>normalize(raw),/axis distance limit/)
})

test('the demo port is on the front sclera and the hub ends at the entry pivot',async()=>{
  const {Vector3}=await import('three')
  const v=p=>new Vector3(...p)
  for (const raw of [example, JSON.parse(templates['case.json'])]) {
    const {scene,frames}=normalize(raw)
    const {center,radius,guide,iris,aperture}=scene
    const angle=v(iris).angleTo(v(aperture.axis))
    // A drawing constraint on this illustration only. Imported scenes keep
    // their own landmarks, dimensions, seats and recorded motion.
    assert.ok(angle>Math.PI/5 && angle<Math.PI/3,'port must be beyond the iris on the front hemisphere')
    const entry=v(center).addScaledVector(v(aperture.axis),radius)
    const tube=guide.sections.at(-1)
    const hub=guide.sections.slice(0,-1)
    const depth=hub.reduce((sum,s)=>sum+s.length,0)
    assert.ok(hub.every(s=>s.outer>aperture.radius) && tube.outer<aperture.radius)
    for(let i=0;i<=190;i++){
      const axis=v(sample(frames,i/20).guideAxis)
      const mouth=v(guide.start).addScaledVector(axis,guide.offset)
      const seat=mouth.clone().addScaledVector(axis,depth)
      const end=mouth.clone().addScaledVector(axis,guide.length)
      assert.ok(seat.distanceTo(entry)<1e-9,'the hub-to-tube transition must remain at the opening')
      assert.ok(mouth.distanceTo(v(center))>radius && end.distanceTo(v(center))<radius)
      // On the circular rim plane the tilted tube has an elliptical section.
      const cosine=-axis.dot(v(aperture.axis))
      const sag=radius-Math.sqrt(radius**2-aperture.radius**2)
      assert.ok(cosine>0 && tube.outer+sag*Math.sqrt(Math.max(0,1-cosine**2))<aperture.radius*cosine)
    }
  }
})

test('overview shows the iris and entry together and the projected tube starts at the pivot',async()=>{
  const {Vector3}=await import('three')
  const {reference}=await import('../src/camera.js')
  const {View}=await import('../src/view.js')
  const {scene,frames}=normalize(example)
  const {home}=reference(scene)
  const port=new Vector3(...scene.aperture.axis)
  const facing=direction=>direction.clone().applyQuaternion(home).z
  assert.ok(facing(port)>.5 && facing(new Vector3(...scene.iris))>.5)
  const entry=new Vector3(...scene.center).addScaledVector(port,scene.radius)
  for (const time of [0,4,4.5,5,5.5,6,7,9.5]) {
    const frame=sample(frames,time), parts=[]
    const tube=(start,axis,length,radius,type)=>{
      if (type==='guide') parts.push({start,end:start.clone().addScaledVector(axis,length)})
    }
    View.prototype.drawTools.call({data:{scene},frame,tube})
    assert.ok(parts.at(-2).end.distanceTo(entry)<1e-9)
    assert.ok(parts.at(-1).start.distanceTo(entry)<1e-9)
  }
})

test('the illustration turns the guide around a fixed opening without lateral drift', async () => {
  const {Vector3} = await import('three')
  const vector = values => new Vector3(...values)
  const {scene, frames} = normalize(example)
  const {guide, radius, center} = scene
  const pivot = vector(guide.start)
  const opening = vector(center).addScaledVector(vector(scene.aperture.axis), radius)
  assert.ok(pivot.distanceTo(opening) < 1e-9)
  assert.ok(guide.offset < 0 && guide.offset + guide.length > 0)
  const at = time => sample(frames, time)
  assert.ok(vector(at(4).guideAxis).angleTo(vector(at(6).guideAxis)) > Math.PI / 6)
  // The supplied rows keep the shaft centered. Check the interpolated frames
  // too, including both sides of the handoff and the tip's return trip.
  for (let i = 0; i <= 190; i++) {
    const pose = at(i / 20)
    const shaft = vector(pose.axis)
    assert.ok(vector(pose.guideAxis).distanceTo(shaft) < 1e-9)
    assert.ok(vector(pose.tip).sub(pivot).cross(shaft).length() < 1e-9)
  }
  for (const {time, point} of example.events) assert.deepEqual(at(time).tip, point)
  const depth = pose => vector(pose.tip).sub(pivot).dot(vector(pose.guideAxis))
  assert.ok(depth(frames[0]) < guide.offset)
  assert.ok(depth(at(5)) > guide.offset + guide.length)
  assert.ok(depth(frames.at(-1)) < guide.offset)
  assert.ok(vector(at(9.4).guideAxis).distanceTo(vector(frames.at(-1).guideAxis)) < 1e-12)
})

test('running the templates forwards each supplied guide direction across the join', async () => {
  const output = await evaluate({raw:templates['case.json'], scripts})
  assert.deepEqual(output.scene.aperture, example.scene.aperture)
  assert.deepEqual(output.frames.map(f => [f.time, f.axis, f.guideAxis]),
    example.frames.map(f => [f.time, f.axis, f.guideAxis]))
})

test('independent, hidden and omitted guide directions retain distinct meanings', async () => {
  const data = structuredClone(example)
  data.frames[3].guideAxis = [0, 1, 0]
  data.frames[4].guideAxis = null
  delete data.frames[5].guideAxis
  const result = normalize(await evaluate({raw:JSON.stringify(data), scripts}))
  assert.deepEqual(sample(result.frames, 4).guideAxis, [0, 1, 0])
  assert.equal(sample(result.frames, 5).guideAxis, null)
  assert.deepEqual(sample(result.frames, 6).guideAxis, result.scene.guide.axis)
})

test('a guide and an opening can be supplied independently', () => {
  const withPort = aperture => normalize({...example, scene:{...example.scene, aperture}})
  assert.equal(withPort(null).scene.aperture, null)
  assert.ok(withPort(null).scene.guide)
  const portOnly = normalize({...example, scene:{...example.scene, guide:null}})
  assert.equal(portOnly.scene.aperture.radius, example.scene.aperture.radius)
  assert.equal(portOnly.scene.guide, null)
  for (const radius of [0, -1, example.scene.radius, Infinity]) {
    assert.throws(() => withPort({axis:[1,0,0], radius}))
  }
  assert.throws(() => withPort({axis:[0,0,0], radius:0.1}))
})
