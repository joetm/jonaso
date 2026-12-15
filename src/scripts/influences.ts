// Research influences page: legend filter and author sidebar. The markup is
// prerendered in src/pages/research/influences.astro; details, co-authors and
// keyword authors are fetched on demand.
import md5 from 'md5'
import { priocolors, roundInt, sortByKey } from '../common'

type Doc = { title: string; priority: number }
type Details = { docs?: Doc[]; keywords?: string[]; orcid?: string; affiliations?: string }

const DATA = 'https://raw.githubusercontent.com/joetm/jonaso/master/reading_list'
const colors: Record<string, string> = priocolors

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const legend = $('influences-legend')
const list = $('authors')
const reset = $<HTMLButtonElement>('reset-filter')
const sidebar = $('author-sidebar')
const coauthorToggle = $<HTMLInputElement>('show-coauthors')
const field = (name: string) => sidebar.querySelector<HTMLElement>(`[data-f="${name}"]`)!
const authors = [...list.querySelectorAll<HTMLElement>('a.label')]

const nameOf = (el: HTMLElement) => el.firstChild!.textContent!

function make(tag: string, className: string, text: string) {
  const el = document.createElement(tag)
  el.className = className
  el.textContent = text
  return el
}

const cache = new Map<string, unknown>()
async function load<T>(path: string): Promise<T> {
  if (!cache.has(path)) {
    const res = await fetch(`${DATA}/${path}.json`)
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
    cache.set(path, await res.json())
  }
  return cache.get(path) as T
}

// ---- legend filter ----

let selectedArea: string | null = null

function filterArea(area: string | null) {
  selectedArea = area
  for (const el of authors) el.style.display = area === null || el.dataset.a === area ? '' : 'none'
  for (const el of legend.querySelectorAll<HTMLElement>('.label')) {
    el.classList.toggle('selected', el.dataset.a === area)
  }
  reset.hidden = area === null
}

legend.addEventListener('click', (e) => {
  const area = (e.target as HTMLElement).closest<HTMLElement>('.label')?.dataset.a
  if (area !== undefined) filterArea(area === selectedArea ? null : area)
})
reset.addEventListener('click', () => filterArea(null))

// ---- highlighted authors ----

// The area colours need the `ra` class, so highlighting swaps it out.
function paint(el: HTMLElement, color: 'red' | 'black' | null) {
  el.classList.toggle('ra', !color && !!el.dataset.a)
  el.classList.toggle('red', color === 'red')
  el.classList.toggle('black', color === 'black' || (!color && !el.dataset.a))
}

let active: HTMLElement | null = null // author shown in the sidebar
let highlighted: HTMLElement[] = []
let request = 0 // drops responses that arrive after another click

// an author's id is the md5 of the name
let byId: Map<string, HTMLElement> | undefined

function highlight(ids: string[]) {
  byId ??= new Map(authors.map((el) => [md5(nameOf(el)), el]))
  for (const el of highlighted) paint(el, null)
  highlighted = ids.map((id) => byId!.get(id)).filter((el) => el !== undefined)
  for (const el of highlighted) paint(el, 'black')
  if (active) paint(active, 'red')
}

// Highlights the authors listed in `path`, or none
async function highlightFrom(path: string | null) {
  const current = ++request
  if (!path) return highlight([])
  try {
    const ids = await load<string[]>(path)
    if (current === request) highlight(ids)
  } catch (err) {
    console.error(err)
    if (current === request) highlight([])
  }
}

// ---- sidebar ----

const keywords = field('keywords')

function selectKeyword(label: HTMLElement | null) {
  for (const el of keywords.children) {
    el.classList.toggle('orange', el === label)
    el.classList.toggle('teal', el !== label)
  }
}

function close() {
  request++
  if (active) paint(active, null)
  active = null
  highlight([])
  sidebar.classList.remove('visible')
}

async function open(el: HTMLElement) {
  close()
  const current = request
  const name = nameOf(el)
  let details: Details
  try {
    details = await load<Details>(`influencers/${md5(name)}`)
  } catch (err) {
    console.error(err)
    return
  }
  if (current !== request) return

  const { docs = [], orcid = '', affiliations = '' } = details
  field('name').textContent = name
  field('area').textContent = el.dataset.a!.toUpperCase()
  field('areabox').style.display = el.dataset.a ? '' : 'none'
  field('orcid').textContent = orcid
  field('affiliations').replaceChildren(
    ...(affiliations ? affiliations.split(',').map((a) => make('div', '', a)) : [])
  )
  keywords.replaceChildren(...(details.keywords ?? []).map((kw) => make('span', 'ui teal mini label', kw)))
  // share of publications per priority, highest first
  field('ratio').replaceChildren(
    ...(docs.length ? Object.keys(colors).reverse() : []).map((prio) => {
      const n = docs.filter((doc) => String(doc.priority) === prio).length
      return make('span', `ui ${colors[prio]} label`, `${roundInt((n / docs.length) * 100)}%`)
    })
  )
  field('docs').replaceChildren(
    ...sortByKey([...docs], 'priority').map((doc: Doc) => {
      const li = make('li', 'abbrev', '')
      li.append(make('span', `ui ${colors[doc.priority]} circular label docprio`, String(doc.priority)), ` ${doc.title}`)
      return li
    })
  )
  coauthorToggle.checked = false
  sidebar.scrollTop = 0
  sidebar.classList.add('visible')
  active = el
  paint(el, 'red')
}

list.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('a.label')
  if (!el) return
  if (el === active) close()
  else open(el)
})

// tooltips are filled in on first hover, to keep them out of the HTML
list.addEventListener('pointerover', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('a.label')
  if (!el || el.title) return
  const [num, recency] = el.querySelector('.detail')!.textContent!.split(' | ')
  el.title = `${el.dataset.a ? `Research area: ${el.dataset.a}, ` : ''}${num} publications, recency factor ${recency}`
})

$('close-sidebar').addEventListener('click', close)

// a click outside closes the sidebar; clicks on authors are handled above
document.addEventListener('mousedown', (e) => {
  const target = e.target as HTMLElement
  if (active && !sidebar.contains(target) && !target.closest('#authors a.label')) close()
})

coauthorToggle.addEventListener('change', () => {
  selectKeyword(null)
  highlightFrom(coauthorToggle.checked && active ? `coauthors/${md5(nameOf(active))}` : null)
})

keywords.addEventListener('click', (e) => {
  const label = (e.target as HTMLElement).closest<HTMLElement>('.label')
  if (!label) return
  coauthorToggle.checked = false
  const deselect = label.classList.contains('orange')
  selectKeyword(deselect ? null : label)
  highlightFrom(deselect ? null : `keywordauthors/${md5(label.textContent!)}`)
})
