// Guest-only protocol. Nothing here executes in the page or a native JS worker.
function* execute() {
  const {raw, index, mode, language} = JSON.parse(globalThis.labRequest)
  const documentData = JSON.parse(raw)
  const rows = Array.isArray(documentData) ? documentData : documentData.cases ?? [documentData]
  const data = rows[index]
  const kinematics = globalThis.lab_kinematics
  const context = {raw, documentData, data, index, mode, language, kinematics}
  if (mode === 'recorded') {
    if (typeof kinematics?.replay === 'function') return yield kinematics.replay(context)
    if (!data.frames) throw Error('This recording needs a kinematics script with replay().')
    return data
  }

  if (typeof kinematics?.prepare !== 'function' || typeof kinematics.pose !== 'function') {
    throw Error('Expected prepare() and pose() in kinematics.')
  }
  const model = yield kinematics.prepare(context)
  const env = {...context, model}
  function stateKey(q) {
    if (!Array.isArray(q) || !q.length || q.length > 256 || !q.every(Number.isFinite)) {
      throw Error('Expected a nonempty, finite state vector q.')
    }
    return JSON.stringify(q)
  }
  const frames = [], events = [], chapters = []
  let reached = {time: model.initial?.time ?? 0, q: model.initial?.q}
  stateKey(reached.q)
  let previous
  const stages = mode === 'full' ? ['insertion', 'withdrawal'] : [mode]
  for (const role of stages) {
    const strategy = globalThis['lab_' + role]
    if (typeof strategy?.run !== 'function') throw Error('Missing ' + role + ' run().')
    // Keep an independent copy of the boundary, including the initial reading.
    const time = reached.time, key = stateKey(reached.q)
    const start = {time, q: reached.q.slice()}
    const output = yield strategy.run({...env, start, previous})
    if (!Array.isArray(output?.frames) || !output.frames.length) {
      throw Error(role + ' must return its starting frame, even if it stops immediately.')
    }
    if (output.halt != null && typeof output.halt !== 'boolean') throw Error('halt must be a boolean.')
    const first = output.frames[0]
    if (first.time !== time || stateKey(first.q) !== key) {
      throw Error(role + ' did not start at the reached time and state.')
    }
    if (frames.length + output.frames.length > 30001) throw Error('Too many samples.')
    for (let i = 0; i < output.frames.length; i++) {
      const frame = output.frames[i]
      stateKey(frame.q)
      if (i === 0 && frames.length) continue
      if (frames.length && !(frame.time > reached.time)) throw Error('Sample times must increase.')
      reached = {time:frame.time, q:frame.q.slice()}
      const pose = kinematics.pose(reached.q.slice(), env, frame)
      if (!pose?.tip || !pose.axis) throw Error('pose() must return tip and axis.')
      frames.push({...pose, ...reached, phase:frame.phase ?? role})
    }
    if (output.events != null && !Array.isArray(output.events)) throw Error('Expected an array of events.')
    for (const event of output.events ?? []) events.push(event)
    if (output.chapters != null && !Array.isArray(output.chapters)) throw Error('Expected an array of chapters.')
    for (const marker of output.chapters ?? []) chapters.push(marker)
    previous = output
    if (output.halt) break
  }
  return {scene:model.scene, frames, events, chapters, status:previous.status,
    note:previous.note, evidence:previous.evidence, comparison:previous.comparison, reading:previous.reading}
}

// Resume only after each hook settles. Projection, validation and serialization
// run on a clean synchronous guest stack, outside promise continuations.
const pipeline = execute()
let ready = true, pending
function advance() {
  if (!ready) throw Error('The script did not settle its promise.')
  const step = pipeline.next(pending)
  pending = undefined
  if (step.done) {
    globalThis.labResponse = step.value
    return true
  }
  ready = false
  Promise.resolve(step.value).then(value => {
    pending = value
    ready = true
  }, error => {
    globalThis.labFailure = String(error?.message || error).slice(0, 400)
  })
  return false
}
