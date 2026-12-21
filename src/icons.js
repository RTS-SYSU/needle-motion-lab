// All icon paths are static. Imported text never becomes markup.
const paths = {
  camera:'m12 2 9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5v4',
  eye:'M2 12q10-16 20 0-10 16-20 0 M9 12a3 3 0 1 1 6 0 3 3 0 1 1-6 0',
  undo:'M9 5 3 11l6 6 M4 11h10q7 0 7 8',
  tune:'M3 7h4m5 0h9M3 17h10m5 0h3M7 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M13 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
  folder:'M3 19V5h7l2 3h9v11z M12 11v6 M9 14h6',
  clear:'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3 M12 14v3',
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  language:'M3 5h11 M8 3v2 M12 5q-2 8-9 11 M5 8q1 4 6 6 M12 21l5-13 5 13 M14 17h6',
  play:'M7 4v16l13-8Z',pause:'M7 5v14 M17 5v14',
  prev:'M6 5v14 M18 5 8 12l10 7Z',next:'M18 5v14 M6 5l10 7-10 7Z',
  home:'m3 8 9-5 9 5v9l-9 5-9-5z M3 8l9 5 9-5 M12 13v9 M12 3v4',
  focus:'M8 3H3v5 M16 3h5v5 M8 21H3v-5 M16 21h5v-5 M9 12a3 3 0 1 1 6 0 3 3 0 1 1-6 0',
  slice:'M10 3a9 9 0 0 0 0 18Z M15 3a9 9 0 0 1 0 18 M15 7l3-2 M15 12l6-4 M15 17l7-5 M16 21l4-3',
  expand:'M9 4H4v5 M15 4h5v5 M4 15v5h5 M20 15v5h-5',
  plus:'M5 12h14 M12 5v14',minus:'M5 12h14',close:'M5 5l14 14 M19 5 5 19',
  path:'M6 18C7 7 15 17 18 6 M3 18a2 2 0 1 1 4 0 2 2 0 1 1-4 0 M17 5a2 2 0 1 1 4 0 2 2 0 1 1-4 0',
  orbit:'M3 12a9 9 0 1 1 9 9 M5 8 3 12l-2-4 M8 12a4 4 0 1 1 8 0 4 4 0 1 1-8 0',
  download:'M12 3v12 M7 10l5 5 5-5 M4 15v5h16v-5',
  data:'M5 3h9l5 5v13H5z M14 3v5h5 M9 12h6 M9 16h4',
  kinematics:'m3 17 5-7 7 4 5-9 M3 17a2 2 0 1 1 0 4 2 2 0 1 1 0-4 M6 8a2 2 0 1 1 4 0 2 2 0 1 1-4 0 M13 15a2 2 0 1 1 4 0 2 2 0 1 1-4 0 M18 4a2 2 0 1 1 4 0 2 2 0 1 1-4 0',
  insertion:'M4 4l14 14 M11 18h7v-7 M15 21h6v-6',
  withdrawal:'M18 18 4 4 M11 4H4v7 M15 21h6v-6',
  check:'m4 12 5 5L20 6',arrow:'M9 6l6 6-6 6',
}
export function icon(name, el=document.createElement('i')) {
  el.dataset.i = name
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns,'svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  const path = document.createElementNS(ns, 'path')
  path.setAttribute('d', paths[name])
  svg.append(path)
  el.replaceChildren(svg)
  return el
}
