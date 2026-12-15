// Shapes for the thumbnails on /research, computed at build time from the same
// data as the pages they link to. Colours are set in research.astro.
import { forceCollide, forceLink, forceManyBody, forceSimulation } from 'd3-force-3d' // comes with force-graph
import { labelForce } from '../../scripts/labelForce.js'
import timeline from '../../../reading_list/topkeyword-timeline.json'
import keywords from '../../../reading_list/keywords.json'
import { nodes as people, edges } from './network-data'
import { graphDocs } from './reading-data'
import { influencer } from './influences-data'

const round = n => Math.round(n * 10) / 10

// viewBox around circles { x, y, r }
function viewBox(circles, pad) {
  const left = Math.min(...circles.map(c => c.x - c.r)) - pad
  const top = Math.min(...circles.map(c => c.y - c.r)) - pad
  const right = Math.max(...circles.map(c => c.x + c.r)) + pad
  const bottom = Math.max(...circles.map(c => c.y + c.r)) + pad
  return [left, top, right - left, bottom - top].map(round).join(' ')
}

// collaboration network: dots, all links as one path
export const network = (() => {
  const nodes = people.map(p => ({ id: p.id, me: p.group === 1, r: p.group === 1 ? 7 : 4, w: 16, h: 16 }))
  const links = edges.map(e => ({ ...e }))
  forceSimulation(nodes, 2)
    .force('link', forceLink(links).id(n => n.id).distance(50))
    .force('charge', forceManyBody().strength(-120))
    .force('label', labelForce(2.4))
    .stop()
    .tick(300)
  return {
    viewBox: viewBox(nodes, 6),
    dots: nodes.map(n => ({ x: round(n.x), y: round(n.y), r: n.r, me: n.me })),
    links: links.map(l => `M${round(l.source.x)} ${round(l.source.y)}L${round(l.target.x)} ${round(l.target.y)}`).join(''),
  }
})()

// interests over time: one path per topic in a 100 x 100 box
export const interests = (() => {
  const data = timeline.data.filter(o => o.t > 1483221600)
  const keys = Object.keys(timeline.legend)
  const t0 = data[0].t
  const t1 = data[data.length - 1].t
  const max = Math.max(...data.flatMap(o => keys.map(k => Number(o[k]) || 0)))
  return keys.map(key => {
    let d = ''
    let pen = 'M'
    for (const o of data) {
      if (o[key] == null) { pen = 'M'; continue }
      d += `${pen}${round((o.t - t0) / (t1 - t0) * 100)} ${round(100 - o[key] / max * 100)}`
      pen = 'L'
    }
    return { key, d }
  })
})()

// Names on the influences thumbnail, most-read first. Two versions: research.astro
// shows influencesMixed; to go back to the original, import influencesTop there.
const authors = influencer.filter(a => a.name !== 'Jonas Oppenlaender')
const THUMB_NAMES = 42 // more than fit, the rest is cut off

// the most-read researchers of any area
export const influencesTop = authors.slice(0, THUMB_NAMES)

// taking turns between these areas
const AREAS = ['nlp', 'ml/ai', 'creativity']
export const influencesMixed = (() => {
  const byArea = AREAS.map(area => authors.filter(a => a.area === area))
  return Array.from({ length: THUMB_NAMES }, (_, i) => byArea[i % AREAS.length][Math.floor(i / AREAS.length)]).filter(Boolean)
})()

// papers read per day, in percent
export const reading = (() => {
  const day = g => Math.round((g.day - graphDocs[0].day) / 86400000)
  const n = day(graphDocs[graphDocs.length - 1]) + 1
  const max = Math.max(...graphDocs.map(g => g.num))
  return graphDocs.map(g => ({ x: round(day(g) / n * 100), w: round(80 / n), h: round(g.num / max * 100) }))
})()

// ontology: the biggest topics as packed circles, like on the ontology page
export const ontology = (() => {
  const top = [...keywords].sort((a, b) => b.num - a.num).slice(0, 45)
  const circles = top.map((k, i) => ({ name: k.name, r: Math.sqrt(k.num) * 1.6, w: 0, h: 0, x: 12 * Math.sqrt(i) * Math.cos(i * 2.4), y: 12 * Math.sqrt(i) * Math.sin(i * 2.4) }))
  forceSimulation(circles, 2)
    .force('collide', forceCollide(c => c.r + 1.5).iterations(4))
    .force('pull', labelForce(2, 0.12))
    .stop()
    .tick(300)
  return {
    viewBox: viewBox(circles, 4),
    circles: circles.map(c => ({
      x: round(c.x), y: round(c.y), r: round(c.r),
      label: c.name.length * 9 < 1.8 * c.r ? c.name : null,
    })),
  }
})()
