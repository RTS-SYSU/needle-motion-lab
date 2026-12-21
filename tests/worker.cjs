// Use the browser build and a separate WebAssembly runtime for each input.
// This runner is for trusted developer fixtures, never a server execution API.
const {runInNewContext} = require('node:vm')
const {workerSource} = require('../build.cjs')
const source = workerSource()
async function evaluate(request) {
  let reply
  const self = {location:{href:'blob:file:///test'}, postMessage:value=>{ reply=value }}
  const env = {self, console, WebAssembly, URL, TextDecoder, TextEncoder, atob, btoa, performance,
    WorkerGlobalScope:Function, importScripts:()=>{}, setTimeout,clearTimeout}
  runInNewContext(source, env, {codeGeneration:{strings:false,wasm:true}})
  await self.onmessage({data:{mode:'full',language:'en',index:0,...request}})
  if (reply.error) throw Error(reply.error)
  return JSON.parse(reply.json)
}
module.exports = {evaluate}
