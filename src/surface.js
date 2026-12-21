import {Vector3} from 'three'

// Orthographic projection for browsers without WebGL. Decoration is attached
// to a unit sphere and never enters a displayed pose or a clearance value.
const turn = 2 * Math.PI
const tiles = new WeakMap()
function disk() {
  const path = new Path2D()
  path.arc(0,0,1,0,turn)
  path.closePath()
  return path
}

// The projected rim of a spherical cap is an ellipse. When the cap straddles
// the silhouette, only its near arc connects the two points on the limb.
function cap(axis, sine) {
  const path = new Path2D()
  const z = axis.z
  if (z <= -sine) return path
  const c = Math.sqrt(Math.max(0,1-sine*sine))
  const azimuth = Math.atan2(-axis.y,axis.x)
  const x = axis.x*c, y = -axis.y*c
  if (z >= sine) {
    path.ellipse(x,y,z*sine,sine,azimuth,0,turn)
  } else {
    const d = Math.hypot(axis.x,axis.y)
    const angle = Math.acos(Math.min(1,c/d))
    path.arc(0,0,1,azimuth-angle,azimuth+angle)
    const a = Math.acos(Math.min(1,c*Math.abs(z)/(d*sine)))
    if (z > 0) path.ellipse(x,y,z*sine,sine,azimuth,a,turn-a)
    if (z < 0) path.ellipse(x,y,-z*sine,sine,azimuth,a,-a,true)
  }
  path.closePath()
  return path
}

function opening(view) {
  const a = view.data.scene.aperture
  if (!a) return null
  return cap(view.projectVector(new Vector3(...a.axis)),a.radius/view.radius)
}

// Keep either the near eye surface or its complement. The caller owns the
// canvas save/restore pair so it can draw any number of clipped objects.
export function clipEye(view, outside = false) {
  const {ctx,w,h} = view
  const center = view.project(view.center), radius = view.radius*view.scale
  const path = disk()
  const port = opening(view)
  if (port) path.addPath(port)
  if (outside) path.rect(-center.x/radius,-center.y/radius,w/radius,h/radius)
  const before=ctx.getTransform()
  ctx.translate(center.x,center.y)
  ctx.scale(radius,radius)
  ctx.clip(path,'evenodd')
  ctx.setTransform(before)
}

// Generate the decorative paths once in eye-local coordinates. Rotating the
// camera moves even the fine branches, without re-seeding them every frame.
function texture() {
  let state = 716
  const noise = () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0)/4294967296
  }
  const paths = Array.from({length:8},()=>[])
  function trace(group, n, start, delta, phase, drift, jitter) {
    const curve = []
    for (let i=0;i<=n;i++) {
      const t = start+i*delta
      // The bend vanishes at the ends so that daughter vessels join the
      // exact branch point even when the surface is magnified.
      const a = phase+drift*i+jitter*Math.sin(Math.PI*i/n)*(Math.sin(i*1.65+phase)+noise()-.5)
      curve.push(Math.sin(t)*Math.cos(a),Math.sin(t)*Math.sin(a),Math.cos(t))
    }
    paths[group].push(new Float32Array(curve))
  }
  function vessel(t,a,slope,step,depth) {
    for (let j=0;j<3;j++) {
      const bend = slope+.023*(noise()-.5)
      trace(depth,4,t,step,a,bend,.006)
      t+=step*4
      a+=bend*4
      if (depth && noise()>.43)
        vessel(t,a,bend+(noise()>.5?1:-1)*.03,step*.62,depth-1)
      slope=bend
    }
  }
  const roots = 73
  for (let i=0;i<roots;i++) {
    const t = .85+noise()*1.45
    vessel(t,i*turn/roots,noise()*.025-.012,(noise()>.5?1:-1)*(.012+.021*noise()),2)
  }
  for (let i=0;i<900;i++) {
    const t = .11+.18*noise(), a = noise()*turn
    const end = .27+.095*noise()+.027*Math.cos(23*a)+.022*Math.cos(37*a)
    trace(3+i%5,6,t,(end-t)/6,a,.011*(noise()-.5),.009)
  }
  return paths
}
const marks = texture()

function frame(view) {
  const pole = new Vector3(...(view.data.scene.iris ?? [0,0,1]))
  const base = Math.abs(pole.y)<.95 ? new Vector3(0,1,0) : new Vector3(1,0,0)
  const side = base.cross(pole).normalize()
  return [side,new Vector3().crossVectors(pole,side),pole].map(d=>view.projectVector(d))
}

function lines(ctx,curves,[a,b,c],color,width,smooth=false) {
  ctx.beginPath()
  for (const p of curves) {
    let move = true, prevX, prevY
    for (let i=0;i<p.length;i+=3) {
      const u=p[i], v=p[i+1], w=p[i+2]
      if (u*a.z+v*b.z+w*c.z<0) {
        if (smooth && !move) ctx.lineTo(prevX,prevY)
        move=true
        continue
      }
      const x=u*a.x+v*b.x+w*c.x, y=-(u*a.y+v*b.y+w*c.y)
      if (move) ctx.moveTo(x,y)
      else if (smooth) ctx.quadraticCurveTo(prevX,prevY,(prevX+x)/2,(prevY+y)/2)
      else ctx.lineTo(x,y)
      prevX=x
      prevY=y
      move=false
    }
    if (smooth && !move) ctx.lineTo(prevX,prevY)
  }
  ctx.lineWidth=width
  ctx.strokeStyle=color
  ctx.stroke()
}

function gradient(ctx,x,y,start,end,stops) {
  const result = ctx.createRadialGradient(x,y,start,0,0,end)
  for (const [k,color] of stops) result.addColorStop(k,color)
  return result
}

