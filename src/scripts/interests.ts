// /research/interests: highlights a topic in the timeline (and its bar in the
// keyword chart) on hover, and drills down into keywords when a bar is clicked.
// Both charts are drawn at build time (components/charts).
import { niceTicks } from '../components/charts/ticks.js'

type Keyword = { id: string; name: string; num: number }
type Level = { label: string; rows: Element[]; ticks: Element[] }

const SOURCE = 'https://raw.githubusercontent.com/joetm/jonaso/master/reading_list'
const MAX_LEVEL = 3 // there is no data below

const timeline = document.getElementById('timeline')!
const chart = document.getElementById('keywords')!
const nav = chart.querySelector<HTMLElement>('.kw-nav')!
const path = chart.querySelector('.kw-path')!
const grid = chart.querySelector('.kw-grid')!
const rows = chart.querySelector('.kw-rows')!

const levels: Level[] = [{ label: '', rows: [...rows.children], ticks: [...grid.children] }]
const barOf = (row: Element) => row.querySelector<HTMLButtonElement>('.kw-bar')!
const nameOf = (row: Element) => row.querySelector('.kw-name')!.textContent!

// --- timeline ---
for (const el of timeline.querySelectorAll<HTMLElement>('[data-key]')) {
  const key = el.dataset.key!
  const same = timeline.querySelectorAll(`[data-key="${key}"]`)
  const name = timeline.querySelector<HTMLElement>(`.tl-item[data-key="${key}"]`)!.dataset.name
  const bar = levels[0].rows.filter((row) => nameOf(row) === name).map(barOf)
  const highlight = (on: boolean) => [...same, ...bar].forEach((e) => e.classList.toggle('highlighted', on))
  el.addEventListener('mouseenter', () => highlight(true))
  el.addEventListener('mouseleave', () => highlight(false))
}

// --- keywords ---
function makeLevel(label: string, keywords: Keyword[]): Level {
  const ticks = niceTicks(Math.max(1, ...keywords.map((k) => k.num)))
  const top = ticks[ticks.length - 1]
  return {
    label,
    ticks: ticks.map((t) => {
      const tick = levels[0].ticks[0].cloneNode(true) as HTMLElement
      tick.style.left = `${(t / top) * 100}%`
      tick.querySelector('span')!.textContent = String(t)
      return tick
    }),
    rows: keywords.map((k) => {
      const row = levels[0].rows[0].cloneNode(true) as Element
      row.querySelector('.kw-name')!.textContent = k.name
      const bar = barOf(row)
      bar.classList.remove('highlighted')
      bar.dataset.id = k.id
      bar.disabled = levels.length + 1 >= MAX_LEVEL
      bar.setAttribute('aria-label', `${k.name}: ${k.num}`)
      bar.style.width = `${(k.num / top) * 100}%`
      bar.querySelector('span')!.textContent = String(k.num)
      return row
    }),
  }
}

function show() {
  const level = levels[levels.length - 1]
  grid.replaceChildren(...level.ticks)
  rows.replaceChildren(...level.rows)
  path.textContent = levels.slice(1).map((l) => l.label).join(' > ')
  nav.hidden = levels.length === 1
  chart.classList.toggle('zoomed', levels.length > 1)
}

rows.addEventListener('click', async (e) => {
  const bar = (e.target as Element).closest<HTMLButtonElement>('.kw-bar')
  if (!bar || bar.disabled) return
  const depth = levels.length
  try {
    const res = await fetch(`${SOURCE}/level${depth + 1}/${bar.dataset.id}.json`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const keywords: Keyword[] = await res.json()
    // another click was faster
    if (levels.length !== depth || !bar.isConnected) return
    levels.push(makeLevel(nameOf(bar.closest('.kw-row')!), keywords.filter((k) => k.num > 0)))
    show()
  } catch (error) {
    console.error('Could not load the keywords:', error)
  }
})

nav.querySelector('button')!.addEventListener('click', () => {
  if (levels.length > 1) levels.pop()
  show()
})
