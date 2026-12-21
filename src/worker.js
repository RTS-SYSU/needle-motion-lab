import variant from '@jitl/quickjs-singlefile-cjs-release-sync'
import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core'

// One WebAssembly runtime per job. Never evaluate user text with host JS APIs.
// The page also terminates this worker on cancellation or an elapsed-time cap.
async function evaluate(job) {
  const QuickJS = await newQuickJSWASMModuleFromVariant(variant)
  const vm = QuickJS.newContext()
  const runtime = vm.runtime
  const deadline = Date.now() + 30000
  runtime.setMemoryLimit(128 * 1024 * 1024)
  runtime.setMaxStackSize(1024 * 1024)
  runtime.setInterruptHandler(() => Date.now() > deadline)
  function checked(result, label) {
    if (!result.error) return result.value
    // Only accept a short string, not a guest object graph or a stack trace.
    let message = 'Script failed'
    try {
      const prop = vm.getProp(result.error, 'message')
      if (vm.typeof(prop) === 'string') message = vm.getString(prop).slice(0, 400)
      prop.dispose()
    } finally {
      result.error.dispose()
    }
    throw Error(label + ' · ' + message)
  }
  function property(name) {
    const value = vm.getProp(vm.global, name)
    const text = vm.typeof(value) === 'string' ? vm.getString(value) : null
    value.dispose()
    return text
  }
  function flush() {
    while (true) {
      const count = checked(runtime.executePendingJobs(100), 'Async job')
      if (Date.now() > deadline) throw Error('Time limit exceeded.')
      if (!count) return
    }
  }
  try {
    checked(vm.evalCode(SUPPORT_SOURCE, 'support.js'), 'Support').dispose()
    const {scripts, ...request} = job
    for (const role of ['kinematics', 'withdrawal', 'insertion']) {
      if (!scripts[role]) continue
      const namespace = checked(vm.evalCode(scripts[role], role + '.mjs', {type:'module'}), role)
      flush()
      // Scripts export plain objects synchronously. Hooks may be asynchronous.
      const value = vm.getProp(namespace, 'default')
      const tag = vm.getProp(value, 'role')
      const matches = vm.typeof(tag) === 'string' && vm.getString(tag) === role
      if (matches) vm.setProp(vm.global, 'lab_' + role, value)
      tag.dispose()
      value.dispose()
      namespace.dispose()
      if (!matches) throw Error('Expected a default export with role "' + role + '".')
    }
    const payload = vm.newString(JSON.stringify(request))
    vm.setProp(vm.global, 'labRequest', payload)
    payload.dispose()
    checked(vm.evalCode(SESSION_SOURCE, 'session.js'), 'Session').dispose()
    let done = false
    for (let i=0; i<5 && !done; i++) {
      const step = checked(vm.evalCode('advance()'), 'Session')
      done = vm.eq(step, vm.true)
      step.dispose()
      flush()
      const failure = property('labFailure')
      if (failure != null) throw Error(failure || 'Script failed.')
    }
    if (!done) throw Error('Unfinished session.')
    // Serialize only after the final promise and its jobs have settled.
    checked(vm.evalCode('globalThis.labOutput = JSON.stringify(globalThis.labResponse); void 0'), 'Result').dispose()
    const result = property('labOutput')
    if (!result || result.length > 12 * 1024 * 1024) throw Error('Missing or oversized result.')
    return result
  } finally {
    vm.dispose()
  }
}

self.onmessage = async event => {
  try {
    const json = await evaluate(event.data)
    self.postMessage({json})
  } catch (error) {
    self.postMessage({error: String(error?.message || 'Run failed').slice(0, 450)})
  }
}
