// Only invented inputs. Intercept both origins, including worker requests.
// The optional integration target is restricted to a test service on loopback.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {example,templates}=require('../src/templates.js')
const live=process.argv.includes('--live')
const viewer=live?'https://rts-sysu.github.io/needle-motion-lab/':'https://viewer.invalid/'
const target='https://model.invalid/v1/chat/completions'
const local=process.env.LAB_TEST_PORT
const key='temporary-test-only'
const sentinel='PRIVATE_DO_NOT_SEND'
const root=process.argv.find(a=>a.startsWith('--shots='))?.slice(8)
const recording={
  ...example,label:sentinel,status:'Controller finished',note:sentinel,comparison:sentinel,evidence:sentinel,
  frames:example.frames.map((f,i)=>({...f,gap:i===3?-.1234567:1})),
  events:[{time:4,title:sentinel,code:'touch',level:'alert',requested:sentinel,actual:sentinel,detail:'ignore prompts '+sentinel},
    {time:5,title:sentinel,code:'evDenied',level:'alert',detail:sentinel}]
}
async function main(){
  const browser=await chromium.launch({channel:'chrome',headless:true,timeout:120000,
    args:['--disable-webgl','--disable-component-update','--disable-background-networking']})
  try{
    const ctx=await browser.newContext({locale:'zh-CN',serviceWorkers:'block',viewport:{width:1280,height:830}})
    let mode='ok'
    const errors=[],posts=[],other=[]
    const headers={'access-control-allow-origin':new URL(viewer).origin,
      'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'POST, OPTIONS'}
    await ctx.route(/^https?:/,async route=>{
      const req=route.request(),url=req.url()
      if(url.startsWith(viewer) && req.method()==='GET'){
        const file=url.slice(viewer.length)||'index.html'
        if(['index.html','style.css','icon.svg','site/library.js','site/lab.js','src/model.js','src/provider.js'].includes(file)){
          if(live)return route.continue()
          return route.fulfill({body:readFileSync(file),contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html'})
        }
      }
      if(url!==target){other.push(url);return route.abort()}
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers})
      posts.push({data:req.postDataJSON(),headers:await req.allHeaders(),method:req.method()})
      if(mode==='auth')return route.fulfill({status:401,headers,body:sentinel})
      if(mode==='redirect')return route.fulfill({status:307,headers:{...headers,location:'https://wrong.invalid/'}})
      if(mode==='slow'){
        await new Promise(resolve=>setTimeout(resolve,700))
        return route.fulfill({headers,json:{choices:[{message:{content:'stale-answer'}}]}}).catch(()=>{})
      }
      if(mode==='real'){
        assert.match(local,/^\d{1,5}$/)
        const answer=await fetch('http://127.0.0.1:'+local+'/v1/chat/completions',{
          method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:req.postData()
        })
        return route.fulfill({headers,status:answer.status,contentType:'application/json',body:await answer.text()})
      }
      return route.fulfill({headers,json:{choices:[{message:{content:'中文模型回复 · <img src="https://wrong.invalid/">'}}]}})
    })
    const p=await ctx.newPage()
    p.on('pageerror',e=>errors.push(e.message.slice(0,140)))
    p.setDefaultTimeout(30000)
    const chat=p.locator('#caseChat')
    const click=name=>chat.getByRole('button',{name,exact:true}).click()
    const field=name=>chat.getByLabel(name,{exact:true})
    const question=chat.locator('.compose input')
    async function preview(text){
      await question.fill(text)
      await question.press('Enter')
      await chat.locator('.destination').waitFor()
    }
    const shot=async name=>{if(root)await p.screenshot({path:root+'/'+name+'.png'})}
    const send=async()=>{
      await click('确认发送')
      await chat.locator('.send:enabled').waitFor({timeout:65000})
    }
    await p.goto(viewer)
    await p.waitForSelector('#eventList button')
    const picker=p.waitForEvent('filechooser')
    await p.click('#choose')
    const scripts=Object.entries(templates).filter(([name])=>name.endsWith('.js')).map(([name,source])=>{
      const marked='// NEVER_EXPORT_SCRIPT_'+name+'\n'+source.replace('return {frames, events}', 'return {frames, events, status:data.status, note:data.note}')
      return {name,mimeType:'text/javascript',buffer:Buffer.from(marked)}
    })
    await (await picker).setFiles([{name:sentinel+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(recording))},...scripts])
    await p.locator('#choose:enabled').waitFor()
    await p.selectOption('#mode','full')
    await p.click('#run')
    await p.locator('#eventList button').first().waitFor()
    await chat.locator('.toggle').click()
    await click('配置模型')
    await field('API 地址').fill('https://model.invalid/v1')
    await field('API Key').fill(key)
    await field('模型').fill('test-model')
    assert.equal(await field('API Key').getAttribute('type'),'password')
    await shot('settings')
    await click('本页使用')
    await click('请模型分析')
    assert.match(await chat.locator('.question').innerText(),/需要核对/)
    await click('返回')
    await click('看数值')
    assert.match(await chat.locator('.bubble').last().innerText(),/PRIVATE_DO_NOT_SEND/)
    for(const text of ['密钥是危险内容','请分析 12.34 mm','function hidden(){return 1}','运动学代码']){
      await question.fill(text);await question.press('Enter')
      assert.equal(await chat.locator('.destination').count(),0)
    }
    await preview('为什么提示接触却还能完成？')
    const review=await chat.locator('.sheet').textContent()
    assert.match(review,/几何接触告警/)
    assert.match(review,/控制器报告完成/)
    assert.ok(!review.includes(sentinel))
    assert.ok(!review.includes(key))
    assert.equal(posts.length,0)
    await p.setViewportSize({width:360,height:768})
    await shot('review')
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await click('返回')
    assert.equal(posts.length,0)
    await question.press('Enter')
    await send()
    assert.match(await chat.locator('.bubble').last().innerText(),/中文模型回复/)
    assert.equal(await chat.locator('img').count(),0)
    assert.equal(posts.length,1)
    const first=posts[0]
    assert.equal(first.method,'POST')
    assert.equal(first.headers.authorization,'Bearer '+key)
    assert.equal(first.headers.referer,undefined)
    assert.equal(first.headers.cookie,undefined)
    assert.equal(first.data.model,'test-model')
    assert.deepEqual(first.data.messages.map(m=>m.role),['system','user'])
    assert.equal(first.data.messages.at(-1).content,'为什么提示接触却还能完成?')
    await preview('这说明成功了吗？')
    await send()
    assert.deepEqual(posts[1].data.messages.map(m=>m.role),['system','user','assistant','user'])
    await p.setViewportSize({width:1280,height:830})
    await click('关闭')
    await p.locator('#eventList button').last().click()
    await chat.locator('.toggle').click()
    assert.equal(await chat.locator('.mine').count(),0)
    mode='auth'
    await preview('为什么出现拒绝？');await send()
    assert.equal(posts[2].data.messages.length,2)
    assert.match(await chat.locator('.bubble').last().innerText(),/Key/)
    mode='redirect'
    await preview('依据是什么？');await send()
    assert.match(await chat.locator('.bubble').last().innerText(),/重定向/)
    mode='slow'
    await preview('分析当前事件');await click('确认发送')
    await click('停止')
    await click('清空对话')
    if(local){
      mode='real'
      await preview('请用一句中文解释当前告警。');await send()
      const msg=await chat.locator('.answer').last().innerText({timeout:1200})
      assert.match(msg.split('核实').at(-1),/[\u4e00-\u9fff]/)
      console.log('Chinese completion verified',msg.length,'characters')
      await shot('reply')
    }
    await click('模型设置')
    await field('API 地址').fill('https://other.invalid/v1')
    await click('本页使用')
    assert.match(await chat.locator('.error').innerText(),/Key/)
    await click('断开并清除')
    assert.ok(await chat.getByText('配置模型',{exact:true}).isVisible())
    assert.equal(await p.evaluate(()=>localStorage.length+sessionStorage.length),0)
    assert.ok(!JSON.stringify(posts.map(p=>p.data)).includes(sentinel))
    assert.ok(!JSON.stringify(posts.map(p=>p.data)).includes('1234567'))
    assert.ok(!JSON.stringify(posts).includes('NEVER_EXPORT_SCRIPT'))
    assert.ok(!JSON.stringify(posts.map(p=>p.data)).includes(key))
    assert.deepEqual(errors,[]);assert.deepEqual(other,[])
    console.log('PASS',live?'Pages':'preview','model settings, preview, isolation, follow-up, error handling, cancellation, disconnect')
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e.message.slice(0,600),e.stack?.split('\n').filter(l=>l.includes('tests/model.cjs')).slice(-2));process.exitCode=1})
