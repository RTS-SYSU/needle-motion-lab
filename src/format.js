// Treat recordings and worker output as untrusted. Copy only display fields.
// Distances use one scene unit. Orientations are normalized for drawing only.
export const MAX_CASE = 16 * 1024 * 1024
export const MAX_SCRIPT = 1024 * 1024
export const roles = ['data', 'kinematics', 'insertion', 'withdrawal']
function requireValue(ok, name) {
  if (!ok) throw Error('Invalid ' + name + '.')
}
function object(value, name) {
  requireValue(value && typeof value === 'object' && !Array.isArray(value), name)
  return value
}
function number(value, name) {
  requireValue(Number.isFinite(value) && Math.abs(value) <= 1e12, name)
  return value
}
function positive(value, name) {
  requireValue(number(value, name) >= 1e-9, name)
  return value
}
function vector(v, name) {
  requireValue(Array.isArray(v) && v.length === 3, name)
  return v.map(x => number(x, name))
}
function unit(v, name) {
  const a = vector(v, name)
  const length = positive(Math.hypot(...a), name)
  return a.map(x => x / length)
}
export function text(value, limit = 120) {
  if (value == null) return ''
  requireValue(typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value)), 'text')
  return String(value).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').slice(0, limit)
}
export function readCases(raw) {
  let doc
  try { doc = JSON.parse(raw) } catch { throw Error('Invalid JSON.') }
  const rows = Array.isArray(doc) ? doc : object(doc, 'case file').cases ?? [doc]
  requireValue(Array.isArray(rows) && rows.length > 0 && rows.length <= 1000, 'case count (1–1000)')
  return rows.map((row, index) => {
    object(row, 'case')
    const label = text(row.label ?? row.name ?? row.id, 80)
    const id = text(row.execution_id, 100)
    return {search:(label+' '+id).toLowerCase(),name:[label,id.slice(0,12)].filter(Boolean).join(' · ') || '#' + (index+1), playable:Array.isArray(row.frames) && !!row.scene}
  })
}
// Optional explanations contain plain text only. A reading can link to an
// existing sample, never add a time, an event or a command to the recording.
function readExplanation(value, frames) {
  if (value==null) return null
  object(value,'case explanation')
  const copy=lang=>{
    const page=object(value[lang],'explanation language')
    return {title:text(page.title,160),summary:text(page.summary,600),why:text(page.why,1200)}
  }
  const sample=value.sample
  if (sample!=null) requireValue(frames.some(f=>f.time===sample),'inspection sample')
  return {zh:copy('zh'),en:copy('en'),sample}
}

