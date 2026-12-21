const esbuild = require('esbuild')
const fs = require('node:fs')
const path = require('node:path')

const read = file => fs.readFileSync(path.join(__dirname,file), 'utf8')
function bundle(name, define = {}) {
  const result = esbuild.buildSync({
    absWorkingDir:__dirname, entryPoints: ['src/' + name + '.js'], bundle:true, write:false,
    platform:'browser', format:'iife', target:'es2022', minify:true,
    supported:{'template-literal':false}, external:['fs'], legalComments:'none', define, metafile:true,
  })
  for (const input of Object.keys(result.metafile.inputs)) {
    if (!/^(src|node_modules)\//.test(input) || input.split('/').includes('..')) {
      throw Error('Unexpected build input ' + input)
    }
  }
  return result.outputFiles[0].text
}
function workerSource() {
  return bundle('worker', {
    SUPPORT_SOURCE:JSON.stringify(bundle('support')),
    SESSION_SOURCE:JSON.stringify(read('src/session.js'))
  })
}
module.exports = {workerSource}
if (require.main !== module) return
process.chdir(__dirname)
const worker = workerSource()
// Encode the generated worker as ASCII so the embedded binary cannot leave
// control characters, line endings or byte-order ambiguities in the page.
const app = bundle('app', {WORKER_BYTES:JSON.stringify(Buffer.from(worker).toString('base64'))})
const licenses = ['@jitl/quickjs-singlefile-cjs-release-sync','quickjs-emscripten-core','@noble/hashes','three']
const notices = licenses.map(name => name + '\n\n' + read(path.join('node_modules',name,'LICENSE')).trim()).join('\n\n')
fs.mkdirSync('site', {recursive:true})
if (!fs.existsSync('site/library.js')) fs.writeFileSync('site/library.js', 'globalThis.motionLibrary = null;\n')
fs.writeFileSync('site/lab.js', app)
fs.writeFileSync('site/NOTICE.txt', notices + '\n')

const {execFileSync} = require('node:child_process')
const {templates} = require('./src/templates.js')
execFileSync('python3', ['-IB','package.py'], {input:JSON.stringify(templates)})
