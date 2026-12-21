// This renderer consumes display data only. The texture, grid and lighting are
// decorative. The axis, dimensions, opening and pose all belong to the scene.
import {
  BackSide, BufferGeometry, CanvasTexture, DoubleSide, Float32BufferAttribute, FrontSide,
  Matrix4, Mesh, OrthographicCamera, PerspectiveCamera, RepeatWrapping, Scene,
  ShaderMaterial, SphereGeometry, Vector3, WebGLRenderer
} from 'three'

const V = a => new Vector3(...a)
const up = new Vector3(0, 1, 0)

// Paint a deterministic latitude/longitude map once. Vessel branches thin
// towards their ends, wrapping across the texture seam. The iris fibres use
// the same coordinates so they stay on the surface as the camera turns.
function paint(iris) {
  const canvas = document.createElement('canvas')
  const w = canvas.width = 2048, h = canvas.height = 1024
  const ctx = canvas.getContext('2d')
  let seed = 28781
  function random() {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return (seed >>> 0) / 4294967296
  }
  const band = (height, colors) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, height)
    for (const [t,c] of colors) gradient.addColorStop(t,c)
    ctx.fillStyle = gradient
    ctx.fillRect(0,0,w,height)
  }
  band(h, [[0,'#f6e5de'],[.2,'#fff5e8'],[.5,'#fceee7'],[.8,'#eecac4'],[1,'#d9a5a5']])
  ctx.lineCap = 'round'
  function branch(x,y,heading,length,weight,depth) {
    const turn = (random()-.5)*.85
    const tx=x+length*Math.cos(heading+turn), ty=y+length*Math.sin(heading+turn)
    if (ty < h*(iris ? .138 : .025) || ty > h*.99) return
    const bendX=x+length*.6*Math.cos(heading), bendY=y+length*.6*Math.sin(heading)
    ctx.beginPath()
    for (const d of [-w,0,w]) {
      ctx.moveTo(x+d,y)
      ctx.quadraticCurveTo(bendX+d,bendY,tx+d,ty)
    }
    ctx.strokeStyle = 'rgba(202,114,110,.10)'
    ctx.lineWidth = 3*weight
    ctx.stroke()
    ctx.strokeStyle = 'rgba(155,54,66,.40)'
    ctx.lineWidth = weight
    ctx.stroke()
    if (depth) {
      branch(tx,ty,heading+turn,length*.83,weight*.82,depth-1)
      if (random()<.76) branch(tx,ty,heading+turn+1.65*(random()-.5),length*.66,weight*.61,depth-1)
    }
  }
  for (let i=0;i<135;i++) {
    const y=(.24+random()*.65)*h
    branch(random()*w,y,(y>h*.63?1:-1)*Math.PI/2+(random()-.5)*2.4,25+random()*40,.75+random()*2,5)
  }
  if (iris) {
    const edge=h*Math.asin(.42)/Math.PI
    band(edge, [[0,'#030b17'],[.32,'#07111f'],[.338,'#151c1e'],[.382,'#aa813c'],
      [.45,'#7e9169'],[.55,'#418886'],[.72,'#307780'],[.91,'#225668'],[.96,'#102e40'],[1,'#12293b']])
    for (let i=0;i<4600;i++) {
      const x=random()*w, y=edge*(.37+random()*.43)
      const end=Math.min(.96*edge,y+edge*(.07+.42*random()))
      ctx.beginPath()
      ctx.moveTo(x,y)
      ctx.quadraticCurveTo(x+12*random()-6,(y+end)/2,x+random()*6-3,end)
      ctx.lineWidth=1+random()*4
      ctx.strokeStyle=random()<.5?'rgba(4,20,42,.36)':'rgba(162,242,213,.28)'
      ctx.stroke()
    }
  }
  const map = new CanvasTexture(canvas)
  map.wrapS = RepeatWrapping
  return map
}

