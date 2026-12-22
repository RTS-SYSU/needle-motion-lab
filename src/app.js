import {mount} from './chat.js'
import {factsFor} from './model.js'
import {roles, text, normalize, readCases, MAX_CASE, MAX_SCRIPT, sample, locate, axisDistance} from './format.js'
import {icon} from './icons.js'
import {translator} from './strings.js'
import {example,templates} from './templates.js'
import {View} from './view.js'
import {navigation} from './navigation.js'
import {caseGuide} from './reading.js'

const $ = id => document.getElementById(id)
const html = (tag, value, style) => {
  const el = document.createElement(tag)
  if (value != null) el.textContent = value
  if (style) el.className = style
  return el
}
function title(el, value) {
  el.title = value
  el.setAttribute('aria-label', value)
}
const view = new View($('world'),$('overlay'), mode => {
  for (const key of ['home','focus','section','guideView']) $(key).setAttribute('aria-pressed',String((key==='guideView'?'guide':key)===mode))
  $('orbitHint').textContent = t(mode==='section' ? 'detailHint' :
    window.matchMedia('(pointer:coarse)').matches ? 'touchHint' : 'orbitHint')
},key=>t(key))
let language = /^zh/i.test(navigator.language) ? 'zh' : 'en'
const library=globalThis.motionLibrary
let t = translator(language,library?.captions)
const nav=navigation(view,key=>t(key))
let files = {}, rows = [], epoch = 0, loading = false, job = null, slot = null
let stopAt = null
let result = null, source = 'demo', selected = -1, time = 0, anim = 0, lastTick = 0
const format = n => String(Number(n.toFixed(6)))
const seconds = n => format(n) + ' s'
const reading=caseGuide({$,html,seconds,t:key=>t(key),compare:playRecord,inspect:stop=>{
  pause()
  if (stop.index!=null) eventDetail(stop.index)
  else if (stop.peak) showPeak(stop.peak)
  else {
    seek(stop.time)
    if (stop.sample) view.setMode('section')
  }
  const viewport=$('viewport')
  if (viewport.getBoundingClientRect().bottom>window.innerHeight || viewport.getBoundingClientRect().top<0)
    viewport.scrollIntoView({block:'nearest'})
}})
const label = (id, key) => $(id).querySelector('span').textContent=t(key)
const demo = () => !roles.some(r => files[r])
function hint(message, error = false) {
  $('inputStatus').textContent = message
  $('inputStatus').className = error ? 'error' : ''
}
function needed() {
  const mode = $('mode').value
  const keys = ['data']
  if (mode !== 'recorded' || (files.data && !rows[$('caseSelect').selectedIndex]?.playable)) keys.push('kinematics')
  if (mode === 'full' || mode === 'insertion') keys.push('insertion')
  if (mode === 'full' || mode === 'withdrawal') keys.push('withdrawal')
  return keys
}
function presentSlots() {
  const required = needed()
  $('slots').replaceChildren()
  for (const role of roles) {
    const chosen = files[role]
    const box = html('div',null,'slot' + (chosen?' filled':''))
    const item = html('button')
    item.id='pick-'+role
    item.disabled = loading || Boolean(job) || (Boolean(files.data?.readOnly) && role!=='data')
    const details=html('span')
    const subtitle = chosen ? chosen.name : role === 'data' ? 'JSON' : 'JS'
    details.append(html('b',t(role)),html('small',subtitle))
    item.append(icon(role),details)
    if (!chosen) item.append(html('em', t(required.includes(role) ? 'add' : 'optional')))
    item.onclick = () => openPicker(role)
    title(item, t(role)+' · '+subtitle)
    box.append(item)
    if (chosen) {
      const remove=html('button',null,'remove')
      remove.disabled = loading || Boolean(job)
      title(remove,t('remove')+' '+t(role))
      remove.append(icon('close'))
      remove.onclick = () => {
        resetOutput()
        delete files[role]
        if (role === 'data') rows = []
        refreshFiles()
        if (demo()) showDemo()
      }
      box.append(remove)
    }
    $('slots').append(box)
  }
}
function filterCases() {
  const search=$('filter').value.trim().toLowerCase()
  for (const option of $('caseSelect').options) {
    const hidden=!rows[option.index].search.includes(search)
    option.hidden=option.disabled=hidden
  }
  if ($('caseSelect').selectedOptions[0]?.hidden || $('caseSelect').selectedIndex<0)
    $('caseSelect').selectedIndex=rows.findIndex(row=>row.search.includes(search))
}
function refreshFiles(index = Number($('caseSelect').value) || 0) {
  $('caseSelect').replaceChildren()
  for (const [i,row] of rows.entries()) {
    $('caseSelect').add(new Option((i+1)+'  ·  '+row.name,String(i)))
  }
  $('caseSelect').selectedIndex = rows.length ? Math.min(rows.length-1,index) : -1
  $('caseRow').hidden = rows.length<2
  $('filter').hidden=rows.length<8
  $('filter').placeholder=t('search')
  if ($('filter').hidden) $('filter').value=''
  filterCases()
  $('caseCount').textContent=String((library?.records.length||0)+(files.data && !inLibrary()?rows.length:0)+1)
  for (const id of ['mode','caseSelect','filter','choose','example','lang','cases','inspect']) $(id).disabled = loading || Boolean(job)
  if (files.data?.readOnly) {
    $('mode').disabled=true
    $('inspect').disabled=true
  }
  presentSlots()
  const missing = needed().filter(r=>!files[r])
  if (!job && !loading) {
    const ready=source==='recorded' && result && needed().length===1 ? 'previewReady':'inputReady'
    hint(demo() ? '' : missing.length ? t('required')+'  '+missing.map(t).join(' / ') : t(ready))
  }
  const none=files.data && $('caseSelect').selectedIndex<0
  if (none) hint(t('noMatch'))
  $('run').disabled = loading || (!job && !demo() && (missing.length>0 || none))
  label('run',job?'cancel':demo()?'playDemo':'run')
  icon(job?'close':'play',$('run').querySelector('i'))
  $('clear').disabled = demo() && !job && !loading && source==='demo'
}
function openPicker(role) {
  slot = role
  const picker = $('picker')
  picker.multiple = !role
  picker.accept = !role ? '.js,.mjs,.json' : role==='data' ? '.json' : '.js,.mjs'
  picker.value=''
  picker.click()
}
function roleOf(name, target) {
  const filename = name.toLowerCase()
  if (filename.endsWith('.json') && (!target || target==='data')) return 'data'
  if (/\.(m?js)$/.test(filename) && target!=='data') {
    if (target) return target
    return roles.slice(1).find(key => filename === key+'.js' || filename===key+'.mjs')
  }
}
async function readFiles(list, target) {
  if (!list.length || job || loading) return
  const current = ++epoch
  loading = true
  refreshFiles()
  hint(t('loading'))
  let error,preview=false
  try {
    if (list.length > 4 || target && list.length!==1) throw Error(t('limit'))
    const updates = {}
    let cases
    for (const f of list) {
      const role = roleOf(f.name,target)
      if (!role || role in updates) throw Error(t('badSlot'))
      if (f.size > (role==='data' ? MAX_CASE : MAX_SCRIPT)) throw Error(t('tooBig'))
      const raw = new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())
      if (epoch !== current) return
      if (!raw.trim()) throw Error(t('badSlot'))
      if (role==='data') cases = readCases(raw)
      updates[role] = {name:text(f.name,120),raw}
    }
    if (files.data?.readOnly && !updates.data) throw Error(t('readOnly'))
    resetOutput()
    Object.assign(files,updates)
    if (cases) {
      rows = cases
      $('filter').value=''
      $('caseSelect').value = '0'
      preview=list.length===1 && rows[0].playable
      if (preview || (rows[0].playable && !files.kinematics)) $('mode').value = 'recorded'
      else if ($('mode').value==='recorded' && !rows[0].playable && !files.kinematics) $('mode').value = 'full'
    }
    if (updates.kinematics && $('mode').value==='recorded' && files.insertion && files.withdrawal) $('mode').value='full'
  } catch (e) { error = e.message }
  finally {
    if (current===epoch) {
      loading=false
      refreshFiles()
      if (error) hint(t('loadFail')+' · '+(error==='Invalid JSON.'?t('errorJson'):error),true)
      else if (preview) previewRecording()
    }
  }
}
function release() {
  if (!job) return
  clearTimeout(job.timer)
  job.worker.terminate()
  URL.revokeObjectURL(job.url)
  job = null
}
function discard() {
  ++epoch
  release()
  chat.disconnect()
  loading = false
  files = {}
  rows = []
  $('filter').value=''
  $('speed').selectedIndex=2
  view.trail=true
  view.resetLayers()
  nav.translate()
  $('trail').setAttribute('aria-pressed','true')
  document.body.classList.remove('expanded')
  $('picker').value=''
  $('mode').value='full'
  refreshFiles()
  showDemo()
}
function problem(error) {
  if (/reached time and state/.test(error)) return t('errorContinuity')
  if (/needs a kinematics/.test(error)) return t('errorReplay')
  if (/interrupted|Time limit/.test(error)) return t('timeout')
  return text(error,450)
}
function fail(message) {
  release()
  refreshFiles()
  hint(t('failed')+' · '+problem(message),true)
  $('empty').querySelector('p').textContent = t('mismatch')
}
// Selecting a recording may display its own frames. Never start a guest
// module just because the user picked a file or changed a row.
function previewRecording() {
  if ($('mode').value==='recorded' && rows[$('caseSelect').selectedIndex]?.playable) run()
}
function run() {
  if (job) {
    ++epoch
    release()
    refreshFiles()
    hint(t('cancelled'))
    return
  }
  if (demo()) {
    if (source!=='demo' || !result) showDemo()
    pause()
    seek(result.start)
    play()
    return
  }
  if (loading || $('caseSelect').selectedIndex<0 || needed().some(r=>!files[r])) return
  const current = ++epoch
  resetOutput()
  const index = $('caseSelect').selectedIndex
  const raw = files.data.raw
  const mode = $('mode').value
  source = mode==='recorded' ? 'recorded' : 'computed'
  // Plain recordings do not initialize any interpreter or execute any script.
  if (mode==='recorded' && rows[index].playable) {
    try {
      const doc=JSON.parse(raw)
      const list=Array.isArray(doc)?doc:doc.cases ?? [doc]
      display(normalize(list[index]))
      hint(t('previewReady'))
    } catch(e) { fail(e.message) }
    return
  }
  let url
  try {
    const scripts = {}
    for (const role of roles.slice(1)) if (files[role]) scripts[role]=files[role].raw
    const binary = atob(WORKER_BYTES)
    const code = new Uint8Array(binary.length)
    for (let i=0; i<code.length; i++) code[i]=binary.charCodeAt(i)
    url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}))
    const worker = new Worker(url)
    const timer = setTimeout(() => { if (current===epoch) fail(t('timeout')) },45000)
    job = {worker,url,timer}
    refreshFiles()
    hint(t('running'))
    $('empty').querySelector('p').textContent = t('running')
    worker.onerror = e => {
      e.preventDefault()
      if (current===epoch && job?.worker===worker) fail(t('guestError'))
    }
    worker.onmessage = e => {
      if (current!==epoch || job?.worker!==worker) return
      release()
      if (e.data.error) { fail(e.data.error); return }
      try {
        const data = normalize(JSON.parse(e.data.json))
        refreshFiles()
        display(data)
      } catch (error) { fail(error.message) }
    }
    worker.postMessage({raw,index,mode,language,scripts})
  } catch(e) {
    if (url && !job) URL.revokeObjectURL(url)
    fail(e.message)
  }
}
function pause() {
  stopAt=null
  cancelAnimationFrame(anim)
  anim=0
  icon('play',$('play').firstElementChild)
  title($('play'), t('play'))
}
function play(rate=null) {
  if (!result || result.end<=result.start) return
  if (anim) { pause(); return }
  if (time>=result.end) seek(result.start)
  lastTick=performance.now()
  icon('pause',$('play').firstElementChild)
  title($('play'),t('pause'))
  const tick = now => {
    const dt = Math.min(.25,(now-lastTick)/1000)
    if (dt<1/45) {anim=requestAnimationFrame(tick);return}
    lastTick=now
    const speed=rate ?? parseFloat($('speed').value)
    seek(Math.min(stopAt ?? result.end,time+dt*speed))
    if (time>=(stopAt ?? result.end)) pause()
    else anim=requestAnimationFrame(tick)
  }
  anim=requestAnimationFrame(tick)
}
function seek(value) {
  if (!result) return
  time=Math.max(result.start, Math.min(result.end,value))
  const f = sample(result.frames,time)
  const active = result.events[selected]
  const event = active?.time === time ? active : result.events.find(e=>e.time===time)
  view.update(f,event)
  reading.mark(time,selected)
  if (!$('measurement').hidden) {
    const {guide,unit}=result.scene
    const distance=axisDistance(guide,f).value
    const show=x=>Number(x.toFixed(3))+' '+unit
    $('distance').textContent=(f.axisPeak?t('atPeak'):t('distance'))+' '+(f.interpolated?'≈ ':'')+show(distance)+'  /  '+t('bound')+' '+show(guide.axisLimit)
    $('clearance').textContent=f.gap==null?'':t('gap')+' '+show(f.gap)
    $('clearance').classList.toggle('overlap',f.gap<0)
    $('peak').setAttribute('aria-pressed',String(Boolean(f.axisPeak)))
    if (f.turn) setTurn(f)
    else if (event) setTurn(null)
    if (turn) drawTurn(time)
  }
  $('clock').textContent=seconds(time)+' / '+seconds(result.end)
  $('time').value=String(time)
  $('time').style.setProperty('--pos', (result.start===result.end ? 0 : 100*(time-result.start)/(result.end-result.start))+'%')
  $('phaseGroup').hidden=!f.phase
  $('phase').textContent=roles.includes(f.phase)?t(f.phase):f.phase
  $('gapGroup').hidden=f.gap==null && !result.scene.gapLabel
  $('gapTitle').textContent=result.scene.gapLabel || t('gap')
  $('gap').textContent=f.gap==null?'—':format(f.gap)+' '+result.scene.unit
  $('tip').textContent=(f.interpolated?'≈ ':'')+f.tip.map(x=>Number(x.toFixed(3))).join('  ·  ')+' '+result.scene.unit
  for (const chapter of $('chapters').children) chapter.setAttribute('aria-pressed', String(Number(chapter.dataset.time)===time))
  $('prev').disabled=time<=result.start
  $('next').disabled=time>=result.end
}
function step(n) {
  if (!result) return
  pause()
  const i=locate(result.frames,time)
  const target=n<0 && time>result.frames[i].time ? i : i+n
  seek(result.frames[Math.max(0,Math.min(target,result.frames.length-1))].time)
}
function resetOutput() {
  pause()
  result=null
  reading.reset()
  chat.clear()
  source='empty'
  selected=-1
  view.load(null)
  $('time').value='0'
  $('time').style.setProperty('--pos','0%')
  $('clock').textContent='—'
  $('report').hidden=true
  $('measurement').hidden=true
  setTurn(null)
  $('peak').onclick=$('paired').onclick=null
  $('chapters').hidden=true
  $('chapters').replaceChildren()
  for (const id of ['source','name','phase','tip','gap','outcome','count','eventList','eventDetail','notes','markers']) $(id).replaceChildren()
  $('empty').hidden=false
  $('empty').querySelector('p').textContent=t('empty')
  for (const el of document.querySelectorAll('.playback button, .playback input, .viewbar button, .tools button')) el.disabled=true
}
function eventDetail(i, jump=true) {
  if (!result || !result.events[i]) return
  selected=i
  const e=result.events[i]
  if (jump) {
    pause()
    seek(e.time)
    if (e.view) view.setMode(e.view)
  }
  const detail=$('eventDetail')
  detail.replaceChildren()
  const list = $('eventList')
  for (const [j,b] of Array.from(list.children).entries()) b.setAttribute('aria-pressed',String(j===i))
  const button=list.children[i]
  if (button) {
    if (button.offsetTop < list.scrollTop || button.offsetTop+button.offsetHeight>list.scrollTop+list.clientHeight)
      list.scrollTop=button.offsetTop
  }
  const summary = html('h3',e.title)
  summary.prepend(html('time',seconds(e.time)))
  if (e.code && e.code!==e.title) summary.append(html('small',e.code))
  detail.append(summary)
  if (e.detail) detail.append(html('p',e.detail))
  const values=html('div',null,'values')
  if (e.requested || e.actual) {
    for (const [key,value] of [[e.axisCheck?'bound':'request',e.requested],[e.axisCheck?'measured':'actual',e.actual]]) {
      const v=html('div')
      v.append(html('small',t(key)),html('b',value || '—'))
      values.append(v)
    }
    detail.append(values)
  }
  const actions=html('div',null,'actions')
  const inspect=html('button',t(e.axisCheck?'atEvent':'jump'))
  inspect.prepend(icon('focus'))
  inspect.onclick=()=>{pause();seek(e.time);view.setMode(e.axisCheck?'section':'focus')}
  actions.append(inspect)
  if (e.time>result.start) {
    const lead=html('button',t('replayFrom'))
    lead.prepend(icon('play'))
    lead.onclick=()=>{
      pause()
      if (e.axisCheck) {seek(e.time);view.setMode('section')}
      seek(e.time-1.5)
      stopAt=e.time
      play()
    }
    actions.append(lead)
  }
  detail.append(actions)
  chat.update()
}
function showPeak(frame) {
  pause()
  const match=result.events.findIndex(e=>e.axisCheck && e.time>=frame.turn?.[0] && e.time<=frame.turn?.[1])
  if (match>=0 && match!==selected) eventDetail(match,false)
  seek(frame.time)
  view.setMode('section')
}
let turn=null
function setTurn(frame) {
  const button=$('turn')
  button.hidden=!frame?.turn
  button.onclick=null
  turn=null
  if (!frame?.turn) return
  const [start,end]=frame.turn, {guide}=result.scene
  const samples=result.frames.filter(f=>f.time>=start && f.time<=end)
    .map(f=>({time:f.time,value:axisDistance(guide,f).value}))
  // Use only actual display samples. The profile does not create events.
  const top=samples.reduce((peak,p)=>Math.max(peak,p.value),guide.axisLimit)
  turn={start,end,samples,top,limit:guide.axisLimit}
  button.querySelector('span').textContent=frame.phase.split(' · ')[0]+' '+t('playTurn')
  title(button,t('playTurn')+' · '+frame.phase+' · '+seconds(start)+' – '+seconds(end))
  button.onclick=()=>{
    pause()
    seek(frame.time)
    view.setMode('section')
    seek(start)
    stopAt=end
    play(.5)
  }
}
function drawTurn(at) {
  const c=$('turn').querySelector('canvas'), g=c.getContext('2d')
  const {start,end,samples,top,limit}=turn
  const x=t=>6+(c.width-12)*(t-start)/(end-start), y=v=>c.height-6-(c.height-12)*v/top
  g.clearRect(0,0,c.width,c.height)
  g.fillStyle='#b15d10'
  g.fillRect(0,y(limit)-1.5,c.width,3)
  g.beginPath()
  for (const p of samples) g.lineTo(x(p.time),y(p.value))
  g.strokeStyle='#00796f'
  g.lineWidth=3
  g.stroke()
  if (at>=start && at<=end) {
    g.fillStyle='#16334b'
    g.fillRect(x(at)-1.5,0,3,c.height)
  }
}
function measurement(notes) {
  const bar=$('measurement'), peak=result.frames.find(f=>f.axisPeak)
  const record=source==='demo'?null:activeRecord()
  const profile=library?.profiles?.[record?.key]
  if (record?.kind==='history') notes.append(html('p',t('archiveNote')))
  if (profile?.correction) notes.append(html('p',t('calibration')+' '+profile.correction+' µm'))
  bar.hidden=!result.scene.guide?.axisLimit || (!peak && !result.events.some(e=>e.axisCheck))
  if (bar.hidden) return
  notes.append(html('p',t('axisNote')))
  $('peak').hidden=!peak
  if (peak) {
    $('peak').textContent=peak.phase.split(' · ')[0]+' '+t('peak')
    title($('peak'),$('peak').textContent+' · '+seconds(peak.time))
    $('peak').onclick=()=>showPeak(peak)
  }
  const paired=source==='recorded' && profile?.compare && library.records.find(r=>r.key===profile.compare)
  $('paired').hidden=!paired
  if (paired) {
    notes.append(html('p',t('differentTarget')))
    $('paired').textContent=t('pairedRun')+' · '+paired.key
    $('paired').onclick=()=>playRecord(paired)
  }
}
function report() {
  const {events,start,end}=result
  // Catalog evidence belongs to its original recording with the matching
  // adapters. A recomputation or a user-supplied script gets its own result.
  const original=source==='recorded' && originalSelection()
  const record=original?activeRecord():null
  const profile=library?.profiles?.[record?.key]
  const peer=profile && (profile.compare||profile.calibrationPeer)
  reading.render(result,language,record,profile,peer && library.records.find(r=>r.key===peer),source==='recorded')
  $('report').hidden=false
  $('chapters').replaceChildren()
  $('chapters').hidden=result.chapters.length<2
  for (const c of result.chapters) {
    const b=html('button',c.name)
    b.dataset.time=c.time
    title(b,c.name+' · '+seconds(c.time))
    b.onclick=()=>{pause();seek(c.time)}
    $('chapters').append(b)
  }
  $('count').textContent=String(events.length)
  $('outcome').textContent=[start===end?t('stopped'):'',result.status].filter(Boolean).join(' · ')
  $('eventList').replaceChildren()
  $('markers').replaceChildren()
  $('eventDetail').replaceChildren()
  $('eventBody').hidden=!events.length
  $('eventList').hidden=events.length===1
  $('eventBody').classList.toggle('single',events.length===1)
  const notes=$('notes')
  notes.replaceChildren()
  measurement(notes)
  if (!events.length) notes.append(html('p',t('noEvent')))
  for (const [key,value] of [['',result.note],['comparison',result.comparison],['evidence',result.evidence]]) {
    if (!value) continue
    const line=html('p',value)
    if (key) line.prepend(html('b',t(key)))
    notes.append(line)
  }
  for (const [i,e] of events.entries()) {
    const b=html('button',null,e.level)
    b.append(html('time',seconds(e.time)),html('span',e.title))
    b.onclick=()=>eventDetail(i)
    $('eventList').append(b)
    if (end>start && i<100) {
      const marker=html('button',null,e.level)
      marker.style.left=(100*(e.time-start)/(end-start))+'%'
      marker.onclick=()=>eventDetail(i)
      title(marker,seconds(e.time)+' '+e.title)
      $('markers').append(marker)
    }
  }
}
function translateEvents(data) {
  for (const e of data.events) {
    const alt=e.translation
    if (alt?.language!==language) continue
    e.translation={language:language==='zh'?'en':'zh',title:e.title,detail:e.detail}
    e.title=alt.title
    e.detail=alt.detail
  }
}
function display(data, initial) {
  pause()
  translateEvents(data)
  result=data
  $('empty').hidden=true
  $('source').textContent=t(source==='demo'?'demoBadge':source==='recorded'?'replayBadge':'caseBadge')
  $('name').textContent=source==='demo'?t('demoTitle'):rows[$('caseSelect').selectedIndex]?.name
  for (const el of document.querySelectorAll('.playback button, .playback input, .viewbar button, .tools button')) el.disabled=false
  $('time').min=String(result.start)
  $('time').max=String(result.end)
  $('time').disabled=$('play').disabled=result.end===result.start
  view.load(result)
  report()
  selected=initial ?? Math.max(0,data.events.findIndex(e=>e.level==='alert'))
  if (data.events.length) eventDetail(selected)
  else {
    const peak=result.frames.find(f=>f.axisPeak)
    if (source==='recorded' && peak && library?.profiles?.[activeRecord()?.key]?.compare) showPeak(peak)
    else seek(result.start)
  }
  chat.update()
  if (source!=='demo' && window.matchMedia('(max-width: 820px)').matches) $('output').scrollIntoView({block:'start'})
}
function showDemo() {
  source='demo'
  const data=normalize(example)
  data.note=t('demoText')
  for (const [i,k] of ['demoFirst','demoSecond'].entries()) {
    data.events[i].title=t(k)
    data.events[i].detail=t(k+'Detail')
  }
  display(data,1)
  $('clear').disabled=demo()
}
function guide(heading) {
  const box=$('guideText')
  box.replaceChildren()
  for (const key of ['infoTitle','info','info2','info3','axesHelp','guideHelp','safetyTitle','privacy','offline','inputTitle','filesHelp']) {
    const el=html(key.endsWith('Title')?'h3':'p',t(key))
    el.id='help-'+key
    box.append(el)
  }
  const downloads=$('downloads')
  downloads.replaceChildren()
  for (const [name,value] of Object.entries(templates)) {
    const button=html('button',name)
    button.prepend(icon('download'))
    button.onclick=()=>{
      const url=URL.createObjectURL(new Blob([value+'\n'],{type:'text/plain;charset=utf-8'}))
      const a=html('a')
      a.href=url
      a.download=name
      a.click()
      setTimeout(()=>URL.revokeObjectURL(url),2000)
    }
    downloads.append(button)
  }
  $('try').disabled=!demo() || loading || Boolean(job)
  $('guide').showModal()
  $('guide').scrollTop=heading==='infoTitle'?0:$('help-'+heading).offsetTop-10
}
function translate() {
  document.documentElement.lang=language
  t=translator(language,library?.captions)
  nav.translate()
  for (const el of document.querySelectorAll('[data-t]')) el.textContent=t(el.dataset.t)
  for (const el of document.querySelectorAll('[data-title]')) title(el,t(el.dataset.title))
  $('lang').querySelector('span').textContent=language==='zh'?'EN':'中文'
  refreshFiles()
  if (source==='demo') showDemo()
  else if (result) {
    pause()
    translateEvents(result)
    $('source').textContent=t(source==='recorded'?'replayBadge':'caseBadge')
    report()
    eventDetail(selected,false)
    view.onMode(view.mode)
    seek(time)
  } else resetOutput()
}
for (const el of document.querySelectorAll('[data-i]')) icon(el.dataset.i,el)
// A trusted distribution can include a data catalog next to the viewer.
// Imported JSON is never a catalog or a script source. Replacing a selection
// also replaces all script slots so it cannot reuse modules from another case.
const inLibrary=()=>library?.documents.includes(files.data)
const activeRecord=()=>library?.records.find(r=>library.documents[r.document]===files.data &&
  r.index===$('caseSelect').selectedIndex)
