const $=id=>document.getElementById(id)
const set=(el,v)=>{ if (el.textContent!==v) el.textContent=v }
const pressed=(id,b)=>$(id).setAttribute('aria-pressed',String(b))
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const rounded=n=>Number(n.toFixed(1))

// Draw the cube in the same rotation as the scene. Only visible faces
// participate in picking. A second click on an aligned face reverses it.
function directionCube(view) {
  const el=$('cube'), ctx=el.getContext('2d')
  el.width=el.height=196
  ctx.scale(2,2)
  const faces=[]
  let drag=null
  const draw=()=>{
    ctx.clearRect(0,0,98,98)
    faces.length=0
    if (!view.frame || view.mode==='section') return
    const axes=[view.axes.x,view.axes.y,view.axes.z]
    const labels=document.documentElement.lang==='zh' ? [['左','右'],['下','上'],['后','前']] : [['L','R'],['Btm','Top'],['B','F']]
    for(let i=0;i<3;i++) for(const sign of [1,-1]){
      const normal=axes[i].clone().multiplyScalar(sign)
      const n=view.projectVector(normal)
      if(n.z<.0001) continue
      const path=new Path2D()
      for(const [a,b] of [[-1,-1],[-1,1],[1,1],[1,-1]]) {
        const p=view.projectVector(normal.clone().addScaledVector(axes[(i+1)%3],a).addScaledVector(axes[(i+2)%3],b))
        path.lineTo(49+p.x*25,49-p.y*25)
      }
      path.closePath()
      ctx.fillStyle='rgba(32,77,94,'+(.62+.36*n.z)+')'
      ctx.strokeStyle='#afdee8c7'
      ctx.fill(path)
      ctx.stroke(path)
      if (n.z>.32) {
        ctx.textAlign='center'
        ctx.textBaseline='middle'
        ctx.fillStyle=['#ffb8a8','#adffe4','#badaff'][i]
        ctx.font='600 '+(n.z>.7?14:11)+'px system-ui'
        ctx.fillText(labels[i][Number(sign>0)],49+n.x*25,49-n.y*25)
      }
      faces.push({path,normal})
    }
  }
  el.onpointerdown=e=>{
    if (!view.frame || drag) return
    el.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,id:e.pointerId,moved:false}
    view.remember()
  }
  el.onpointermove=e=>{
    if (!drag || e.pointerId!==drag.id) return
    const dx=e.clientX-drag.x, dy=e.clientY-drag.y
    if (!drag.moved && Math.hypot(dx,dy)<3) return
    drag={x:e.clientX,y:e.clientY,id:e.pointerId,moved:true}
    const scale=Math.min(view.w,view.h)/el.clientWidth*(e.altKey ? .14 : .6)
    view.rotate(dx*scale,dy*scale)
    view.draw()
  }
  el.onpointerup=e=>{
    if (!drag || drag.id!==e.pointerId) return
    if (!drag.moved) {
      const scale=el.width/el.clientWidth
      const hit=faces.find(f=>ctx.isPointInPath(f.path,e.offsetX*scale,e.offsetY*scale))
      if (hit) view.align(hit.normal,true)
    }
    drag=null
  }
  el.onlostpointercapture=el.onpointercancel=()=>{drag=null}
  el.onkeydown=e=>{if(e.key==='Enter' || e.code==='Space'){e.preventDefault();$('pose').click()}}
  return draw
}

