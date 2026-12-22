import {Vector3, Quaternion, Matrix4} from 'three'

import {Globe} from './globe.js'
import {drawEye,clipEye} from './surface.js'
import {reference,triad,surfacePoint,anglesToRotation,rotationToAngles} from './camera.js'
import {axisDistance} from './format.js'

// A single camera drives WebGL, the analytical profile and the fallback.
// Pose imports own the motion. Camera operations never update motion time.
const V = a => new Vector3(...a)
const normal = a => V(a).normalize()
const tau = 2 * Math.PI
const offset = (point, dir, distance) => point.clone().addScaledVector(dir, distance)
const unit = (v) => v.clone().normalize()
const clamp = (x, a, b) => Math.max(a,Math.min(x,b))
const fmt = value => Number(value.toPrecision(4)).toString()
function basis(axis) {
  const a = new Vector3(0,1,0)
  if (Math.abs(axis.y) > 0.9) a.set(1,0,0)
  const x = unit(a.cross(axis))
  return [x, unit(axis.clone().cross(x))]
}
function gradient(g, stops) {
  for (const [p,c] of stops) g.addColorStop(p,c)
  return g
}
function disc(ctx, p, radius, fill, line, width = 1) {
  ctx.beginPath()
  ctx.arc(p.x,p.y,radius,0,tau)
  if (fill) { ctx.fillStyle = fill; ctx.fill() }
  if (line) { ctx.strokeStyle = line; ctx.lineWidth = width; ctx.stroke() }
}
function line(ctx, pts, color, width = 1, fill = null) {
  if (pts.length < 2) return
  ctx.beginPath()
  ctx.moveTo(pts[0].x,pts[0].y)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x,pts[i].y)
  if (fill) { ctx.closePath(); ctx.fillStyle = fill; ctx.fill() }
  if (color) { ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke() }
}
function point(x,y) { return {x,y} }
export class View {
  constructor(canvas, hud, onMode, translate=key=>key) {
    this.translate=translate
    this.mesh = document.getElementById('mesh')
    try { this.globe = new Globe(this.mesh) } catch { this.globe=null }
    this.mesh.addEventListener('webglcontextlost',e=>{
      e.preventDefault()
      this.globe?.dispose()
      this.globe=null
      this.draw()
    })
    this.mesh.addEventListener('webglcontextrestored',()=>{
      try { this.globe=new Globe(this.mesh) } catch { this.globe=null }
      this.draw()
    })
    this.history=[]
    this.saved=[]
    this.resetLayers()
    this.canvas = canvas
    this.hud = hud
    this.ctx = canvas.getContext('2d')
    this.ui = hud.getContext('2d')
    this.onMode = onMode
    this.rotation = new Quaternion()
    this.pan = point(0,0)
    this.pointer = new Map()
    this.trail = true
    this.zoom = 1
    this.mode = 'home'
    this.bindControls()
    this.size = new ResizeObserver(() => this.resize())
    this.size.observe(canvas)
    this.resize()
  }
  resetLayers() {
    this.alpha=.72
    this.fade=true
    this.grid=this.cut=false
    this.perspective=Boolean(this.globe)
    this.saved=[]
  }
  get opacity() {
    return this.fade && !['home','eye'].includes(this.mode) ? this.alpha*.24 : this.alpha
  }
  resize() {
    const {width,height} = this.canvas.getBoundingClientRect()
    this.w = width
    this.h = height
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    for (const c of [this.canvas, this.hud]) {
      c.width = Math.round(width*ratio)
      c.height = Math.round(height*ratio)
      c.getContext('2d').setTransform(ratio,0,0,ratio,0,0)
    }
    this.draw()
  }
  load(data) {
    this.stopSpin()
    this.history=[]
    this.axes=null
    this.picks=[]
    this.site=null
    this.highlight=null
    this.probe=null
    this.meridian=0
    if (!data && this.globe) this.globe.clear()
    this.data = data
    this.frame = this.event = this.anchor = this.bounds = null
    this.pointer.clear()
    this.pan = point(0,0)
    this.zoom = 1
    if (data) {
      this.axes=reference(data.scene)
      this.center = V(data.scene.center)
      this.radius = data.scene.radius
      // Grow a stable orbit sphere to include distant initial readings and
      // markers. Do not fit the view to each new frame during playback.
      this.bounds = {center:this.center.clone(),radius:this.radius}
      const include = a => {
        const p=V(a), d=p.distanceTo(this.bounds.center)
        if (d<=this.bounds.radius*1.36) return
        const delta=(d-this.bounds.radius)/2
        this.bounds.center.lerp(p,delta/d)
        this.bounds.radius+=delta
      }
      for (const f of data.frames) include(f.tip)
      for (const e of data.events) if (e.point) include(e.point)
      this.frame = data.frames[0]
      this.setMode('home',false)
    } else {
      this.center = null
      this.target = null
      this.draw()
    }
  }
  update(frame,event) {
    this.frame=frame
    this.event=event
    if (event || frame.axisPeak) {
      const {guide}=this.data.scene
      this.probe=event?.axisCheck || (!event && frame.axisPeak) ? axisDistance(guide,frame) : null
      this.highlight=this.probe?.foot ?? event?.point ?? null
      if (this.mode==='focus' || this.mode==='section') this.anchor=this.highlight
    }
    this.draw()
  }
  // A bookmark contains only a camera and focus choice. The actual point
  // is looked up on the active tape each time, including after a new run.
  snapshot() {
    // At a pole, the quaternion alone cannot distinguish azimuth from roll.
    return {rotation:this.rotation.clone(),meridian:this.meridian,zoom:this.zoom,pan:{...this.pan},
      mode:this.mode,site:this.site,perspective:this.perspective}
  }
  remember() {
    this.stopSpin()
    if (!this.data) return
    if (this.history.length>=24) this.history.shift()
    this.history.push(this.snapshot())
  }
  restore(state) {
    if (!state || !this.data) return
    this.stopSpin()
    const {scene}=this.data
    if ((['guide','pivot'].includes(state.mode) && !scene.guide) ||
        (state.mode==='sites' && !scene.sites.length)) return this.setMode('home',false)
    this.mode=state.mode
    this.site=state.site<scene.sites.length?state.site:null
    this.anchor=['section','focus'].includes(this.mode)?this.highlight:null
    this.rotation.copy(state.rotation)
    this.meridian=state.meridian
    this.pan={...state.pan}
    this.zoom=state.zoom
    this.perspective=state.perspective
    this.onMode(this.mode)
    this.draw()
  }
  setMode(mode,save=true) {
    if (!this.data) return
    if (save) this.remember()
    const reset=this.mode==='section'
    this.mode=mode
    this.anchor=['focus','section'].includes(mode) ? this.highlight : null
    this.zoom=1
    this.pan=point(0,0)
    if (mode==='home' || reset) this.rotation.copy(this.axes.home)
    if (mode==='home') this.perspective=Boolean(this.globe)
    this.onMode(mode)
    this.draw()
  }
  angles() {
    const angles=rotationToAngles(this.axes,this.rotation,this.meridian)
    this.meridian=angles[0]
    return angles
  }
  setAngles(values) {
    this.meridian=values[0]
    this.rotation.copy(anglesToRotation(this.axes,...values))
    this.draw()
  }
  align(dir,flip=false) {
    const back=dir.clone().normalize()
    const far=V([0,0,1]).applyQuaternion(this.rotation.clone().invert())
    if (flip && back.dot(far)>.999999) back.negate()
    const up=Math.abs(back.dot(this.axes.y))>.9999 ? this.axes.z.clone().multiplyScalar(-Math.sign(back.dot(this.axes.y))) : this.axes.y
    if (Math.abs(back.dot(this.axes.y))>.9999) this.meridian=0
    this.rotation.copy(triad(back,up).rotation)
    this.pan=point(0,0)
    this.draw()
  }
  preset(key) {
    if (!this.frame) return
    this.remember()
    if (this.mode==='section') this.setMode(this.data.scene.guide?'guide':'tip',false)
    const a=this.axes
    const back=V([0,0,1]).applyQuaternion(this.rotation.clone().invert())
    if (key==='level') return this.setAngles([...this.angles().slice(0,2),0])
    if (key==='flip') return this.align(back.negate())
    if (key==='side') {
      const x=normal(this.frame.axis)
      let y=a.y.clone().addScaledVector(x,-x.dot(a.y))
      if (y.lengthSq()<1e-9) y=basis(x)[0]
      this.rotation.copy(triad(x.clone().cross(y),y).rotation)
      this.pan=point(0,0)
      return this.draw()
    }
    if (key==='shaft' || key==='tube') {
      this.perspective=false
      return this.align(normal(key==='shaft' ? this.frame.axis : this.frame.guideAxis).negate())
    }
    const direction={front:a.z,back:a.z.clone().negate(),right:a.x,left:a.x.clone().negate(),
      up:a.y,down:a.y.clone().negate()}[key]
    if (direction) this.align(direction)
  }
  stopSpin() {
    cancelAnimationFrame(this.orbit)
    this.orbit=0
  }
  spin() {
    if (this.orbit) { this.stopSpin();this.draw();return }
    this.remember()
    if (['home','section'].includes(this.mode)) this.setMode('eye',false)
    const base=this.rotation.clone(), start=performance.now()
    const move=now=>{
      const fraction=clamp((now-start)/12000,0,1)
      this.rotation.setFromAxisAngle(V([0,1,0]),fraction*tau).multiply(base)
      this.orbit=fraction<1?requestAnimationFrame(move):0
      if (!this.orbit) this.rotation.copy(base)
      this.draw()
    }
    this.orbit=requestAnimationFrame(move)
  }
  sectionBasis() {
    const guide = this.data.scene.guide
    // For a distance measurement the screen must contain the entire
    // perpendicular. A view aligned only to the guide can hide that offset.
    const x = normal(this.probe ? this.frame.axis : this.frame.guideAxis ?? this.frame.axis)
    let y = this.probe ? V(this.frame.tip).sub(V(guide.start)) :
      this.anchor && guide ? V(this.anchor).sub(V(guide.start)) : normal(this.frame.axis)
    y.addScaledVector(x, -x.dot(y))
    if (y.lengthSq() < 1e-10) y = basis(x)[0]
    y.normalize()
    const z = unit(x.clone().cross(y))
    this.rotation.setFromRotationMatrix(new Matrix4().makeBasis(x,y,z)).invert()
  }
  rotate(dx,dy) {
    const angle = Math.hypot(dx,dy)
    if (angle === 0) return
    const axis = new Vector3(dy,dx,0).normalize()
    const q = new Quaternion().setFromAxisAngle(axis,angle * Math.PI / Math.min(this.w, this.h))
    this.rotation.premultiply(q).normalize()
  }
  magnify(factor, x = this.w/2, y = this.h/2) {
    const next = clamp(this.zoom*factor,0.12,120)
    const k = 1 - next/this.zoom
    this.pan.x += (x-this.w/2-this.pan.x)*k
    this.pan.y += (y-this.h/2-this.pan.y)*k
    this.zoom = next
    this.draw()
  }
  bindControls() {
    const el = this.canvas, map = this.pointer
    const pair = () => {
      const [a,b] = Array.from(map.values())
      return {x:(a.x+b.x)/2, y:(a.y+b.y)/2, size:Math.hypot(a.x-b.x,a.y-b.y)}
    }
    el.addEventListener('contextmenu', e => e.preventDefault())
    el.addEventListener('wheel', e => {
      e.preventDefault()
      if (!this.wheelTime || performance.now()-this.wheelTime>240 || this.orbit) this.remember()
      this.wheelTime=performance.now()
      this.magnify(Math.exp(clamp(-e.deltaY*0.0018,-0.65,0.65)),e.offsetX,e.offsetY)
    },{passive:false})
    el.addEventListener('pointerdown', e => {
      if (!this.data) return
      if (!map.size) { this.stopSpin();this.dragging=false }
      this.press=map.size?null:point(e.offsetX,e.offsetY)
      el.setPointerCapture(e.pointerId)
      map.set(e.pointerId,point(e.offsetX,e.offsetY))
    })
    const end = e => {
      if (e.type==='pointerup' && this.press && map.size===1 && e.button===0 &&
        Math.hypot(e.offsetX-this.press.x,e.offsetY-this.press.y)<4) {
        const pick=this.picks?.find(p=>Math.hypot(p.x-e.offsetX,p.y-e.offsetY)<11)
        if (pick) {
          this.remember()
          this.site=pick.index
          this.setMode('sites',false)
        }
      }
      map.delete(e.pointerId)
    }
    for (const kind of ['lostpointercapture','pointercancel','pointerup']) el.addEventListener(kind,end)
    el.addEventListener('pointermove', e => {
      if (!map.has(e.pointerId)) return
      if (!this.dragging) {this.remember();this.dragging=true}
      const before = map.size > 1 ? pair() : map.get(e.pointerId)
      map.set(e.pointerId,point(e.offsetX,e.offsetY))
      const after = map.size > 1 ? pair() : map.get(e.pointerId)
      const dx = after.x-before.x, dy = after.y-before.y
      if (map.size > 1 || e.shiftKey || e.buttons !== 1 || this.mode === 'section') {
        this.pan.x += dx
        this.pan.y += dy
        if (before.size && after.size) {
          this.magnify(after.size/before.size,after.x,after.y)
          return
        }
      } else this.rotate(dx*(e.altKey ? .18 : 1),dy*(e.altKey ? .18 : 1))
      this.draw()
    })
    el.addEventListener('dblclick', e=>{
      if (!this.data) return
      const selected=['home','eye'].includes(this.mode) && surfacePoint(this,e.offsetX,e.offsetY)
      if (!selected) return this.setMode('home')
      this.remember()
      this.mode='eye'
      this.onMode('eye')
      this.align(selected)
    })
  }
  projectVector(v) { return v.clone().applyQuaternion(this.rotation) }
  project(v) {
    const p = this.projectVector(v.clone().sub(this.target))
    const k=this.scale*(this.distance ? this.distance/Math.max(this.distance*.0001,this.distance-p.z) : 1)
    return {x:this.w/2 + this.pan.x + p.x*k,
      y:this.h/2 + this.pan.y - p.y*k, z:p.z}
  }
  // Project the complete cylinder circumference onto the screen. The body and
  // its end caps remain visible when the view points along the cylinder axis.
  tube(start, axis, length, radius, type, opening = 0) {
    const ctx=this.ctx
    const a=this.project(start), b=this.project(offset(start,axis,length))
    const dx=b.x-a.x, dy=b.y-a.y, distance=Math.hypot(dx,dy)
    const r=Math.max(.72,radius*this.scale), nr=opening*this.scale
    const endSlope = Math.min(1, Math.abs(this.projectVector(axis).z))
    const sleeve = type==='guide'
    if ((this.mode==='section' || this.cut) && sleeve && distance>.05) return this.drawSection(a,b,r,nr)
    ctx.save()
    ctx.translate(a.x,a.y)
    ctx.rotate(Math.atan2(dy,dx))
    const fine=type==='fine'
    const fill=gradient(ctx.createLinearGradient(0,-r,0,r),sleeve ?
      [[0,'#c2fffbe0'],[.15,'#45cfbfce'],[.5,'#158f8987'],[.79,'#7eeddec0'],[1,'#107b7adb']] :
      fine ? [[0,'#bb6824'],[.26,'#ffd27d'],[.48,'#fff9d1'],[.9,'#c87732'],[1,'#9c4f0e']] :
      [[0,'#656e79'],[.14,'#cadae4'],[.28,'#fff'],[.53,'#afbfc9'],[.75,'#5c727f'],[1,'#dce5ef']])
    const cap = (x,near) => {
      ctx.beginPath()
      ctx.ellipse(x,0,Math.max(.25,r*endSlope),r,0,0,tau)
      if (sleeve) ctx.ellipse(x,0,Math.max(.12,nr*endSlope),nr,0,0,tau,true)
      ctx.fillStyle = sleeve ? (near?'#b0d2dee0':'#7d9bacbc') : (near?'#d5e3ee':'#afc0ce')
      ctx.fill('evenodd')
      ctx.lineWidth=.9
      ctx.strokeStyle=sleeve?'#f0fdffcc':'#ebf8ffb0'
      ctx.stroke()
    }
    cap(b.z>a.z?0:distance,false)
    ctx.fillStyle=fill
    ctx.fillRect(0,-r,distance,2*r)
    for (const y of [-r,r]) line(ctx,[point(0,y),point(distance,y)],sleeve?'#cdf4fcba':'#e8f7ffba',.8)
    if (sleeve) {
      ctx.setLineDash([4,3])
      for (const y of [-nr,nr]) line(ctx,[point(0,y),point(distance,y)],'#ebffff85',.8)
      ctx.setLineDash([])
    }
    cap(b.z>a.z?distance:0,true)
    ctx.restore()
  }
  drawSection(a,b,outer,inner) {
    const ctx=this.ctx
    ctx.save()
    ctx.translate(a.x,a.y)
    ctx.rotate(Math.atan2(b.y-a.y,b.x-a.x))
    const length = Math.hypot(b.y-a.y,b.x-a.x)
    for (const s of [-1,1]) {
      const y=Math.min(s*inner,s*outer)
      ctx.fillStyle='#6c9ab75c'
      ctx.fillRect(0,y,length,outer-inner)
      ctx.strokeStyle='#cae4f2'
      ctx.strokeRect(0,y,length,outer-inner)
    }
    ctx.setLineDash([7,5])
    line(ctx,[point(-this.w,0),point(length+this.w,0)],'#8fe4f380')
    ctx.restore()
  }
  drawPath() {
    const ctx = this.ctx, {frames}=this.data
    if (frames.length < 2 || !this.trail) return
    const before=[], after=[]
    const step = Math.max(1,Math.floor(frames.length/2800))
    for (let i=0;i<frames.length;i+=step) {
      const f=frames[i]
      ;(f.time<=this.frame.time ? before : after).push(this.project(V(f.tip)))
    }
    const p = this.project(V(this.frame.tip))
    before.push(p)
    after.unshift(p)
    after.push(this.project(V(frames.at(-1).tip)))
    ctx.setLineDash([4,5])
    line(ctx,after,'#9af8edb5',1.5)
    ctx.setLineDash([])
    line(ctx,before,'#50ffda',2)
  }
  drawDistance() {
    const {guide,unit}=this.data.scene, ctx=this.ui
    const {foot,ahead,value}=axisDistance(guide,this.frame)
    const p=this.project(V(guide.start)), q=this.project(V(foot))
    const section=this.mode==='section'
    const color='#ffbd70', base='#70f5ee'
    ctx.save()
    if (section) {
      ctx.setLineDash([6,4])
      line(ctx,[point(0,q.y),point(this.w,q.y)],'#572f12c9',2.4)
      line(ctx,[point(0,q.y),point(this.w,q.y)],color,1.2)
      ctx.setLineDash([])
      const limit=p.y-guide.axisLimit*this.scale
      line(ctx,[point(p.x-15,limit),point(p.x+15,limit)],'#102c3b',4)
      line(ctx,[point(p.x-15,limit),point(p.x+15,limit)],base,1.8)
    }
    line(ctx,[p,q],'#102c3b',6)
    line(ctx,[p,q],color,3)
    disc(ctx,p,5,base,'#0d3342',2)
    disc(ctx,q,4,color,'#49270b',1.5)
    if (section && p.x>=0 && p.x<=this.w && q.y<this.h && p.y>0) {
      const tag=(x,y,label,ink)=>{
        ctx.font='600 12px system-ui,sans-serif'
        ctx.textAlign='center'
        ctx.textBaseline='middle'
        const w=Math.min(this.w*.46,ctx.measureText(label).width+18)
        x=clamp(x,w/2+6,this.w-w/2-6)
        ctx.beginPath()
        ctx.roundRect(x-w/2,y-12,w,24,6)
        ctx.fillStyle='#0a2333f5'
        ctx.fill()
        ctx.strokeStyle=ink
        ctx.lineWidth=1
        ctx.stroke()
        ctx.fillStyle=ink
        ctx.fillText(label,x,y,w-12)
      }
      const x=p.x>this.w*.59?p.x-74:p.x+74
      const axis=this.translate(ahead>0?'extendedAxis':'needleAxis')
      const y=Math.max(92,q.y-38)
      line(ctx,[q,point(x,y)],color,1.5)
      tag(x,y,axis,color)
      line(ctx,[p,point(x,p.y+39)],base,1.5)
      tag(x,p.y+39,this.translate('fixedPivot'),base)
      const label=(this.frame.interpolated?'≈ ':'')+Number(value.toFixed(3))+' '+unit
      tag(p.x>this.w*.35?p.x-77:p.x+77,(p.y+q.y)/2,label,'#fff')
    }
    ctx.restore()
  }
  annotations() {
    const ctx=this.ui, p=this.project(V(this.frame.tip))
    disc(ctx,p,6,'#5ffffc35','#79ffeaac')
    disc(ctx,p,2.8,'#91fff1')
    const measuring=this.probe && (this.mode==='section' || this.mode==='focus' || this.event?.axisCheck)
    if (measuring) this.drawDistance()
    else if (this.event?.point) {
      const spot=this.project(V(this.event.point))
      const color=this.event.level==='info'?'#8df9f1':'#ffb55d'
      disc(ctx,spot,12,color+'2a',color,1.6)
      disc(ctx,spot,3.5,color,'#fff',1)
      for (const s of [-1,1]) {
        line(ctx,[point(spot.x+s*14,spot.y),point(spot.x+s*20,spot.y)],color,1.5)
        line(ctx,[point(spot.x,spot.y+s*14),point(spot.x,spot.y+s*20)],color,1.5)
      }
    }
    if (!measuring && this.event?.point && this.event.level==='alert') {
      const p=this.project(V(this.event.point))
      if (p.x>0 && p.x<this.w && p.y>0 && p.y<this.h) {
        const label=this.event.title
        ctx.save()
        ctx.font='600 13px system-ui, sans-serif'
        ctx.textAlign='center'
        ctx.textBaseline='middle'
        const width=Math.min(ctx.measureText(label).width+24,Math.min(240,this.w*.62))
        const dir=p.x<this.w*.46?1:-1
        const x=clamp(p.x+dir*(width/2+34),width/2+12,this.w-width/2-57)
        const y=clamp(p.y+(p.y<137?72:-70),78,this.h-95)
        const start=point(p.x+dir*11,p.y+Math.sign(y-p.y)*11)
        line(ctx,[start,point(p.x+dir*34,y),point(x,y)],'#ffc077',1.5)
        ctx.fillStyle='#112c3df2'
        ctx.strokeStyle='#ffc077'
        ctx.beginPath()
        ctx.roundRect(x-width/2,y-15,width,30,7)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle='#ffd194'
        ctx.fillText(label,x,y,width-18)
        ctx.restore()
      }
    }
    ctx.font='11px system-ui'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    const step=Math.pow(10,Math.floor(Math.log10(90/this.scale)))
    const unit=step*([5,2,1].find(n=>n*step*this.scale<=90) || 1)
    const right=this.w-23, left=right-unit*this.scale, y=this.h-81
    line(ctx,[point(left,y-4),point(left,y),point(right,y),point(right,y-4)],'#c6e5ec',1.1)
    ctx.fillStyle='#0a2536b8'
    ctx.fillRect(left-7,y-22,right-left+14,17)
    ctx.fillStyle='#d6eef1'
    ctx.fillText(fmt(unit)+' '+this.data.scene.unit,(left+right)/2,y-13)
  }
  sites() {
    const ctx=this.ui
    this.picks=[]
    if (this.mode==='section') return
    this.data.scene.sites.forEach((pos,index)=>{
      const p=this.project(V(pos))
      const active=index===this.site || (this.site==null && index===this.frame.site-1)
      if (p.x<0 || p.x>this.w || p.y<0 || p.y>this.h) return
      const crowded=this.picks.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<20)
      this.picks.push({...p,index})
      if (crowded && !active) return disc(ctx,p,2,'#c2ffef')
      disc(ctx,p,9,active?'#dbfced':'#0d3f4b','#c2ffef',1.3)
      ctx.fillStyle=active?'#154c4b':'#e0fff8'
      ctx.font='bold 10px system-ui'
      ctx.textBaseline='middle'
      ctx.textAlign='center'
      ctx.fillText(String(index+1),p.x,p.y)
    })
  }
  // The software path draws all tools, then the eye, then only the portions
  // that are in front of the near spherical wall. The port remains open.
  drawTools(frontOnly=false) {
    const scene=this.data.scene, frame=this.frame
    const piece=(start,axis,length,radius,type,inner)=>{
      if (!frontOnly) return this.tube(start,axis,length,radius,type,inner)
      const delta=start.clone().sub(this.center)
      const middle=-delta.dot(axis)
      const sign=this.projectVector(axis).z
      const hit=this.radius**2-delta.clone().cross(axis).lengthSq()
      const edges=[0,length]
      const split=t=>{if (t>0 && t<length) edges.push(t)}
      if (hit>=0) {
        split(middle-Math.sqrt(hit))
        split(middle+Math.sqrt(hit))
      }
      if (sign) split(-this.projectVector(delta).z/sign)
      edges.sort((a,b)=>a-b)
      for(let i=1;i<edges.length;i++) {
        const a=edges[i-1],b=edges[i],p=offset(delta,axis,(a+b)/2)
        if (b>a && p.length()>=this.radius && this.projectVector(p).z>=0)
          this.tube(offset(start,axis,a),axis,b-a,radius,type,inner)
      }
    }
    const axis=normal(frame.axis).negate()
    let pos=V(frame.tip)
    for (const [i,s] of scene.tool.entries()) {
      piece(pos,axis,s.length,s.radius,this.mode!=='section' && i===0?'fine':'tool')
      pos=offset(pos,axis,s.length)
    }
    if (scene.guide && frame.guideAxis) {
      const direction=normal(frame.guideAxis)
      let base=offset(V(scene.guide.start),direction,scene.guide.offset)
      for (const segment of scene.guide.sections) {
        piece(base,direction,segment.length,segment.outer,'guide',segment.inner)
        base=offset(base,direction,segment.length)
      }
    }
  }
  draw() {
    const {ctx,w,h}=this
    for (const c of [ctx,this.ui]) c.clearRect(0,0,w,h)
    this.mesh.hidden=!this.data || !this.globe || this.mode==='section'
    if (!this.data || !this.frame || !w || !h) { this.onDraw?.();return }
    const {scene}=this.data, frame=this.frame, guide=scene.guide
    if (this.mode==='section') this.sectionBasis()
    const detail=guide?.inner ?? scene.tool.at(-1)?.radius ?? this.radius*.08
    this.target=V(this.anchor ?? frame.tip)
    let span=12*detail
    if (this.mode==='section') span=6.8*detail
    if (this.probe && this.mode==='section') {
      // Keep a fixed field of view across the lead-in. Show the tip as
      // well when the perpendicular lands on its forward extension.
      const ahead=Math.max(0,this.probe.ahead)
      this.target=V(guide.start).addScaledVector(normal(frame.axis),-.44*ahead)
      this.target.lerp(V(this.probe.foot).addScaledVector(normal(frame.axis),-.44*ahead),.5)
      span=Math.max(5.4*detail,4.8*this.probe.value,1.55*ahead)
    }
    if (this.mode==='eye') {
      this.target=this.center
      span=2.6*this.radius
    } else if (this.mode==='home') {
      this.target=offset(this.bounds.center,V([-.16,.06,0]).applyQuaternion(this.rotation.clone().invert()),this.bounds.radius)
      span=2.86*this.bounds.radius
    } else if ((this.mode==='guide' || this.mode==='pivot') && guide) {
      this.target=V(guide.start)
      if (this.mode==='guide' && frame.guideAxis)
        this.target.addScaledVector(normal(frame.guideAxis),guide.offset+guide.length/2)
      span=Math.max(guide.length*1.55,4*guide.outer)
    } else if (this.mode==='sites' && scene.sites.length) {
      this.target=V(scene.sites[this.site ?? (frame.site||1)-1])
      span=Math.max(span,.32*this.radius)
    }
    this.scale=Math.min(w*.9,h*.96)*this.zoom/span
    this.distance=this.perspective && !this.mesh.hidden ? Math.max(this.radius*2.8,span*1.9,this.target.distanceTo(this.center)+1.5*this.radius) : 0
    if (!this.mesh.hidden) {
      try { this.globe.draw(this) }
      catch {
        this.globe?.dispose()
        this.globe=null
        this.mesh.hidden=true
        this.distance=0
      }
    }
    if (this.mesh.hidden) {
      this.drawTools()
      if (this.mode!=='section' && this.opacity) {
        drawEye(this)
        ctx.save()
        clipEye(this)
        this.drawTools(true)
        ctx.restore()
      }
    }
    if (!scene.tool.length) {
      const tip=V(frame.tip),axis=normal(frame.axis).negate()
      line(ctx,[this.project(tip),this.project(offset(tip,axis,this.radius*.24))],'#fff',2)
    }
    ctx.save()
    if (this.mode==='section' && this.probe) ctx.globalAlpha=.24
    this.drawPath()
    ctx.restore()
    this.sites()
    this.annotations()
    this.onDraw?.()
  }
}