const vertexShader = `
  varying vec3 local, surface, toEye;
  varying vec3 eyePole;
  varying vec2 coord;
  void main() {
    local = position;
    eyePole = normalMatrix[1];
    coord = uv;
    vec4 p = modelViewMatrix * vec4(position, 1.);
    surface = normalMatrix * normal;
    toEye = isOrthographic ? vec3(0.,0.,1.) : -p.xyz;
    gl_Position = projectionMatrix * p;
  }
`

// The opening cuts both faces in eye coordinates. It stays independent of
// the direction of the moving guide and of the decorative iris.
const shellShader = `
  varying vec3 local, surface, toEye;
  varying vec3 eyePole;
  varying vec2 coord;
  uniform sampler2D paint;
  uniform vec3 pole;
  uniform float opening, alpha;
  uniform bool inside, hasIris, grid;
  void main() {
    vec3 dir = normalize(local);
    float distanceToEdge = length(cross(dir,pole))-opening;
    float band = max(fwidth(distanceToEdge), 0.00003);
    bool nearOpening = opening>0. && dot(dir,pole)>0.;
    if (nearOpening && distanceToEdge<0.) discard;
    vec3 n = normalize(surface);
    vec3 eye = normalize(toEye);
    float cosine = clamp(abs(dot(n,eye)),0.,1.);
    vec3 key = normalize(vec3(-.63,.86,.88));
    vec3 color = texture2D(paint,coord).rgb;
    float coverage = alpha;
    if (inside) {
      color *= vec3(.84,.55,.47)*(.74+.26*cosine);
      coverage *= .48+.52*pow(alpha,6.);
    } else {
      float shine = max(0.,dot(n,normalize(key+eye)));
      float glint = max(0.,dot(n,normalize(vec3(.68,.17,.71)+eye)));
      float fresnel = pow(1.-cosine,2.);
      color *= .56+.39*max(0.,dot(n,key));
      color += vec3(.08,.12,.16)*max(0.,-n.x-n.y);
      color += fresnel*vec3(.23,.38,.44);
      color += .066*pow(shine,22.)+.24*pow(shine,200.)+.15*pow(glint,260.);
      float iris = hasIris ? smoothstep(.86,.865,coord.y) : 0.;
      // Corneal reflections follow the camera. They do not displace the
      // surface or change the supplied dimensions of the sphere.
      vec3 ray = reflect(-eye,normalize(n-.36*normalize(eyePole)));
      float left = clamp(dot(ray,normalize(vec3(-.34,.3,.9))),0.,1.);
      float right = clamp(dot(ray,normalize(vec3(.84,.54,.14))),0.,1.);
      color += iris*vec3(.84,.97,1.)*(.18*pow(left,47.)+.98*pow(left,1380.)+
                                      .1*pow(right,35.)+.67*pow(right,920.));
      coverage = mix(alpha,1.-pow(1.-alpha,2.5),max(iris,fresnel));
    }
    vec2 repeatGrid = coord*vec2(24.,12.);
    vec2 lines = abs(fract(repeatGrid+.5)-.5)/max(fwidth(repeatGrid),vec2(.00001));
    if (grid) color=mix(color,vec3(.05,.44,.52),.68*(1.-smoothstep(.15,1.05,min(lines.x,lines.y))));
    if (nearOpening) color=mix(color,vec3(.25,.97,.9),1.-smoothstep(.45,1.6,distanceToEdge/band));
    gl_FragColor=vec4(color,coverage);
  }
`

// Strip lighting gives the two metal finishes distinct reflections. The cut
// applies to the guide alone, in its own circular cross section.
const metalShader = `
  varying vec3 local, surface, toEye;
  uniform vec3 tint;
  uniform vec2 cut;
  uniform bool guide;
  void main() {
    float side = dot(cut,local.xz);
    float width = max(fwidth(side),1.e-12);
    if (side>0.) discard;
    vec3 n=normalize(surface);
    vec3 eye=normalize(toEye);
    float brightness=clamp(dot(n,normalize(vec3(-.6,.7,.6))),0.,1.);
    float rim=1.-abs(dot(n,eye));
    vec3 mirror=reflect(-eye,n);
    float light=exp(-pow(abs(mirror.y-.32)*7.,2.)) + .6*exp(-pow(abs(mirror.y+.65)*11.,2.));
    vec3 color=tint*(.46+.46*brightness+.32*rim)+vec3(.74,.89,1.)*(.51*light+.11*rim);
    if (guide && length(cut)>.5) color=mix(color,vec3(.78,1.,.96),1.-smoothstep(.5,1.7,abs(side)/width));
    gl_FragColor=vec4(color,guide ? .76 : 1.);
  }
`

