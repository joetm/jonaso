// Collaboration network on /research/network, drawn on a canvas.
//
// The layout is computed in one go before the first paint (see layout), then
// zoomed and centred to fit the frame, on load and whenever the filter or the
// frame size changes. Fitting a small network spreads the people out but keeps
// dots and names at their normal size (see fit); zooming by hand scales both.
import { drag } from 'd3-drag'
import { forceCenter, forceLink, forceManyBody, forceSimulation } from 'd3-force-3d'
import { select as d3Select } from 'd3-selection'
import { zoom as d3Zoom, zoomIdentity, zoomTransform } from 'd3-zoom'
import { labelForce } from './labelForce.js'

type Person = { id: string; group: number } // group 1: me
type Edge = { source: string; target: string; val: number } // val: shared publications
// w, h: size of the dot with the name below it, in px
type Node = Person & { w: number; h: number; x: number; y: number }
type Link = { source: Node; target: Node; val: number }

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
let links: Link[] = []
let width = 0
let height = 0
let unit = 1 // size of dots and names, in graph units per px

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

const canvas = document.createElement('canvas')
canvas.style.display = 'block'
const ctx = canvas.getContext('2d')!
frame.append(canvas)

function draw() {
  const { x, y, k } = zoomTransform(canvas)
  const ratio = window.devicePixelRatio
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = colors.bg
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.setTransform(ratio * k, 0, 0, ratio * k, ratio * x, ratio * y)
  ctx.strokeStyle = colors.link
  for (const { source, target, val } of links) {
    ctx.lineWidth = Math.sqrt(val) / k
    ctx.beginPath()
    ctx.moveTo(source.x, source.y)
    ctx.lineTo(target.x, target.y)
    ctx.stroke()
  }
  for (const node of nodes) drawNode(node, ctx)
}

// at most one drawing per frame
let frameId = 0
function redraw() {
  cancelAnimationFrame(frameId)
  frameId = requestAnimationFrame(draw)
}

// the person whose dot or name is at this point of the canvas, topmost first
function personAt(px: number, py: number) {
  const [x, y] = zoomTransform(canvas).invert([px, py])
  return nodes.findLast((n) => {
    const top = n.y - DOT * unit
    return Math.abs(x - n.x) <= (n.w * unit) / 2 && y >= top && y <= top + n.h * unit
  })
}

// Dragging moves one person, or else the view. The drag listeners have to be
// added first: they keep the event from zoom when they find someone.
const zoom = d3Zoom().scaleExtent([0.01, 1000]).on('zoom', redraw)
let grabbed = { x: 0, y: 0 } // from the pointer to the person, in graph units
const graphPoint = (event: { x: number; y: number }) => zoomTransform(canvas).invert([event.x, event.y])
d3Select(canvas)
  .call(
    drag()
      .container(canvas)
      // d3 adds the offset between pointer and subject to the event: none here
      .subject((event) => {
        const node = personAt(event.x, event.y)
        return node && { x: event.x, y: event.y, node }
      })
      .on('start', (event) => {
        const [x, y] = graphPoint(event)
        grabbed = { x: event.subject.node.x - x, y: event.subject.node.y - y }
        canvas.style.cursor = 'grabbing'
      })
      .on('drag', (event) => {
        const [x, y] = graphPoint(event)
        event.subject.node.x = x + grabbed.x
        event.subject.node.y = y + grabbed.y
        redraw()
      })
      .on('end', () => {
        canvas.style.cursor = ''
      }),
  )
  .call(zoom)
  .on('dblclick.zoom', null)

// Gives all nodes a position and points the links to their nodes.
function layout(edges: Edge[]) {
  forceSimulation(nodes, 2)
    .force('link', forceLink(edges).id((n: Node) => n.id).distance(90))
    .force('charge', forceManyBody().strength(-400))
    .force('center', forceCenter())
    // the layout takes the shape of the frame
    .force('label', labelForce(aspect))
    .stop()
    .tick(300)
  links = edges as unknown as Link[]
}

function fit() {
  if (!nodes.length) return
  const xs = nodes.map((n) => n.x)
  const ys = nodes.map((n) => n.y)
  const labelW = Math.max(...nodes.map((n) => n.w))
  const labelH = nodes[0].h
  const rangeX = Math.max(...xs) - Math.min(...xs)
  const rangeY = Math.max(...ys) - Math.min(...ys)
  const w = width - 2 * MARGIN
  const h = height - 2 * MARGIN
  // room to spare: spread the dots, names keep their size
  let scale = Math.min((w - labelW) / rangeX, (h - labelH) / rangeY)
  // too big for the frame: names have to shrink too
  if (scale < 1) scale = Math.min(1, w / (rangeX + labelW), h / (rangeY + labelH))
  unit = 1 / Math.max(1, scale)
  const left = Math.min(...nodes.map((n) => n.x - (n.w * unit) / 2))
  const right = Math.max(...nodes.map((n) => n.x + (n.w * unit) / 2))
  const top = Math.min(...ys) - DOT * unit
  const bottom = Math.max(...ys) + (labelH - DOT) * unit
  d3Select(canvas).call(
    zoom.transform,
    zoomIdentity.translate(width / 2, height / 2).scale(scale).translate(-(left + right) / 2, -(top + bottom) / 2),
  )
}

// Only people with a remaining link: the others would drift out of view.
// Copies, since the simulation writes into these objects.
function show(minCollabs: number) {
  const edges = data.edges.filter((e) => e.val >= minCollabs).map((e) => ({ ...e }))
  const linked = new Set(edges.flatMap((e) => [e.source, e.target]))
  nodes = data.nodes.filter((n) => linked.has(n.id)).map(withSize)
  layout(edges)
  fit()
  redraw() // in case the view hasn't changed
}

function applyColors() {
  colors = darkMode.matches ? COLORS.dark : COLORS.light
  redraw()
}

applyColors()
darkMode.addEventListener('change', applyColors)
select.addEventListener('change', () => show(Number(select.value)))

let aspect = 0 // of the frame when the page opened
new ResizeObserver(([entry]) => {
  width = Math.floor(entry.contentRect.width)
  height = Math.floor(entry.contentRect.height)
  if (!width || !height) return
  canvas.width = width * window.devicePixelRatio
  canvas.height = height * window.devicePixelRatio
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  if (aspect) {
    fit()
    redraw()
    return
  }
  // the layout has to wait for the size of the frame
  aspect = width / height
  show(Number(select.value)) // browsers may restore an earlier choice
}).observe(frame)
