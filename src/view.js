import {Vector3, Quaternion, Matrix4} from 'three'

// The camera is orthographic. Its quaternion can pass both poles without a
// pitch clamp. All paths, rings and profiles are projected from world space.
// Canvas keeps the same camera and controls on devices without WebGL.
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
  constructor(canvas, hud, onMode) {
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
    this.data = data
    this.frame = this.event = this.anchor = this.bounds = null
    this.pointer.clear()
    this.pan = point(0,0)
    this.zoom = 1
    if (data) {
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
      this.setMode('home')
    } else {
      this.center = null
      this.target = null
      this.draw()
    }
  }
  update(frame, event) {
    this.frame = frame
    if (event && this.mode!=='home') this.anchor = event.point
    this.event = event
    this.draw()
  }
  setMode(mode) {
    if (!this.data) return
    this.mode = mode
    this.anchor = mode === 'home' ? null : this.event?.point
    this.zoom = 1
    this.pan = point(0,0)
    const ref = this.data.scene.guide?.axis ?? this.data.frames[0].axis
    this.rotation.setFromUnitVectors(normal(ref),normal([0.65,-0.68,-0.34]))
    if (mode === 'section') this.sectionBasis()
    this.onMode(mode)
    this.draw()
  }
  sectionBasis() {
    const guide = this.data.scene.guide
    const x = normal(this.frame.guideAxis ?? this.frame.axis)
    let y = this.anchor && guide ? V(this.anchor).sub(V(guide.start)) : normal(this.frame.axis)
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
      this.magnify(Math.exp(clamp(-e.deltaY*0.0018,-0.65,0.65)),e.offsetX,e.offsetY)
    },{passive:false})
    el.addEventListener('pointerdown', e => {
      el.setPointerCapture(e.pointerId)
      map.set(e.pointerId,point(e.offsetX,e.offsetY))
    })
    const end = e => map.delete(e.pointerId)
    for (const kind of ['lostpointercapture','pointercancel','pointerup']) el.addEventListener(kind,end)
    el.addEventListener('pointermove', e => {
      if (!map.has(e.pointerId)) return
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
      } else this.rotate(dx,dy)
      this.draw()
    })
    el.addEventListener('dblclick', () => this.setMode('home'))
  }
  projectVector(v) { return v.clone().applyQuaternion(this.rotation) }
  project(v) {
    const p = this.projectVector(v.clone().sub(this.target))
    return {x:this.w/2 + this.pan.x + p.x*this.scale,
      y:this.h/2 + this.pan.y - p.y*this.scale, z:p.z}
  }
  // A shaded, transparent reference sphere. Rings are actual great or small
  // circles on its surface. The iris is decorative and strictly optional.
  body() {
    const ctx = this.ctx, c = this.project(this.center), r = this.radius*this.scale
    if (this.mode === 'section' || r > 6000 || r < 0.1) return
    const halo = gradient(ctx.createRadialGradient(c.x,c.y,r*.8,c.x,c.y,r*1.28),
      [[0,'#499aab00'],[0.4,'#5be8f316'],[1,'#48cef000']])
    disc(ctx,c,r*1.28,halo)
    const base = gradient(ctx.createRadialGradient(c.x-.28*r,c.y-.35*r,.04*r,c.x,c.y,r),
      [[0,'#7ebac63c'],[.4,'#548e9f4a'],[.73,'#5793ad4d'],[.94,'#92cfe774'],[.99,'#a6dfeb99'],[1,'#d2f9ffce']])
    disc(ctx,c,r,base,'#cafaffc9',1.35)
    const axis = normal(this.data.scene.iris ?? [0.55,0.34,0.76])
    const [a,b] = basis(axis)
    const shell = (t,phi) => {
      const v = axis.clone().multiplyScalar(Math.cos(t))
        .addScaledVector(a,Math.sin(t)*Math.cos(phi))
        .addScaledVector(b,Math.sin(t)*Math.sin(phi))
      return this.project(offset(this.center,v,this.radius))
    }
    const curve = (n,fn) => {
      let group = [], front
      for (let i=0;i<=n;i++) {
        const p = fn(i/n)
        if (group.length && (p.z >= c.z)!==front) {
          line(ctx,group,front?'#c0f4ff3d':'#98c5da16',.72)
          group = [group.at(-1)]
        }
        group.push(p)
        front = p.z >= c.z
      }
      line(ctx,group,front?'#c0f4ff3d':'#98c5da16',.72)
    }
    for (let n=1;n<=9;n++) curve(70,s=>shell(n*Math.PI/10,s*tau))
    for (let n=0;n<18;n++) curve(40,s=>shell(s*Math.PI,n*tau/18))
    if (this.data.scene.iris) {
      ctx.save()
      ctx.globalAlpha = this.projectVector(axis).z > 0 ? 0.94 : 0.28
      const ring = t => Array.from({length:81},(_,i)=>shell(t,i*tau/80))
      line(ctx,ring(.43),'#cffbfdb0',1.4,'#0b3949bd')
      line(ctx,ring(.393),'#9ff6eead',1.5,'#24868ab5')
      for (let j=0;j<144;j++) {
        const angle = j*tau/144
        const end = .385 - .045*(1+Math.sin(33*j))*.5
        line(ctx,[shell(.18,angle),shell(end,angle+.022*Math.sin(j*5))],
          j%3===0?'#8ff8ddba':'#105870b0',.9)
      }
      line(ctx,ring(.175),'#aaffebad',1.1,'#082338eb')
      line(ctx,ring(.37),'#b5fff392',.9)
      ctx.restore()
    }
    ctx.save()
    ctx.lineCap='round'
    ctx.beginPath()
    ctx.arc(c.x,c.y,.96*r,3.55,4.4)
    ctx.strokeStyle = '#daffff52'
    ctx.lineWidth = .033*r
    ctx.stroke()
    ctx.restore()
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
    if (this.mode==='section' && sleeve) return this.drawSection(a,b,r,nr)
    ctx.save()
    ctx.translate(a.x,a.y)
    ctx.rotate(Math.atan2(dy,dx))
    const fill=gradient(ctx.createLinearGradient(0,-r,0,r),sleeve ?
      [[0,'#ebfafdd9'],[.18,'#9fcadb8a'],[.5,'#5384a264'],[.78,'#bdd9eb92'],[1,'#7cabbfb6']] :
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
  annotations() {
    const ctx=this.ui, p=this.project(V(this.frame.tip))
    disc(ctx,p,6,'#5ffffc35','#79ffeaac')
    disc(ctx,p,2.8,'#91fff1')
    if (this.event?.point) {
      const spot=this.project(V(this.event.point))
      const color=this.event.level==='info'?'#8df9f1':'#ffb55d'
      disc(ctx,spot,12,color+'2a',color,1.6)
      disc(ctx,spot,3.5,color,'#fff',1)
      for (const s of [-1,1]) {
        line(ctx,[point(spot.x+s*14,spot.y),point(spot.x+s*20,spot.y)],color,1.5)
        line(ctx,[point(spot.x,spot.y+s*14),point(spot.x,spot.y+s*20)],color,1.5)
      }
    }
    if (this.event?.point && this.event.level==='alert') {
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
    const o=point(55,this.h-113)
    ctx.font='11px system-ui'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    for (const [v,color,label] of [[[1,0,0],'#ff9d94','X'],[[0,1,0],'#96f7d1','Y'],[[0,0,1],'#86c4ff','Z']]) {
      const u=this.projectVector(V(v))
      const end=point(o.x+u.x*28,o.y-u.y*28)
      line(ctx,[o,end],color,1.7)
      disc(ctx,end,2.5,color)
      ctx.fillStyle=color
      ctx.fillText(label,o.x+u.x*39,o.y-u.y*39)
    }
    const step=Math.pow(10,Math.floor(Math.log10(90/this.scale)))
    const unit=step*([5,2,1].find(n=>n*step*this.scale<=90) || 1)
    const right=this.w-23, left=right-unit*this.scale, y=this.h-81
    line(ctx,[point(left,y-4),point(left,y),point(right,y),point(right,y-4)],'#c6e5ec',1.1)
    ctx.fillStyle='#0a2536b8'
    ctx.fillRect(left-7,y-22,right-left+14,17)
    ctx.fillStyle='#d6eef1'
    ctx.fillText(fmt(unit)+' '+this.data.scene.unit,(left+right)/2,y-13)
  }
  draw() {
    const {ctx,w,h} = this
    for (const c of [ctx,this.ui]) c.clearRect(0,0,w,h)
    if (!this.data || !this.frame || !w || !h) return
    const {scene}=this.data, frame=this.frame
    const focus=this.mode!=='home'
    const guide=scene.guide
    if (this.mode==='section') this.sectionBasis()
    this.target=focus ? V(this.anchor ?? frame.tip) : this.bounds.center
    const detail = guide?.inner ?? scene.tool.at(-1)?.radius ?? this.radius*.08
    const span = this.mode==='section' ? 6.8*detail : focus ? 12*detail : 2.82*this.bounds.radius
    this.scale=Math.min(w*.92,h*.96)*this.zoom/span
    if (!focus) {
      // Leave headroom at the entry side of the reference sphere.
      this.target=offset(this.bounds.center,new Vector3(-.19,.13,0).applyQuaternion(this.rotation.clone().invert()),this.bounds.radius)
    }
    this.body()
    this.drawPath()
    const tip=V(frame.tip), axis=normal(frame.axis).negate()
    let pos=tip
    for (const s of scene.tool) {
      this.tube(pos,axis,s.length,s.radius,'tool')
      pos=offset(pos,axis,s.length)
    }
    if (!scene.tool.length) {
      line(ctx,[this.project(tip),this.project(offset(tip,axis,this.radius*.24))],'#fff',2)
    }
    if (guide && frame.guideAxis) {
      const direction=normal(frame.guideAxis)
      let base=offset(V(guide.start),direction,guide.offset)
      for (const segment of guide.sections) {
        this.tube(base,direction,segment.length,segment.outer,'guide',segment.inner)
        base=offset(base,direction,segment.length)
      }
    }
    this.annotations()
  }
}
