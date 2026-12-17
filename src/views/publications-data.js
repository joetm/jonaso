// Build-time shaping of the publication data (was fetched + processed
// client-side in the old Gatsby page).
import { references as refsRaw, referencesType as refDetailRaw, referencesDetail as bibEntries } from "../data/build-data"
import { bibEntries as bibtexEntries } from "../data/bibtex.js"
import citationsRaw from "../../scripts/stat_aggregator/publications-citations.json"
import selectedKeys from "../data/selected-publications.json"
import { iconSvg } from "../components/Icon.jsx"

// bibtex2html renders a bib `note` as its own line ("\nHonorable mention.\n").
// Award notes become a highlighted badge: trophy + award name in title case
// ("Honorable mention" -> "🏆 Honorable Mention").
const AWARD_RE = /\n((?:Honou?rable mention|Best [^\n]*?(?:paper|award))[^\n]*?)\.?(?=\n)/gi
const titleCase = s => s.replace(/\b([a-z])/g, c => c.toUpperCase())
function markAwards(html) {
  return html.replace(AWARD_RE, (_, award) =>
    `\n<span class="pub-award"><span aria-hidden="true">🏆</span> ${titleCase(award)}</span>`)
}

const COPY = iconSvg('copy outline', 'fitted')
const CHECK = iconSvg('check', 'fitted')
const PDF = iconSvg('file pdf outline', 'fitted')
const escapeAttr = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

// The [ bib | DOI | ... ] links that bibtex2html writes, reworked:
// - "bib" points to the paper's own BibTeX file (/bib/<key>.bib) instead of
//   an anchor in the all-publications HTML, followed by a copy button
//   (wired up by src/scripts/bib-copy.ts);
// - the "DOI" link becomes a DOI badge after the list.
function reworkLinks(html) {
  const m = html.match(/<a href="publications_bib\.html#([^"]+)">bib<\/a>/)
  if (!m) return html
  const entry = bibtexEntries.get(m[1])
  if (!entry) throw new Error(`publications.bib: no entry with key "${m[1]}" for /bib/ link`)

  html = html.replace(m[0],
    `<a href="${entry.href}" title="BibTeX entry">bib</a>` +
    `\u00a0<button type="button" class="bib-copy" data-bib="${entry.href}" title="Copy BibTeX" aria-label="Copy BibTeX">` +
    `<span class="bib-copy-idle">${COPY}</span><span class="bib-copy-done" hidden>${CHECK}</span></button>`)

  // the DOI link, with its separator, out of the list
  const doiLink = /<a href="https:\/\/doi\.org\/([^"]+)">DOI<\/a>/
  const d = html.match(doiLink)
  const doi = entry.doi || (d && d[1])
  if (d) {
    html = html.replace(new RegExp(doiLink.source + '\u00a0\\| \n'), '')  // not last
               .replace(new RegExp('\u00a0\\| \n' + doiLink.source), '') // last
  }
  if (doi) {
    const badge = `<a class="doi-badge" href="https://doi.org/${escapeAttr(doi)}" title="DOI: ${escapeAttr(doi)}">` +
      `<span class="doi-label">DOI</span><span class="doi-value">${doi.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</span></a>`
    html = html.replace(/\u00a0\](\s*)$/, `\u00a0]$1 ${badge}`)
  }
  return html
}

// bibtex2html's ".pdf" links move to the front of the [ ... ] list (before
// "bib"), and their text becomes "pdf" followed by a PDF icon (inside the
// link, so the icon is clickable too).
const SEP = '\u00a0| \n'
function reworkPdfLinks(html) {
  const pdfs = []
  html = html.replace(/\u00a0\| \n<a href="([^"]+)">\.pdf<\/a>/g, (_, href) => {
    pdfs.push(`<a href="${href}" title="PDF">pdf\u00a0${PDF}</a>`)
    return ''
  })
  if (!pdfs.length) return html
  const bib = '<a href="publications_bib.html#'
  if (!html.includes(bib)) throw new Error('publication entry has a .pdf link but no bib link to put it before')
  return html.replace(bib, () => pdfs.map(a => a + SEP).join('') + bib)
}

// Everything an entry from bibtex2html goes through before display.
const decorate = html => reworkLinks(reworkPdfLinks(markAwards(html)))

// Shared display tweaks for a formatted entry: bold own name, en dash.
export function emphasize(html) {
  return html
    .replace('Jonas Oppenlaender', '<strong>Jonas Oppenlaender</strong>')
    .replace('Jonas Oppenländer', '<strong>Jonas Oppenländer</strong>')
    .replace('--', '–')
}

/**
 * Group publications by year
 * @param {Array} pubList - List of publications
 * @returns {Object} categorizedList - Categorized list of publications
 */
function categorizeListPerYear(pubList) {
    if (!pubList) {
        return {}
    }
    const annotatedList = pubList.map(text => {
        const yRegex = /20\d\d/
        const found = text.match(yRegex) || ['forthcoming']
        return {__html: decorate(text), year: found[0] || 'forthcoming'}
    })
    const categorizedList = {}
    annotatedList.forEach(obj => {
      if (categorizedList[obj.year]) { categorizedList[obj.year].push(obj) } else { categorizedList[obj.year] = [obj] }
    })
    return categorizedList
}

