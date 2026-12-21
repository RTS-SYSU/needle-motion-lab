// Drive the reviewed browser bundle with only the built-in illustration.
// Both renderer paths exercise the same camera and time cursor.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const live=process.argv.includes('--live')
const index=process.argv.find(x=>x.endsWith('index.html'))||'index.html'
const url=live?'https://rts-sysu.github.io/needle-motion-lab/':pathToFileURL(resolve(index)).href

async function exercise(browser,gpu) {
  const context=await browser.newContext({locale:'zh-CN',offline:!live,serviceWorkers:'block',viewport:{width:1360,height:900}})
  const p=await context.newPage()
  const errors=[],network=[]
  p.setDefaultTimeout(30000)
  p.on('pageerror',e=>errors.push(e.message.slice(0,160)))
  p.on('console',m=>{if (m.type()==='error') errors.push(m.text().slice(0,160))})
  await context.route(/^https?:\/\//,route=>{
    const req=route.request()
    if(live && req.method()==='GET' && ['','icon.svg','style.css','site/library.js','site/lab.js'].some(a=>req.url()===url+a))
      return route.continue()
    network.push(req.resourceType())
    return route.abort()
  })
  if (!gpu) await p.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return type==='webgl2'?null:get.call(this,type,...args)
    }
  })
  try {
    await p.goto(url,{waitUntil:'load',timeout:120000})
    const $=sel=>p.locator(sel)
    const click=sel=>$(sel).click()
    const get=sel=>$(sel).textContent()
    const pose=async()=>[await get('#clock'),await get('#tip')]
    const shot=()=>$('#viewport').screenshot({animations:'disabled'})
    const move=async (dx,dy)=>{
      const box=await $('#world').boundingBox()
      const x=box.x+box.width/2,y=box.y+box.height/2
      await p.mouse.move(x,y)
      await p.mouse.down()
      await p.mouse.move(x+dx,y+dy,{steps:4})
      await p.mouse.up()
    }
    await $('#eventList button').first().waitFor()
    assert.equal(await $('#mesh').getAttribute('data-active'),String(gpu))
    const time=await pose()
    const original=await shot()
    await $('#opacity').fill('100')
    assert.equal(await get('#alphaText'),'100%')
    assert.ok(!(await shot()).equals(original))
    await click('#toggleEye')
    assert.equal(await get('#alphaText'),'28%')
    await $('#opacity').fill('0')
    assert.equal(await get('#alphaText'),'0%')
    await $('#opacity').fill('28')
    const before=await get('#degree')
    await move(32,147)
    assert.notEqual(await get('#degree'),before)
    await click('#undo')
    assert.equal(await get('#degree'),before)
    await click('#guideView')
    const faded=await get('#alphaText')
    assert.notEqual(faded,'28%')
    await click('#toggleEye')
    assert.equal(await get('#alphaText'),'100%')
    await click('#toggleEye')
    assert.equal(await get('#alphaText'),faded)
    await click('#home')
    assert.equal(await get('#alphaText'),'28%')
    await click('#guideView')
    await click('#pose')
    await click('#cut')
    await click('#grid')
    await click('#cam-side')
    await click('#cam-front')
    const degrees=async()=>Promise.all(['azimuth','elevation','roll'].map(id=>$('#'+id).inputValue()))
    assert.deepEqual(await degrees(),['0','0','0'])
    await $('#azimuth').fill('30.6')
    await $('#azimuth').press('Enter')
    await $('#elevation').fill('90')
    await $('#elevation').press('Enter')
    assert.deepEqual(await degrees(),['30.6','90','0'])
    await click('#save')
    await click('#cam-tube')
    assert.equal(await $('#cam-parallel').getAttribute('aria-pressed'),'true')
    assert.equal(await $('#cam-perspective').isEnabled(),gpu)
    await click('#recall button:first-child')
    assert.deepEqual(await degrees(),['30.6','90','0'])
    await click('#cam-tip')
    await click('#hideCamera')
    await click('#home')
    await click('#spin')
    await p.waitForFunction(d=>document.querySelector('#degree').textContent!==d,before)
    await click('#spin')
    assert.equal(await $('#spin').getAttribute('aria-pressed'),'false')
    assert.deepEqual(await pose(),time)
    await click('#home')
    await click('#cube')
    assert.notEqual(await get('#degree'),before)
    await click('#section')
    assert.equal(await $('#mesh').isVisible(),false)
    assert.ok(await $('#shell').isHidden())
    await click('#guideView')
    await click('#next')
    assert.match(await get('#clock'),/^6 s/)
    await click('#prev')
    assert.deepEqual(await pose(),time)
    await click('#run')
    await click('#play')
    assert.equal(await $('#guideView').getAttribute('aria-pressed'),'true')
    await click('#home')
    for (const width of [820,390,320]) {
      await p.setViewportSize({width,height:740})
      await click('#pose')
      await click('#cam-eye')
      await click('#hideCamera')
      await $('#opacity').fill('50')
      assert.equal(await get('#alphaText'),'50%')
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      assert.ok(await $('#lens').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    }
    assert.deepEqual(errors,[])
    assert.deepEqual(network,[])
    console.log('PASS',gpu?'WebGL 2':'Canvas','eye, guide, camera, input, time, mobile widths, network')
  } finally {await context.close()}
}

async function main() {
  const browser=await chromium.launch({channel:'chrome',headless:true,timeout:120000,
    args:['--disable-background-networking','--disable-component-update','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
  try {
    for(const gpu of [true,false]) await exercise(browser,gpu)
  } finally { await browser.close() }
}
main().catch(e=>{console.error(e.message.slice(0,530),e.stack?.split('\n').filter(s=>s.includes('viewport.cjs')).slice(-3));process.exitCode=1})