function iris(ctx,axes,r) {
  const n = axes[2]
  if (n.z <= -.42) return
  const fill = (s,color) => {
    ctx.fillStyle = color
    ctx.fill(cap(n,s))
  }
  ctx.save()
  ctx.clip(cap(n,.42))
  fill(.42,'#152d3c')
  fill(.397,'#215060')
  fill(.369,'#386569')
  fill(.312,'#487676')
  fill(.245,'#898153')
  const colors=['#172422a0','#c2d7ab9c','#0c1b338a','#82c6be8a','#ebb96c69']
  colors.forEach((color,i)=>lines(ctx,marks[i+3],axes,color,Math.max(.003,.58/r)))
  fill(.159,'#3b3126b8')
  fill(.141,'#101919')
  fill(.13,'#061013')
  ctx.fillStyle = gradient(ctx,n.x-.095,-n.y-.12,0,1.6,[[0,'#effcff4f'],[.15,'#e0ffff00'],[1,'#ffffff00']])
  ctx.fillRect(-1,-1,2,2)
  if (n.z>0) {
    ctx.fillStyle='#f2ffffdb'
    for (const [x,y,s] of [[-.094,-.106,.038],[-.036,-.121,.013]]) {
      ctx.beginPath()
      ctx.ellipse(n.x+x,-n.y+y,s,s*.74,-.55,0,turn)
      ctx.fill()
    }
  }
  ctx.restore()
}

function grid(ctx,axes,r) {
  const curves=[]
  for (let i=1;i<12;i++) {
    const t=i*Math.PI/12, ring=[]
    for (let j=0;j<=120;j++) {
      const a=j*turn/120
      ring.push(Math.sin(t)*Math.cos(a),Math.sin(t)*Math.sin(a),Math.cos(t))
    }
    curves.push(ring)
  }
  for (let i=0;i<24;i++) {
    const a=i*turn/24, ring=[]
    for (let j=0;j<=60;j++) {
      const t=j*Math.PI/60
      ring.push(Math.sin(t)*Math.cos(a),Math.sin(t)*Math.sin(a),Math.cos(t))
    }
    curves.push(ring)
  }
  lines(ctx,curves,axes,'#17455769',.85/r)
}

function paint(ctx,view,r) {
  const axes = frame(view)
  const circle = disk()
  const port = opening(view)
  if (port) {
    const mask = disk()
    mask.addPath(port)
    ctx.clip(mask,'evenodd')
  }
  ctx.lineJoin=ctx.lineCap='round'
  ctx.fillStyle=gradient(ctx,-.3,-.45,.025,1,[
    [0,'#fffff7'],[.42,'#f9eee5'],[.69,'#e6cdbe'],[.86,'#c0968d'],[1,'#865862']])
  ctx.fill(circle)
  ctx.clip(circle)
  const tint=['#bf536b3b','#a6364a50','#87243960']
  for (let i=0;i<3;i++) lines(ctx,marks[i],axes,tint[i],Math.max(.52/r,.0016+.0015*i),true)
  if (view.data.scene.iris) iris(ctx,axes,r)
  ctx.fillStyle=gradient(ctx,0,0,0,1,[
    [0,'#0b273c00'],[.63,'#0b273c00'],[.93,'#0d39513b'],[1,'#bcf3fe58']])
  ctx.fill(circle)
  ctx.fillStyle=gradient(ctx,-.33,-.52,0,.84,[
    [0,'#ffffff8c'],[.21,'#e7ffff1a'],[.55,'#caffff00'],[1,'#ffffff00']])
  ctx.fill(circle)
  if (view.grid) grid(ctx,axes,r)
  if (port) {
    ctx.strokeStyle='#44203096'
    ctx.lineWidth=3/r
    ctx.stroke(port)
    ctx.strokeStyle='#affff5'
    ctx.lineWidth=1.5/r
    ctx.stroke(port)
  }
}

// Cache just the visible tile of the eye. This makes stationary-camera
// playback inexpensive and lets the whole shell fade together. A new scene
// has its own cache key, so clearing an input releases its backing store.
export function drawEye(view) {
  const {ctx,opacity,w,h}=view
  if (!opacity || view.mode==='section') return
  const c=view.project(view.center), r=view.radius*view.scale
  if (r<.1 || r>1e7) return
  const x=Math.max(0,Math.floor(c.x-r)-1), y=Math.max(0,Math.floor(c.y-r)-1)
  const width=Math.min(Math.ceil(w),Math.ceil(c.x+r)+1)-x
  const height=Math.min(Math.ceil(h),Math.ceil(c.y+r)+1)-y
  if (width<=0 || height<=0) return
  const ratio=Math.min(ctx.getTransform().a,Math.sqrt(1500000/(width*height)),4096/Math.max(width,height))
  const key=[c.x,c.y,r,width,height,ratio,view.grid,...view.rotation.toArray()].join(',')
  const {scene}=view.data
  let tile=tiles.get(scene)
  if (!tile) {
    tile={canvas:document.createElement('canvas')}
    tiles.set(scene,tile)
  }
  const surface=tile.canvas
  if (tile.key!==key) {
    const pw=Math.ceil(width*ratio), ph=Math.ceil(height*ratio)
    if (surface.width!==pw) surface.width=pw
    if (surface.height!==ph) surface.height=ph
    const brush=surface.getContext('2d')
    brush.clearRect(0,0,pw,ph)
    brush.save()
    brush.scale(pw/width,ph/height)
    brush.translate(c.x-x,c.y-y)
    brush.scale(r,r)
    paint(brush,view,r)
    brush.restore()
    tile.key=key
  }
  ctx.save()
  ctx.globalAlpha*=opacity
  ctx.drawImage(surface,x,y,width,height)
  ctx.restore()
}
