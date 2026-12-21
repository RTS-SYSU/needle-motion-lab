import {Vector3,Quaternion,Matrix4} from 'three'

// Camera axes are expressed in world coordinates. The camera rotation maps
// world vectors into screen space, where positive Z faces the observer.
const V = v => new Vector3(...v)
const deg = Math.PI/180
export function triad(front,up) {
  const z = front.clone().normalize()
  let x = up.clone().cross(z)
  if (x.lengthSq()<1e-12) x = V(Math.abs(z.y)<.9 ? [0,1,0] : [1,0,0]).cross(z)
  x.normalize()
  const y = z.clone().cross(x)
  return {x,y,z,rotation:new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,z)).invert()}
}

export function reference(scene) {
  const f = V(scene.iris ?? [0,0,1])
  const top = V(scene.aperture?.axis ?? [0,1,0])
  const axes = triad(f,top)
  // Use an oblique front view when both landmarks face the observer.
  // With a rear opening, frame the entry side instead of hiding the port.
  if (scene.aperture && scene.iris && top.dot(f)>0) {
    axes.home=anglesToRotation(axes,44,21,0)
  } else if (scene.aperture) {
    const before=triad(top,f)
    const after=triad(V([-.79,.54,.31]),V([.62,.1,.77]))
    axes.home=after.rotation.clone().invert().multiply(before.rotation).normalize()
  } else if (scene.guide) {
    axes.home=new Quaternion().setFromUnitVectors(V(scene.guide.axis),V([.74,-.55,-.4]).normalize())
  } else axes.home=axes.rotation.clone()
  return axes
}
export function anglesToRotation(axes,az,el,roll) {
  const a=az*deg, e=el*deg
  const flat=axes.z.clone().multiplyScalar(Math.cos(a)).addScaledVector(axes.x,Math.sin(a))
  const up=axes.y.clone().multiplyScalar(Math.cos(e)).addScaledVector(flat,-Math.sin(e))
  const back=flat.multiplyScalar(Math.cos(e)).addScaledVector(axes.y,Math.sin(e))
  return triad(back,up).rotation.premultiply(new Quaternion().setFromAxisAngle(V([0,0,1]),-roll*deg))
}
export function rotationToAngles(axes,rotation,meridian=0) {
  const inv=rotation.clone().invert()
  const back=V([0,0,1]).applyQuaternion(inv)
  const x=back.dot(axes.x), y=back.dot(axes.y), z=back.dot(axes.z)
  const az=Math.hypot(x,z)<1e-8 ? meridian : Math.atan2(x,z)/deg
  const el=Math.atan2(y,Math.hypot(x,z))/deg
  const local=V([1,0,0]).applyQuaternion(inv).applyQuaternion(anglesToRotation(axes,az,el,0))
  return [az,el,Math.atan2(local.y,local.x)/deg]
}

// Intersect a pointer ray with the near hemisphere, including after pan or
// zoom. At a miss, the caller can offer the ordinary reset gesture.
export function surfacePoint(view,x,y) {
  const {rotation,target,w,h,pan,distance,scale,center,radius}=view
  const inv=rotation.clone().invert()
  const plane=new Vector3((x-w/2-pan.x)/scale,(h/2+pan.y-y)/scale,0).applyQuaternion(inv).add(target)
  const z=V([0,0,1]).applyQuaternion(inv)
  const origin=distance ? target.clone().addScaledVector(z,distance) : plane.clone().addScaledVector(z,plane.distanceTo(center)+radius*2)
  const toward=plane.clone().sub(origin).normalize()
  const offset=origin.sub(center)
  const b=-offset.dot(toward), d=radius*radius-offset.clone().cross(toward).lengthSq()
  if (d<0 || b<0) return null
  return offset.addScaledVector(toward,b-Math.sqrt(d)).normalize()
}