// Sweep a profile about local +Y. Adjacent edges have separate normals so
// sharp steps, annular ends and the bore all retain their exact boundaries.
function lathe(profile) {
  const points=[], normals=[], indices=[]
  const slices=80
  for (let i=1;i<profile.length;i++) {
    const [r,y]=profile[i-1], [s,z]=profile[i]
    const length=Math.hypot(s-r,z-y)
    if (length===0) continue
    for (let k=0;k<=slices;k++) {
      const a=k*2*Math.PI/slices, x=Math.cos(a), b=Math.sin(a)
      const j=points.length/3
      points.push(r*x,y,r*b,s*x,z,s*b)
      for (let m=0;m<2;m++) normals.push(x*(z-y)/length,(r-s)/length,b*(z-y)/length)
      if (k<slices) indices.push(j,j+1,j+3,j,j+3,j+2)
    }
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(points,3))
  geometry.setAttribute('normal',new Float32BufferAttribute(normals,3))
  geometry.setIndex(indices)
  return geometry
}

function metal(profile,tint,guide=false) {
  return new Mesh(lathe(profile),new ShaderMaterial({
    vertexShader,fragmentShader:metalShader,transparent:guide,side:guide?DoubleSide:FrontSide,
    uniforms:{tint:{value:V(tint)},guide:{value:guide},cut:{value:{x:0,y:0}}}
  }))
}

