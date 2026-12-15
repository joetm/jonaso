// Collaboration network on /research/network, drawn with force-graph.
//
// The layout is computed in one go before the first paint (warmupTicks), then
// zoomed and centred to fit the frame, on load and whenever the filter or the
// frame size changes. Fitting a small network spreads the people out but keeps
// dots and names at their normal size (see fit); zooming by hand scales both.
import ForceGraph from 'force-graph'
import { labelForce } from './labelForce.js'

type Person = { id: string; group: number } // group 1: me
type Edge = { source: string; target: string; val: number } // val: shared publications
// w, h: size of the dot with the name below it, in px
type Node = Person & { w: number; h: number; x: number; y: number }

const FONT = 'Arial, Helvetica, sans-serif'
const FONT_SIZE = 12
const DOT = 4 // radius
const MARGIN = 16 // px between the network and the frame

// bg as in src/pages/research/network.astro, dark: src/styles/dark.css
const COLORS = {
  light: { bg: '#fafafa', text: '#1b1c1d', dot: '#767676', self: '#1e70bf', link: 'rgba(0, 0, 0, 0.28)' },
  dark: { bg: '#222426', text: 'rgba(255, 255, 255, 0.92)', dot: '#a8a8a8', self: '#74b4f0', link: 'rgba(255, 255, 255, 0.32)' },
}

const frame = document.getElementById('network')!
const select = document.getElementById('mincollabs') as HTMLSelectElement
const data: { nodes: Person[]; edges: Edge[] } = JSON.parse(document.getElementById('network-data')!.textContent!)

const darkMode = window.matchMedia('(prefers-color-scheme: dark)')
let colors = COLORS.light
let nodes: Node[] = []
let unit = 1 // size of dots and names, in graph units per px
let needsFit = false

const isMe = (node: Person) => node.group === 1
const fontOf = (node: Person, size: number) => `${isMe(node) ? 'bold ' : ''}${size}px ${FONT}`

const measure = document.createElement('canvas').getContext('2d')!
function withSize(person: Person) {
  measure.font = fontOf(person, FONT_SIZE)
  return { ...person, w: measure.measureText(person.id).width + 8, h: 2 * DOT + FONT_SIZE + 6 } as Node
}

function drawNode(node: Node, ctx: CanvasRenderingContext2D) {
  const me = isMe(node)
  ctx.beginPath()
  ctx.arc(node.x, node.y, (me ? 1.5 : 1) * DOT * unit, 0, 2 * Math.PI)
  ctx.fillStyle = me ? colors.self : colors.dot
  ctx.fill()
  ctx.font = fontOf(node, FONT_SIZE * unit)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  const y = node.y + (DOT + 3) * unit
  // outline in the background colour, so names stand out from the links
  ctx.lineWidth = 3 * unit
  ctx.lineJoin = 'round'
  ctx.strokeStyle = colors.bg
  ctx.strokeText(node.id, node.x, y)
  ctx.fillStyle = me ? colors.self : colors.text
  ctx.fillText(node.id, node.x, y)
}

function drawHitArea(node: Node, color: string, ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = color
  ctx.fillRect(node.x - (node.w * unit) / 2, node.y - DOT * unit, node.w * unit, node.h * unit)
}

const graph = new ForceGraph<Node, { source: string | Node; target: string | Node; val: number }>(frame)
  .warmupTicks(300)
  .cooldownTicks(0)
  .linkWidth((link) => Math.sqrt(link.val))
  .nodeLabel(() => '')
  .nodeCanvasObject(drawNode)
  .nodePointerAreaPaint(drawHitArea)
  // also fires after dragging someone: leave the view alone then
  .onEngineStop(() => {
    if (needsFit) fit()
    needsFit = false
  })
graph.d3Force('charge')!.strength(-400)
graph.d3Force('link')!.distance(90)

function fit() {
  if (!nodes.length) return
  const xs = nodes.map((n) => n.x)
  const ys = nodes.map((n) => n.y)
  const labelW = Math.max(...nodes.map((n) => n.w))
  const labelH = nodes[0].h
  const rangeX = Math.max(...xs) - Math.min(...xs)
  const rangeY = Math.max(...ys) - Math.min(...ys)
  const w = graph.width() - 2 * MARGIN
  const h = graph.height() - 2 * MARGIN
  // room to spare: spread the dots, names keep their size
  let zoom = Math.min((w - labelW) / rangeX, (h - labelH) / rangeY)
  // too big for the frame: names have to shrink too
  if (zoom < 1) zoom = Math.min(1, w / (rangeX + labelW), h / (rangeY + labelH))
  unit = 1 / Math.max(1, zoom)
  const left = Math.min(...nodes.map((n) => n.x - (n.w * unit) / 2))
  const right = Math.max(...nodes.map((n) => n.x + (n.w * unit) / 2))
  const top = Math.min(...ys) - DOT * unit
  const bottom = Math.max(...ys) + (labelH - DOT) * unit
  graph.zoom(zoom)
  graph.centerAt((left + right) / 2, (top + bottom) / 2)
}

// Only people with a remaining link: the others would drift out of view.
// Copies, since force-graph writes positions into these objects.
function show(minCollabs: number) {
  const links = data.edges.filter((e) => e.val >= minCollabs).map((e) => ({ ...e }))
  const linked = new Set(links.flatMap((e) => [e.source, e.target]))
  nodes = data.nodes.filter((n) => linked.has(n.id)).map(withSize)
  needsFit = true
  graph.graphData({ nodes, links })
}

function applyColors() {
  colors = darkMode.matches ? COLORS.dark : COLORS.light
  graph.backgroundColor(colors.bg).linkColor(() => colors.link)
}

applyColors()
darkMode.addEventListener('change', applyColors)
select.addEventListener('change', () => show(Number(select.value)))

let started = false
new ResizeObserver(([entry]) => {
  const width = Math.floor(entry.contentRect.width)
  const height = Math.floor(entry.contentRect.height)
  if (!width || !height) return
  graph.width(width).height(height)
  if (started) {
    if (!needsFit) fit()
    return
  }
  // the layout takes the shape of the frame, so it has to wait for its size
  started = true
  graph.d3Force('label', labelForce(width / height))
  show(Number(select.value)) // browsers may restore an earlier choice
}).observe(frame)
