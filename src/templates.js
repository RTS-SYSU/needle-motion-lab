// Invented, unitless coordinates for learning the file format. No device model,
// control law or implied relationship between events and geometry is included.
export const example = {
  label: 'Illustration',
  scene:{
    unit:'u', center:[0,0,0], radius:1,
    // The opening sits on the front of the sphere, outside the iris.
    iris:[-0.34,0.94,-0.05],
    aperture:{axis:[-0.8,0.48,0.36],radius:0.045},
    guide:{
      // The three hub bands end at the pivot. Only the narrow tube
      // continues inward. The opening leaves room for the illustrated tilt.
      start:[-0.8,0.48,0.36],axis:[0.8,-0.48,-0.36],offset:-0.135,
      inner:0.029,outer:0.116,length:0.485,
      sections:[
        {length:0.045,outer:0.106},
        {length:0.064,outer:0.087},
        {length:0.026,outer:0.116},
        {length:0.35,outer:0.035}
      ]
    },
    tool:[{length:0.9,radius:0.009},{length:1.36,radius:0.023}],
  },
  // The two directions are independent fields in every recorded pose. Here
  // both turn about the opening, which stays fixed on the sphere.
  frames:[
    {time:0,tip:[-1.048,0.6288,0.4716],axis:[0.8,-0.48,-0.36],guideAxis:[0.8,-0.48,-0.36]},
    {time:1,tip:[-0.724,0.4344,0.3258],axis:[0.8,-0.48,-0.36],guideAxis:[0.8,-0.48,-0.36]},
    {time:2.6,tip:[-0.2384,0.14304,0.10728],axis:[0.8,-0.48,-0.36],guideAxis:[0.8,-0.48,-0.36]},
    {time:4,tip:[0.21,-0.126,-0.0945],axis:[0.8,-0.48,-0.36],guideAxis:[0.8,-0.48,-0.36]},
    {time:5,tip:[-0.09,-0.46,-0.0940993834],
      axis:[0.5623762376,-0.7445544554,-0.3596826799],guideAxis:[0.5623762376,-0.7445544554,-0.3596826799]},
    {time:6,tip:[-0.342,-0.583,-0.1441559778],
      axis:[0.3627722772,-0.841980198,-0.3993314676],guideAxis:[0.3627722772,-0.841980198,-0.3993314676]},
    {time:7,tip:[-0.03,-0.29,-0.2788319419],
      axis:[0.6099009901,-0.6099009901,-0.5060054985],guideAxis:[0.6099009901,-0.6099009901,-0.5060054985]},
    {time:8.5,tip:[-0.7310811881,0.4110811881,0.3028213787],
      axis:[0.6099009901,-0.6099009901,-0.5060054985],guideAxis:[0.6099009901,-0.6099009901,-0.5060054985]},
    {time:9.5,tip:[-0.9890693069,0.6690693069,0.5168617045],
      axis:[0.6099009901,-0.6099009901,-0.5060054985],guideAxis:[0.6099009901,-0.6099009901,-0.5060054985]}
  ],
  events:[
    {time:4,point:[0.21,-0.126,-0.0945],title:'First marker',level:'info',
      detail:'Select a marker to seek to the supplied time. These values are illustrative.',
      requested:'x = 0.25 u',actual:'x = 0.21 u'},
    {time:5,point:[-0.09,-0.46,-0.0940993834],title:'Second marker',level:'notice',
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
    '    const {tip, axis, guideAxis} = data.frames[q[0]]',
    '    return {tip, axis, guideAxis}',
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