export function normalize(raw) {
  const result = object(raw, 'result')
  const source = object(result.scene, 'scene')
  const scene = {
    center:vector(source.center,'scene center'), radius:positive(source.radius,'scene radius'),
    unit:text(source.unit ?? 'u', 10), iris:source.iris ? unit(source.iris, 'iris axis') : null,
    gapLabel:text(source.gapLabel, 24), tool:[], guide:null, aperture:null, sites:[],
  }
  // A port is fixed on the sphere even when the instrument and guide tilt.
  if (source.aperture != null) {
    const port=object(source.aperture,'port')
    const radius=positive(port.radius,'port radius')
    requireValue(radius < scene.radius,'port radius')
    scene.aperture = {axis:unit(port.axis,'port direction'),radius}
  }
  if (source.sites != null) {
    requireValue(Array.isArray(source.sites) && source.sites.length<=100,'site count')
    scene.sites=source.sites.map(p=>vector(p,'site'))
  }
  if (source.guide != null) {
    const g = source.guide
    scene.guide = {
      start:vector(g.start,'guide start'), axis:unit(g.axis,'guide axis'),
      inner:positive(g.inner,'guide inner radius'), outer:positive(g.outer,'guide outer radius'),
      length:positive(g.length,'guide length'), offset:number(g.offset ?? 0,'guide offset'),
      sections:[]
    }
    requireValue(g.inner < g.outer, 'guide radii')
    if (g.axisLimit != null) scene.guide.axisLimit = positive(g.axisLimit, 'axis distance limit')
    const sections = g.sections ?? [g]
    requireValue(Array.isArray(sections) && sections.length && sections.length <= 24, 'guide sections')
    scene.guide.sections=sections.map(s => {
      const outer=positive(s.outer, 'section radius')
      const inner=positive(s.inner ?? g.inner, 'section opening')
      requireValue(outer>inner, 'section thickness')
      const length=number(s.length,'section length')
      requireValue(length>=0,'section length')
      return {length,inner,outer}
    })
    const total = scene.guide.sections.reduce((v,s)=>v+s.length,0)
    requireValue(Math.abs(total-g.length) <= 1e-9*g.length,'guide length sum')
  }
  if (source.tool != null) {
    requireValue(Array.isArray(source.tool) && source.tool.length <= 24, 'tool profile')
    scene.tool = source.tool.map(s => ({length:positive(s.length,'tool length'), radius:positive(s.radius,'tool radius')}))
  }
  requireValue(Array.isArray(result.frames) && result.frames.length >= 1 && result.frames.length <= 30000, 'sample count (1–30000)')
  let prev = -1
  const frames = result.frames.map((f, i) => {
    object(f, 'sample')
    const time = number(f.time,'sample time')
    requireValue(time >= 0 && time > prev, 'time order at sample ' + (i+1))
    prev = time
    const frame = {
      time, tip:vector(f.tip,'tip'), axis:unit(f.axis,'axis'),
      guideAxis:f.guideAxis === null ? null : f.guideAxis != null ? unit(f.guideAxis,'guide axis') : scene.guide?.axis,
      phase:text(f.phase, 70), gap:f.gap == null ? null : number(f.gap,'gap')
    }
    if (f.site != null) {
      requireValue(Number.isInteger(f.site) && f.site>=1 && f.site<=scene.sites.length,'site index')
      frame.site=f.site
    }
    if (f.axisPeak===true && scene.guide?.axisLimit) frame.axisPeak=true
    if (scene.guide?.axisLimit && f.turn!=null) {
      requireValue(Array.isArray(f.turn) && f.turn.length===2,'turn window')
      const [a,b]=f.turn.map(n=>number(n,'turn time'))
      requireValue(a>=result.frames[0].time && a<=time && time<=b && b>a && b<=result.frames.at(-1)?.time,'turn window')
      frame.turn=[a,b]
    }
    return frame
  })
  const start = frames[0].time, end = frames.at(-1).time
  const list = result.events ?? []
  requireValue(Array.isArray(list) && list.length <= 1000, 'event count (0–1000)')
  const events = list.map(item => {
    object(item, 'event')
    const time = number(item.time, 'event time')
    requireValue(time >= start && time <= end, 'event timestamp outside motion')
    const alt=item.translation
    return {
      time, point:item.point == null ? null : vector(item.point,'event point'),
      title:text(item.title || item.code || 'Event', 100), code:text(item.code, 70),
      translation:['zh','en'].includes(alt?.language) ?
        {language:alt.language,title:text(alt.title,100),detail:text(alt.detail,900)} : null,
      view:['home','focus','section'].includes(item.view) ? item.view : null,
      axisCheck:item.axisCheck===true && Boolean(scene.guide?.axisLimit),
      detail:text(item.detail, 900), requested:text(item.requested, 150), actual:text(item.actual, 150),
      level:['alert','notice','info'].includes(item.level) ? item.level : 'notice',
    }
  }).sort((a,b) => a.time - b.time)
  const chapters = result.chapters ?? []
  requireValue(Array.isArray(chapters) && chapters.length <= 300, 'chapter count')
  const labels = chapters.map(c => {
    const time = number(c.time,'chapter time')
    requireValue(time >= start && time <= end, 'chapter time')
    return {time,name:text(c.name,60)}
  })
  return {scene, frames, events, chapters:labels, start, end, reading:readExplanation(result.reading,frames),
    status:text(result.status, 200), note:text(result.note, 650),
    evidence:text(result.evidence, 350), comparison:text(result.comparison,350)}
}

// A display measurement on the infinite line through a normalized pose.
// A positive projection is ahead of the tip. It is not a contact point.
export function axisDistance(guide, frame) {
  const {tip,axis}=frame
  const ahead=axis.reduce((s,v,i)=>s+v*(guide.start[i]-tip[i]),0)
  const foot=tip.map((v,i)=>v+ahead*axis[i])
  return {foot,ahead,value:Math.hypot(...foot.map((v,i)=>v-guide.start[i]))}
}

// Step controls and event jumps always select supplied samples when available.
// Smooth playback only interpolates display coordinates, never contact tests.
export function locate(frames, time) {
  let low = 0, high = frames.length
  while (low < high) {
    const mid = (low + high) >> 1
    if (frames[mid].time <= time) low = mid + 1
    else high = mid
  }
  return Math.max(0, low - 1)
}
export function sample(frames, time) {
  const index = locate(frames, time), a = frames[index], b = frames[index+1]
  if (time <= a.time || !b) return a
  const weight = (time - a.time) / (b.time - a.time)
  const mix = (v, w) => v.map((x, i) => x + weight * (w[i] - x))
  const direction = (v,w) => {
    if (!v || !w) return v
    const u = mix(v,w), n = Math.hypot(...u)
    return n < 1e-8 ? v : u.map(x => x / n)
  }
  return {time, phase:a.phase, site:a.site, gap:null, interpolated:true,
    tip:mix(a.tip,b.tip), axis:direction(a.axis,b.axis), guideAxis:direction(a.guideAxis,b.guideAxis)}
}