const originalSelection=()=>inLibrary() && (files.data.readOnly ||
  roles.slice(1).every(role=>files[role]?.raw===library.scripts[role]))
const terms=r=>[r.key,r.title,r.file,r.executionId,...r.aliases,...r.events,...r.witnesses].join(' ').toLowerCase()
function playRecord(record) {
  if (loading || job) return
  $('filter').value=''
  const doc=library.documents[record.document]
  const list=readCases(doc.raw)
  if (!list[record.index]) throw Error('Invalid library index')
  for (const r of library.records) if (r.document===record.document) {
    list[r.index].name=r.key
    list[r.index].search=terms(r)
  }
  discard()
  files.data=doc
  for (const role of roles.slice(1)) if (!doc.readOnly && library.scripts[role])
    files[role]={name:role+'.js',raw:library.scripts[role]}
  rows=list
  $('mode').value='recorded'
  refreshFiles(record.index)
  run()
}
// Group the index for reading only. A control, a refused request and an
// archived observation answer different questions even on the same path.
function category(r) {
  const profile=library.profiles?.[r.key]
  if (r.kind==='history') return 'pastRuns'
  if (profile?.compare) return 'matched'
  if (!r.events.length) return 'controls'
  if (r.events.length===1 && r.events[0]==='evDenied') return 'refusals'
  if (profile?.correction) return 'offsets'
  return r.kind==='ordered'?'orderedRuns':'libraryCases'
}
function entry(r) {
  const group=category(r), profile=library.profiles?.[r.key]
  const labels={traction:'offsetAlert',touch:'eyeAlert',executionError:'pausedRun'}
  let title=r.title
  if (group==='refusals' && profile?.refused==='preflight') title=t('preGuard')+' · '+title.split(' · ').at(-1)
  if (group==='refusals' && profile?.refused==='secondStage') {
    const amount=title.match(/[0-9.]+ µm/)?.[0]
    title=t('feedGuard')+(amount?' · '+t('shortfall')+' '+amount:'')
  }
  if (r.kind==='ordered') title=r.events.map(e=>labels[e]?t(labels[e]):e).join(' · ') || t('noEvent')
  const detail=[r.kind==='history'?t('archived'):null,
    profile?.correction?t('calibration')+' '+profile.correction+' µm':null,
    title,...r.aliases,r.executionId.slice(0,12)].filter(Boolean).join(' · ')
  return {key:r.key,detail,search:[terms(r),t(group),detail].join(' ').toLowerCase(),choose:()=>playRecord(r)}
}
function fillCatalog() {
  const body=$('recordings'), query=$('findCase').value.trim().toLowerCase()
  body.replaceChildren()
  function group(label, items, describe) {
    let container=null
    items.forEach((item,i)=>{
      const {key,detail,search,choose}=describe(item,i)
      if (!search.includes(query)) return
      if (!container) {
        if (!query && ['offsets','pastRuns'].includes(label)) {
          container=html('details')
          container.append(html('summary',t(label)+' · '+items.length))
          body.append(container)
        } else {
          body.append(html('h3',t(label)))
          container=body
        }
      }
      const button=html('button')
      if (label==='matched') button.className='pair'
      button.append(html('b',key),html('small',detail))
      button.onclick=()=>{
        $('catalog').close()
        try { choose() } catch (e) { fail(e.message) }
      }
      container.append(button)
    })
  }
  if (files.data && !inLibrary()) group('selectedFile',rows,(row,i)=>({
    key:row.name,detail:files.data.name,search:row.search,choose:()=>{
      $('filter').value=''
      resetOutput()
      refreshFiles(i)
      if (!$('run').disabled) run()
    }
  }))
  if (library) {
    for (const name of ['matched','orderedRuns','refusals','offsets','controls','libraryCases','pastRuns']) {
      const items=library.records.filter(r=>category(r)===name)
      if (name==='matched') items.sort((a,b)=>b.events.length-a.events.length)
      group(name,items,entry)
    }
  }
  group('sampleCase',[example],()=>({key:t('demoTitle'),detail:t('demoBadge'),
    search:t('demoTitle').toLowerCase(),choose:discard}))
  if (!body.childElementCount) body.append(html('p',t('noMatch')))
  body.scrollTop=0
}
function browse(query='') {
  pause()
  $('findCase').placeholder=t('search')
  $('findCase').value=query
  fillCatalog()
  $('catalog').showModal()
  $('findCase').focus()
}
$('cases').onclick=()=>browse()
$('findCase').oninput=fillCatalog
$('closeCatalog').onclick=()=>$('catalog').close()
$('inspect').hidden=library?.inspection!==true
$('inspect').onclick=()=>{
  pause()
  const frame=document.createElement('iframe')
  frame.title=t('modelTools')
  frame.src='inspection.html#'+(activeRecord()?.executionId || '')
  $('inspector').append(frame)
  $('inspector').showModal()
}
$('closeTools').onclick=()=>$('inspector').close()
$('inspector').onclose=()=>$('inspector').querySelector('iframe')?.remove()
function bookmark() {
  const key=location.hash.slice(1).toLowerCase()
  if (!key || job || loading) return
  if (key==='catalog') return browse()
  const matches=library?.records.filter(r=>r.key.toLowerCase()===key ||
    r.aliases.some(a=>a.toLowerCase()===key) || (key.length>=12 && r.executionId.startsWith(key))) || []
  if (matches.length===1) {
    $('catalog').close()
    playRecord(matches[0])
  } else browse(key)
}
window.addEventListener('hashchange',bookmark)
$('lang').onclick=()=>{language=language==='zh'?'en':'zh';translate()}
$('choose').onclick=()=>openPicker(null)
$('filter').oninput=()=>{
  const before=$('caseSelect').selectedIndex
  filterCases()
  if ($('caseSelect').selectedIndex===before) return
  resetOutput()
  refreshFiles()
  previewRecording()
}
$('try').onclick=()=>{
  if (!demo()) return
  $('guide').close()
  $('mode').value='full'
  readFiles(Object.entries(templates).map(([name,content])=>new File([content],name)),null)
}
$('picker').onchange=e=>{
  const list=Array.from(e.target.files)
  e.target.value=''
  readFiles(list,slot)
}
$('clear').onclick=discard
$('example').onclick=()=>{showDemo();refreshFiles()}
$('run').onclick=run
$('mode').onchange=$('caseSelect').onchange=event=>{
  if (!demo()) resetOutput()
  refreshFiles()
  if (event.target===$('caseSelect') && $('mode').value==='recorded' &&
      originalSelection() && activeRecord()) run()
  else if (event.target===$('caseSelect')) previewRecording()
}
$('play').onclick=()=>play()
$('prev').onclick=()=>step(-1)
$('next').onclick=()=>step(1)
$('time').oninput=e=>{pause();seek(Number(e.target.value))}
for (const mode of ['home','focus','section']) $(mode).onclick=()=>view.setMode(mode)
$('guideView').onclick=()=>view.setMode('guide')
$('plus').onclick=()=>{ view.remember();view.magnify(1.4) }
$('minus').onclick=()=>{ view.remember();view.magnify(1/1.4) }
$('trail').onclick=()=>{
  view.trail=!view.trail
  $('trail').setAttribute('aria-pressed',String(view.trail))
  view.draw()
}
$('expand').onclick=()=>document.body.classList.toggle('expanded')
$('help').onclick=()=>guide('infoTitle')
$('templates').onclick=()=>guide('inputTitle')
$('privacy').onclick=()=>guide('safetyTitle')
$('close').onclick=()=>$('guide').close()
document.addEventListener('keydown',e=>{
  if ($('guide').open || nav.key(e)) return
  if (e.key==='Escape') document.body.classList.remove('expanded')
  if (e.target!==document.body || !result) return
  if (e.code==='Space') {e.preventDefault();play()}
  if (e.key==='ArrowLeft') step(-1)
  if (e.key==='ArrowRight') step(1)
})
document.addEventListener('visibilitychange',()=>{ if(document.hidden) {pause();view.stopSpin();view.draw()} })
window.addEventListener('pagehide',()=>{discard()})
document.addEventListener('dragover',e=>{e.preventDefault();$('choose').classList.add('hover')})
document.addEventListener('dragleave',()=>$('choose').classList.remove('hover'))
document.addEventListener('drop',e=>{
  e.preventDefault()
  $('choose').classList.remove('hover')
  readFiles(Array.from(e.dataTransfer.files),null)
})
// The assistant sees the last rendered result only. It never reads a case
// document, selected source file or worker state.
const chat=mount({
  before:$('help'),pause,
  examples(){
    if(!result || source==='demo' || rows.length<2) return []
    return rows.map((row,index)=>({
      label:(language==='zh'?'运行 ':'Run ')+(index+1)+' · '+row.name,
      close:true,
      run:()=>{
        if(job || loading || rows[index]!==row) return
        $('filter').value=''
        refreshFiles(index)
        if(!$('run').disabled) run()
      }
    }))
  },
  read() {
    if(!result) return null
    const current=result, e=result.events[selected]
    const zh=language==='zh', demo=source==='demo'
    const empty=demo?(zh?'内置示意，标记不代表实际故障。':'Illustration only. Markers do not establish a failure.'):
      (zh?'这次运行没有报告事件。':'This run reported no events.')
    const jump=(i,lead=false)=>{
      if(current!==result) return
      eventDetail(i)
      if(lead) {
        const at=current.events[i].time
        seek(Math.max(current.start,at-1.5));stopAt=at;play()
      }
      if(matchMedia('(max-width:820px)').matches) $('output').scrollIntoView({block:'start'})
    }
    const info={
      facts:factsFor(current,selected,demo),
      key:e || current, name:[$('source').textContent,$('name').textContent].filter(Boolean).join(' · '),empty,
      illustration:demo?(zh?'当前是示意动画。可以查看标记。要分析真实失败，请先选择案例文件和所需脚本，再运行。':
        'Illustration only. Explore a marker or choose a case and any required scripts, then run it to inspect real events.'):null,
      finish:[$('outcome').textContent,seconds(result.end),result.note].filter(Boolean).join('\n'),
      evidence:[result.evidence,result.comparison,result.note].filter(Boolean).join('\n') ||
        (zh?'没有随附独立核对信息。':'No independent checks supplied.'),
      more:result.events.slice(0,8).map((entry,i)=>({
        label:seconds(entry.time)+' · '+entry.title,close:true,run:()=>jump(i)
      }))
    }
    if(!info.more.length) info.more=null
    if(e) {
      const values=[e.requested && t(e.axisCheck?'bound':'request')+'  '+e.requested,e.actual && t(e.axisCheck?'measured':'actual')+'  '+e.actual].filter(Boolean)
      // Only quote a measured gap at an exact frame. Never interpolate a reading for chat.
      const exact=result.frames.find(f=>f.time===e.time)
      if(Number.isFinite(exact?.gap)) values.unshift((result.scene.gapLabel || t('gap'))+'  '+format(exact.gap)+' '+result.scene.unit)
      info.event={
        title:seconds(e.time)+' · '+e.title,
        reason:[demo?empty:'',e.detail].filter(Boolean).join('\n'),
        numbers:values.length?values.join('\n'):e.detail,
        jump:()=>jump(selected),replay:e.time>result.start?()=>jump(selected,true):null
      }
    }
    return info
  }
})

document.querySelector('.offline').hidden=location.protocol==='file:'
translate()
bookmark()
