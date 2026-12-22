// Explanations are display-only. Only the bundled catalog can supply a
// comparison destination or a reference to a reviewed proof.
export function historyReading(result,t) {
  const e=result.events.find(e=>e.level==='alert')??result.events[0]
  const topic={touch:'historicalOverlap',evContact:'historicalAlignment',evPremature:'historicalEntry',
    evDenied:result.end===result.start?'preGuard':'historicalStop'}[e?.code]
  return {title:t('archived')+' · '+(e?.title||t('noEvent')),
    summary:topic?t(topic):e?t('archiveNote'):t('historicalNone'),why:e?.detail}
}

// Older frame files have no authored explanation. Quote their observation
// without interpreting event codes that can mean different things in other files.
export function fileReading(result,t,seconds) {
  const event=result.events.find(e=>e.level==='alert')??result.events[0]
  const values=[]
  if (event?.requested) values.push(t('request')+' '+event.requested)
  if (event?.actual) values.push(t('actual')+' '+event.actual)
  const title=event?seconds(event.time)+' · '+event.title:t('noEvent')
  const summary=event?.detail || values.join(' · ') || result.status || result.note || t('fileOnly')
  const why=[values.join(' · '),result.status,result.note].filter(v=>v && v!==summary).join(' · ')
  return {title,summary,why}
}

// Keep the selected event separate from the playhead. Two findings may have
// the same time, and a peak or auxiliary sample is never an extra finding.
export function stopsFor(result,t) {
  const stops=result.events.map((e,index)=>({time:e.time,label:e.title,index}))
  const peak=result.frames.find(f=>f.axisPeak)
  const sample=result.reading?.sample
  if (sample!=null) stops.push({time:sample,label:t('inspectSample'),sample:true})
  if (peak) stops.push({time:peak.time,label:t('peak'),peak})
  if (!stops.some(s=>s.time===result.end)) stops.push({time:result.end,label:t('endTime')})
  return stops.sort((a,b)=>a.time-b.time)
}

export function caseGuide({$,html,seconds,t,inspect,compare}) {
  const panel=$('caseReading'),body=$('readingBody'),more=$('readMore')
  const buttons=new Map()
  const here=html('span')
  here.id='readingHere'
  let marked=[]
  function expand(value) {
    body.hidden=!value
    more.setAttribute('aria-expanded',String(value))
    more.textContent=t(value?'readLess':'readMore')
  }
  more.onclick=()=>expand(body.hidden)
  function reset() {
    buttons.clear()
    marked=[]
    panel.hidden=true
    $('readingTitle').replaceChildren()
    $('readingSummary').replaceChildren()
    body.replaceChildren()
    expand(false)
  }
  function mark(time,selected) {
    if (panel.hidden) return
    if (!marked.length && !buttons.has(time)) return
    for (const button of marked) button.setAttribute('aria-pressed','false')
    marked=(buttons.get(time)??[]).filter(b=>b.dataset.event==null || Number(b.dataset.event)===selected)
    for (const button of marked) button.setAttribute('aria-pressed','true')
    const active=marked.find(button=>button.dataset.caption)
    here.textContent=active?t('readingHere')+'　'+seconds(time)+' · '+active.lastElementChild.textContent:''
  }
  function render(result,language,record,profile,peer,recorded) {
    const history=record?.kind==='history'
    const supplied=history?historyReading(result,t):result.reading?.[language]
    const page=supplied || (recorded && fileReading(result,t,seconds))
    if (!page) return reset()
    panel.hidden=false
    $('readingTitle').textContent=page.title
    $('readingSummary').textContent=page.summary
    here.textContent=''
    $('readingSummary').append(here)
    body.replaceChildren()
    buttons.clear()
    marked=[]
    expand(!body.hidden)
    if (page.why) body.append(html('p',page.why))
    const list=html('div',null,'readingTimes')
    list.setAttribute('role','group')
    list.setAttribute('aria-label',t('jumpTimes'))
    for (const stop of stopsFor(result,t)) {
      const button=html('button')
      button.append(html('time',seconds(stop.time)),html('span',stop.label))
      button.dataset.time=stop.time
      if (!buttons.has(stop.time)) buttons.set(stop.time,[])
      buttons.get(stop.time).push(button)
      button.setAttribute('aria-pressed','false')
      if (stop.index!=null) {
        button.dataset.event=stop.index
        // A guide can summarize a different event than the first alert.
        // Show the actual cursor target even when it is the primary alert.
        if (result.events.length>1 || result.events[stop.index].level!=='alert') button.dataset.caption='true'
      } else if (stop.sample || stop.peak) button.dataset.caption='true'
      button.onclick=()=>inspect(stop)
      list.append(button)
    }
    body.append(list)
    if (profile?.clearAtZero) body.append(html('p',t('zeroCheck')))
    if (profile?.feedControl) {
      const mm=value=>(value/1000).toFixed(3)+' mm'
      const c=profile.feedControl
      body.append(html('p',t('axialControl')+' '+mm(c.start)+(language==='zh'?' ':', ')+
        t('controlReached')+' '+mm(c.reached)+(language==='zh'?'。':'.')))
    }
    if (peer) {
      const line=html('div',null,'readingPeer')
      const switchCase=html('button',t('pairedRun')+' · '+peer.key)
      switchCase.onclick=()=>compare(peer)
      const distance=profile.targetDistance
      const label=profile.compare?t('differentTarget')+(Number.isFinite(distance)?
        ' '+t('targetSeparation')+' '+(distance/1000).toFixed(3)+' mm':''):t('changeCalibration')
      line.append(html('span',label),switchCase)
      body.append(line)
    }
    const point=profile?.point
    const scope=!supplied?t('fileOnly'):history?t('archiveNote'):point?t('localPoint')+' '+point.name:
      record?.witnesses?.length?t('linkedSource'):t('localObservation')
    const note=html('p',scope,'readingScope')
    note.prepend(html('b',t('sourceScope')))
    body.append(note)
  }
  return {render,reset,mark}
}
