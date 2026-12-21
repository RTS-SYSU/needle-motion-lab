const {test}=require('node:test')
const assert=require('node:assert/strict')
const {normalize,sample}=require('../src/format.js')
const {example}=require('../src/templates.js')

test('a guide is independent of the shaft and the port is fixed',()=>{
  const raw={...example,scene:{...example.scene,aperture:{axis:[0,0,-2],radius:.11},sites:[[1,0,0]]},
    frames:example.frames.map((f,i)=>({...f,guideAxis:i===0?null:undefined,site:1}))}
  const data=normalize(raw)
  assert.deepEqual(data.scene.aperture.axis,[0,0,-1])
  assert.equal(data.frames[0].guideAxis,null)
  assert.equal(sample(data.frames,.5).guideAxis,null)
  assert.deepEqual(data.frames[5].guideAxis,data.scene.guide.axis)
  assert.equal(sample(data.frames,1.1).site,1)
  for(const aperture of [{axis:[0,0,0],radius:.12},{axis:[0,0,1],radius:1},{axis:[],radius:0}])
    assert.throws(()=>normalize({...raw,scene:{...raw.scene,aperture}}))
  assert.throws(()=>normalize({...raw,scene:{...raw.scene,sites:[]}}))
})
test('angle controls round trip even at poles, parallel landmarks and roll',async()=>{
  const {reference,anglesToRotation,rotationToAngles}=await import('../src/camera.js')
  for (const scene of [normalize(example).scene,{iris:[0,1,0],aperture:{axis:[0,1,0]}},{}]){
    const ref=reference(scene)
    for(const a of [-170,-20,0,120]) for(const e of [-90,-67,0,67,90]) for(const r of [-93,0,130]) {
      const rot=anglesToRotation(ref,a,e,r)
      const got=rotationToAngles(ref,rot,a)
      assert.ok(got.every((n,i)=>Math.abs(n-[a,e,r][i])<1e-6))
    }
  }
})
test('surface pick uses zoom, projection and pan',async()=>{
  const {surfacePoint}=await import('../src/camera.js')
  const {Vector3,Quaternion}=await import('three')
  for(const distance of [0,6]) {
    const v={w:600,h:400,target:new Vector3(),center:new Vector3(),scale:100,pan:{x:25,y:17},rotation:new Quaternion(),distance,radius:1}
    assert.deepEqual(surfacePoint(v,325,217).toArray(),[0,0,1])
    assert.equal(surfacePoint(v,100,130),null)
    const n=surfacePoint(v,375,217)
    assert.ok(Math.abs(n.length()-1)<1e-8 && n.x>0 && n.z>0)
  }
})