export class Globe {
  constructor(canvas) {
    const options={alpha:true,antialias:true,powerPreference:'low-power'}
    const context=canvas.getContext('webgl2',options)
    if (!context) throw Error('WebGL 2 is unavailable')
    this.renderer=new WebGLRenderer({canvas,context,...options})
    this.scene=new Scene()
    this.ortho=new OrthographicCamera()
    this.perspective=new PerspectiveCamera()
  }
  clear() {
    for (const mesh of this.scene.children) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    this.paint?.dispose()
    this.scene.clear()
    this.renderer.renderLists.dispose()
    this.renderer.clear()
    this.data=this.paint=this.guide=this.needle=this.shell=null
  }
  dispose() {
    this.clear()
    this.renderer.dispose()
  }
  load(scene) {
    this.clear()
    this.data=scene
    const {center,radius,aperture,iris,tool,guide}=scene
    this.paint=paint(!!iris)
    // Use the projected renderer's meridian for the optional degree grid.
    // The sphere's north pole is +Y and longitude zero lies along -X.
    const north=V(iris ?? [0,0,1])
    const base=Math.abs(north.y)<.95 ? up.clone() : new Vector3(1,0,0)
    const side=base.cross(north).normalize()
    const axes=new Matrix4().makeBasis(side.clone().negate(),north,north.clone().cross(side))
    this.shell=[]
    for (const inside of [true,false]) {
      const pole=V(aperture?.axis ?? [0,1,0])
      const geometry=new SphereGeometry(radius,160,96)
      const material=new ShaderMaterial({
        vertexShader,fragmentShader:shellShader,transparent:true,depthWrite:false,
        uniforms:{paint:{value:this.paint},inside:{value:inside},hasIris:{value:!!iris},
          pole:{value:pole},opening:{value:(aperture?.radius ?? 0)/radius},grid:{value:false},alpha:{value:1}}
      })
      if (inside) material.side=BackSide
      const mesh=new Mesh(geometry,material)
      mesh.position.fromArray(center)
      mesh.quaternion.setFromRotationMatrix(axes)
      pole.applyQuaternion(mesh.quaternion.clone().invert())
      mesh.renderOrder=inside ? -1 : 1
      this.shell.push(mesh)
      this.scene.add(mesh)
    }
    this.needle=[]
    let distance=0
    for (const {length,radius} of tool) {
      const start=distance
      distance+=length
      const finish=this.needle.length ? [.83,.92,1] : [1,.77,.31]
      const segment=metal([[0,start],[radius,start],[radius,distance],[0,distance]],finish)
      this.needle.push(segment)
      this.scene.add(segment)
    }
    if (guide) {
      const outside=[],bore=[]
      let y=guide.offset
      for (const {inner,outer,length} of guide.sections) {
        outside.push([outer,y],[outer,y+length])
        bore.push([inner,y],[inner,y+length])
        y+=length
      }
      this.guide=metal([...outside,...bore.reverse(),outside[0]],[.13,.96,.87],true)
      this.guide.position.fromArray(guide.start)
      this.scene.add(this.guide)
    }
    this.extent=radius+distance+(guide ? V(guide.start).distanceTo(V(center))+Math.abs(guide.offset)+guide.length : 0)
  }
  draw(view) {
    const {w,h,rotation,target,pan,scale,frame,distance}=view
    if (this.renderer.getContext().isContextLost()) throw Error('WebGL context lost')
    if (this.data!==view.data.scene) this.load(view.data.scene)
    const ratio=Math.min(devicePixelRatio || 1,2,Math.sqrt(6e6/(w*h)))
    const width=Math.max(1,Math.round(w*ratio)),height=Math.max(1,Math.round(h*ratio))
    const canvas=this.renderer.domElement
    if (canvas.width!==width || canvas.height!==height) this.renderer.setSize(width,height,false)

    // The frustum follows the same independent camera and off-centre pan as
    // the overlay. All distances are in the units of the current document.
    const span=this.extent+target.distanceTo(V(this.data.center))+target.distanceTo(V(frame.tip))
    const camera=distance>0 ? this.perspective : this.ortho
    if (distance>0) {
      camera.fov=2*Math.atan(h/(2*scale*distance))*180/Math.PI
      camera.near=distance*1e-4
      camera.far=distance+span*2
      camera.setViewOffset(w,h,-pan.x,-pan.y,w,h)
    } else {
      camera.left=(-w/2-pan.x)/scale
      camera.right=(w/2-pan.x)/scale
      camera.bottom=(-h/2+pan.y)/scale
      camera.top=(h/2+pan.y)/scale
      camera.near=0
      camera.far=span*4
      camera.updateProjectionMatrix()
    }
    camera.quaternion.copy(rotation).invert()
    const sight=new Vector3(0,0,1).applyQuaternion(camera.quaternion)
    camera.position.copy(target).addScaledVector(sight,distance>0 ? distance : span*2)
    for (const mesh of this.shell) {
      mesh.visible=view.opacity>0
      mesh.material.uniforms.alpha.value=view.opacity
      mesh.material.uniforms.grid.value=!!view.grid
    }
    const towardBase=V(frame.axis).negate()
    for (const segment of this.needle) {
      segment.position.fromArray(frame.tip)
      segment.quaternion.setFromUnitVectors(up,towardBase)
    }
    if (this.guide) {
      this.guide.visible=!!frame.guideAxis
      if (frame.guideAxis) {
        this.guide.quaternion.setFromUnitVectors(up,V(frame.guideAxis))
        const cut=this.guide.material.uniforms.cut.value
        cut.x=cut.y=0
        if (view.cut) {
          const face=distance>0 ? camera.position.clone().sub(this.guide.position) : sight
          face.applyQuaternion(this.guide.quaternion.clone().invert())
          const size=Math.hypot(face.x,face.z)
          cut.x=size ? face.x/size : 1
          cut.y=size ? face.z/size : 0
        }
      }
    }
    this.renderer.render(this.scene,camera)
  }
}
