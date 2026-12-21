const test = require('node:test')
const assert = require('node:assert/strict')
const {evaluate} = require('./worker.cjs')
const {normalize, sample} = require('../src/format.js')
const {example, templates} = require('../src/templates.js')

const scripts = Object.fromEntries(['kinematics', 'insertion', 'withdrawal']
  .map(role => [role, templates[role + '.js']]))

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
