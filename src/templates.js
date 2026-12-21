// Invented, unitless coordinates for learning the file format. No device model,
// control law or implied relationship between events and geometry is included.
export const example = {
  label: 'Illustration',
  scene:{
    unit:'u', center:[0,0,0], radius:1,
    iris:[0.68,0.05,0.73],
    guide:{start:[-0.934,0.85,0.432],axis:[0.7,-0.64,-0.32],inner:0.065,outer:0.117,length:0.49},
    tool:[{length:0.64,radius:0.025},{length:1.56,radius:0.051}],
  },
  frames:[
    {time:0,tip:[-1.12,1.02,0.52],axis:[0.70,-0.64,-0.32]},
    {time:1,tip:[-0.78,0.71,0.36],axis:[0.70,-0.64,-0.32]},
    {time:2.6,tip:[-0.24,0.22,0.11],axis:[0.70,-0.64,-0.32]},
    {time:4,tip:[0.21,-0.19,-0.09],axis:[0.70,-0.64,-0.32]},
    {time:5,tip:[0.11,-0.46,0.11],axis:[0.61,-0.77,-0.19]},
    {time:6,tip:[-0.13,-0.3,0.33],axis:[0.57,-0.82,-0.07]},
    {time:7,tip:[-0.25,0.06,0.28],axis:[0.65,-0.75,-0.14]},
    {time:8.5,tip:[-0.76,0.69,0.35],axis:[0.70,-0.64,-0.32]},
    {time:9.5,tip:[-1.12,1.02,0.52],axis:[0.70,-0.64,-0.32]}
  ],
  events:[
    {time:4,point:[0.21,-0.19,-0.09],title:'First marker',level:'info',
      detail:'Select a marker to seek to the supplied time. These values are illustrative.',
      requested:'x = 0.25 u',actual:'x = 0.21 u'},
    {time:5,point:[0.11,-0.46,0.11],title:'Second marker',level:'notice',
      detail:'The marker is supplied with the file. The viewer does not infer a collision.',
      requested:'y = −0.40 u',actual:'y = −0.46 u'}
  ]
}
export const templates = {
  'case.json':JSON.stringify(example,null,2),
  'kinematics.js':[
    '// Read already supplied world points. Replace this with your own mapping.',
    'export default {',
    "  role: 'kinematics',",
    '  prepare({data}) {',
    '    return {scene:data.scene, initial:{time:data.frames[0].time, q:[0]}}',
    '  },',
    '  pose(q, {data}) {',
    '    const {tip, axis} = data.frames[q[0]]',
    '    return {tip, axis}',
    '  }',
    '}'
  ].join('\n'),
  'insertion.js':[
    '// Copy the first part of an illustrative recording. The state is a row index.',
    'export default {',
    "  role:'insertion',",
    '  run({data}) {',
    '    const frames = data.frames.slice(0,5).map((f,i) => ({time:f.time, q:[i]}))',
    '    const events = data.events.filter(e => e.time <= frames.at(-1).time)',
    '    return {frames, events}',
    '  }',
    '}'
  ].join('\n'),
  'withdrawal.js':[
    '// Continue reading rows at the exact index reached by the first script.',
    'export default {',
    "  role:'withdrawal',",
    '  run({data,start}) {',
    '    const row = start.q[0]',
    '    const frames = data.frames.slice(row).map((f,i) => ({time:f.time, q:[row+i]}))',
    '    const events = data.events.filter(e => e.time > start.time)',
    '    return {frames, events}',
    '  }',
    '}'
  ].join('\n')
}