export function navigation(view,t) {
  const panel=$('cameraPanel')
  const cube=directionCube(view)
  function toggle(open) {
    panel.hidden=!open
    $('pose').setAttribute('aria-expanded',String(open))
    if (open) {
      view.draw()
      if (getComputedStyle(panel).position==='relative') panel.scrollIntoView({block:'nearest'})
    }
  }
  $('pose').onclick=()=>toggle(panel.hidden)
  $('hideCamera').onclick=()=>toggle(false)
  document.addEventListener('pointerdown',e=>{
    if (!panel.hidden && !e.target.closest('#cameraPanel,#lens,#viewport')) toggle(false)
  })
  function button(parent,key,action,label=key) {
    const b=document.createElement('button')
    b.id='cam-'+key
    b.dataset.t=label
    b.onclick=action
    $(parent).append(b)
    return b
  }
  const centres={eye:'eye',guide:'guideView',pivot:'pivot',tip:'tipView',sites:'sites',focus:'finding'}
  for (const [mode,key] of Object.entries(centres)) {
    button('centres',mode,()=>{
      if(mode==='sites') view.site=null
      view.setMode(mode)
    },key)
  }
  for (const key of ['front','back','left','right','up','down','side','shaft','tube'])
    button('directions',key,()=>view.preset(key),key==='back'?'backView':key)
  const fields=['azimuth','elevation','roll'].map((key,i)=>{
    const row=document.createElement('div')
    const label=document.createElement('label')
    label.htmlFor=key
    label.dataset.t=key
    const number=document.createElement('input'), range=document.createElement('input')
    number.type='number'
    number.id=key
    range.type='range'
    range.id=key+'Range'
    const max=i===1?90:180
    for(const input of [number,range]){
      input.min=-max
      input.max=max
      input.step=.1
      input.dataset.title=key
    }
    function apply(input) {
      if (input.value==='') return
      const angles=view.angles()
      angles[i]=clamp(input.valueAsNumber,-max,max)
      view.setAngles(angles)
    }
    range.onpointerdown=()=>view.remember()
    range.oninput=()=>apply(range)
    number.onfocus=()=>view.remember()
    number.onchange=()=>{apply(number);number.value=rounded(view.angles()[i])}
    number.onkeydown=e=>{
      if (e.key==='Enter') number.blur()
      if (e.key==='Escape') {e.stopPropagation();number.value=rounded(view.angles()[i]);number.blur()}
    }
    row.append(label,range,number,'°')
    $('angles').append(row)
    return {number,range}
  })
  for(const key of ['flip','level']) button('projection',key,()=>view.preset(key))
  for(const key of ['parallel','perspective']) button('projection',key,()=>{
    view.remember()
    view.perspective=key==='perspective'
    view.draw()
  })
  for(const key of ['grid','fade','cut']) {
    const label=document.createElement('label'), b=document.createElement('input')
    const name=document.createElement('span')
    name.dataset.t=key
    b.id=key
    b.type='checkbox'
    b.onchange=()=>{view[key]=b.checked;view.draw()}
    label.append(b,name)
    $('layers').append(label)
  }
  function bookmarks() {
    $('recall').replaceChildren()
    $('save').disabled=view.saved.length>=3
    view.saved.forEach((data,i)=>{
      const pair=document.createElement('span')
      for(const restore of [true,false]) {
        const b=document.createElement('button')
        b.textContent=restore?String(i+1):'×'
        b.title=t(restore?'restore':'removeView')+' '+(i+1)
        b.setAttribute('aria-label',b.title)
        b.onclick=()=>{
          if (restore) {view.remember();view.restore(data)}
          else {view.saved.splice(i,1);bookmarks()}
        }
        pair.append(b)
      }
      $('recall').append(pair)
    })
  }
  $('save').onclick=()=>{if(view.saved.length<3) view.saved.push(view.snapshot());bookmarks()}
  $('centerView').onclick=()=>{view.remember();view.pan={x:0,y:0};view.draw()}
  $('spin').onclick=()=>view.spin()
  $('undo').onclick=()=>view.restore(view.history.pop())
  let prior=.72
  function alpha(value,manual) {
    // Preserve the base opacity, without baking in the temporary close-up fade.
    if (view.alpha>0) prior=view.alpha
    view.alpha=value
    if (manual && !['eye','home'].includes(view.mode)) view.fade=false
    view.draw()
  }
  $('opacity').oninput=e=>alpha(1-e.target.valueAsNumber/100,true)
  $('toggleEye').onclick=()=>alpha(view.alpha>0 ? 0 : prior,false)
  view.onDraw=()=>{
    const data=view.data
    const section=view.mode==='section'
    $('lens').hidden=!data
    $('cube').hidden=!data || section
    $('shell').hidden=section
    if (!data) {toggle(false);cube();return}
    const {scene}=data
    $('guideView').hidden=!scene.guide
    $('guideView').disabled=!view.frame.guideAxis
    $('cam-guide').disabled=!scene.guide || !view.frame.guideAxis
    $('cam-pivot').disabled=!scene.guide
    $('cam-focus').disabled=!view.highlight
    $('cam-sites').disabled=!scene.sites.length
    $('cam-tube').disabled=!scene.guide || !view.frame.guideAxis
    $('cut').disabled=!scene.guide || section
    $('undo').disabled=!view.history.length
    $('cam-perspective').disabled=!view.globe || section
    $('cam-parallel').disabled=section
    for(const key of ['grid','fade']) $(key).disabled=section
    for(const key of ['grid','fade','cut']) $(key).checked=view[key]
    for(const key of Object.keys(centres)) pressed('cam-'+key,view.mode===key)
    pressed('spin',Boolean(view.orbit))
    pressed('toggleEye',view.opacity>0)
    pressed('cam-parallel',!view.distance)
    pressed('cam-perspective',!!view.distance)
    const percent=Math.round(100*(1-view.opacity))
    $('opacity').value=String(percent)
    set($('alphaText'),percent+'%')
    $('mesh').dataset.active=String(!$('mesh').hidden)
    const values=view.angles()
    set($('degree'),section?'':values.slice(0,2).map(x=>Math.round(x)+'°').join(' / '))
    for (const [i,{number,range}] of fields.entries()){
      number.disabled=range.disabled=section
      if (document.activeElement!==number) number.value=rounded(values[i])
      range.value=rounded(values[i])
    }
    if (!section) cube()
  }
  function key(e) {
    if (e.key==='Escape' && !panel.hidden) {toggle(false);return true}
    if (!view.data || e.target.matches('input,textarea,select') || e.altKey || e.ctrlKey || e.metaKey) return false
    const action={v:'pose',z:'undo',home:'home',f:view.highlight?'cam-focus':'cam-eye','+':'plus','=':'plus','-':'minus'}[e.key.toLowerCase()]
    if(typeof action==='string') {e.preventDefault();$(action).click();return true}
    if (e.shiftKey && e.key.startsWith('Arrow') && view.mode!=='section') {
      e.preventDefault()
      view.remember()
      const step=Math.min(view.w,view.h)/180
      view.rotate(({ArrowLeft:-1,ArrowRight:1}[e.key]||0)*step,({ArrowDown:1,ArrowUp:-1}[e.key]||0)*step)
      view.draw()
      return true
    }
    return false
  }
  return {translate:bookmarks,key}
}