export const references = categorizeListPerYear(refsRaw)

export const referencesDetail = (() => {
  const refDetail = JSON.parse(JSON.stringify(refDetailRaw))
  // replace link to bib
  for (const key of Object.keys(refDetail)) {
    refDetail[key] = refDetail[key].map(obj => {
      obj.title = decorate(obj.title)
      return obj
    })
  }
  return refDetail
})()

export const citations = citationsRaw

// Scholar titles -> bib keys -> the formatted bibtex2html entries, so the
// citations list renders the same entries as the year/type lists.
const normTitle = t => t.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\\[a-zA-Z]+|[{}]/g, '').replace(/[\s\u00a0]*\u2026$/, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '')

function findBibKey({title, year}) {
  const t = normTitle(title)
  const entries = bibEntries.map(e => ({key: e.ID, year: e.year, t: normTitle(e.title || '')}))
  let hits = entries.filter(e => e.t === t)
  if (!hits.length) hits = entries.filter(e => e.t.startsWith(t) || (e.t.length > 20 && t.startsWith(e.t)))
  if (hits.length > 1) hits = hits.filter(e => e.year === year)
  return hits.length === 1 ? hits[0].key : null
}

const escapeHtml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function citedEntry(c) {
  const count = parseInt(c.citations, 10) || 0
  const key = findBibKey(c)
  const raw = key && refsRaw.find(r => r.includes(`publications_bib.html#${key}"`))
  const citedBy = `<strong>Cited by ${count}.</strong>`
  let html
  if (raw) {
    html = decorate(raw)
    // before the [ bib | DOI | ... ] links
    const links = html.lastIndexOf('\n[\u00a0')
    html = links === -1 ? `${html} ${citedBy}` : `${html.slice(0, links)}\n${citedBy}${html.slice(links)}`
  } else {
    // not in the .bib (yet): Scholar's title and year
    const title = escapeHtml(c.title.trim())
    html = `${title}${/[.?!\u2026]$/.test(title) ? '' : '.'} ${escapeHtml(c.year || '')}. ${citedBy}`
  }
  return {__html: html, count}
}

const CITATION_GROUPS = [
  {min: 500, label: '500+ citations'},
  {min: 100, label: '100+ citations'},
  {min: 30, label: '30+ citations'},
  {min: 10, label: '10+ citations'},
  {min: 0, label: 'Fewer than 10 citations'},
]

export const citationGroups = (() => {
  const entries = citationsRaw.map(citedEntry).sort((a, b) => b.count - a.count)
  return CITATION_GROUPS
    .map(({min, label}, i) => ({
      label,
      entries: entries.filter(e => e.count >= min && (i === 0 || e.count < CITATION_GROUPS[i - 1].min)),
    }))
    .filter(g => g.entries.length)
})()

export const graphdata = (() => {
  const refsByYear = []
  let maxRefsByYear = 0
  for (let y in references) {
    const c = references[y].length
    refsByYear.push({year: y, num: c})
    if (c > maxRefsByYear) {
      maxRefsByYear = c
    }
  }
  maxRefsByYear = maxRefsByYear + 2
  const tickArray = []
  for (let i = 0; i <= maxRefsByYear; i+=2) {
    tickArray.push(i)
  }
  return {refsByYear, tickArray}
})()

// Homepage "Selected publications": bib keys in src/data/selected-publications.json,
// shown in that order as thumbnail cards (static/img/thumbs/, see
// scripts/pre-build/extract_thumbs.py) with title, venue/year and award only.
// A key that no longer matches a bib entry fails the build; a missing
// thumbnail falls back to a text-only card.
const thumbGlob = import.meta.glob("../../static/img/thumbs/manifest.json", { eager: true, import: "default" })
const thumbByKey = new Map((Object.values(thumbGlob)[0] || []).map(t => [t.id, t]))
const AWARD_NOTE = /^(Honou?rable mention|Best .*?(?:paper|award)).*$/i

export const selectedPublications = selectedKeys.map(key => {
  const entry = bibtexEntries.get(key)
  if (!entry) throw new Error(`selected-publications.json: no publication with bib key "${key}"`)
  const f = entry.fields
  const venue = f.series || f.journal || (f.archiveprefix === 'arXiv' ? 'arXiv' : 'Preprint')
  // a series like "CHI '26" already carries the year
  const meta = /'\d\d\b/.test(venue) ? venue : `${venue} ${f.year || ''}`.trim()
  const award = f.note && AWARD_NOTE.test(f.note) ? titleCase(f.note.replace(/\.$/, '')) : null
  const href = (entry.doi && `https://doi.org/${entry.doi}`) || f.url || f.pdf || '/publications/'
  const t = thumbByKey.get(key)
  return {key, title: f.title, meta, award, href, thumb: t ? `/img/thumbs/${t.file}` : null}
})
