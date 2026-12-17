// Stand-alone BibTeX entries, one per publication, built from the .bib at
// build time. Served at /bib/<slug>.bib (src/pages/bib/[slug].bib.js) and
// linked from each publication entry, with a copy-to-clipboard button
// (src/scripts/bib-copy.ts).
//
// Reads the .bib copy that `make publications-data` puts next to the other
// generated publication data, so the entries always match the rendered list.
//
// The .bib carries site-internal fields (category, JUFO level, docentship
// flag, ...) that are stripped from the public entries.
import bibRaw from '../../static/static/publications.bib?raw'

// Fields used by the site/CV pipeline only, not part of a citation.
const PRIVATE_FIELDS = new Set([
  'howpublished', // used as the publication category, not BibTeX's meaning
  'jufo',
  'docentship',
  'acceptancerate',
  'pdf',
  'website',
  'repo',
  'researchgate',
  'preprint',
])

// Bib keys may contain characters that don't belong in a file name
// ("10.1145/3641023", "doi:10.1080/...", "Oppenlaender:2019:DRA:...").
export const bibSlug = key => key.replace(/[^A-Za-z0-9._-]+/g, '-')

// Index of the brace/quote that closes the one opening at `start`.
function closing(s, start) {
  const open = s[start]
  if (open === '"') {
    let depth = 0
    for (let i = start + 1; i < s.length; i++) {
      if (s[i] === '{') depth++
      else if (s[i] === '}') depth--
      else if (s[i] === '"' && depth === 0 && s[i - 1] !== '\\') return i
    }
  } else {
    let depth = 0
    for (let i = start; i < s.length; i++) {
      if (s[i] === '{') depth++
      else if (s[i] === '}' && --depth === 0) return i
    }
  }
  throw new Error(`publications.bib: unbalanced ${open} at offset ${start}`)
}

// Split an entry body ("key, field = {..}, field = ..") into fields.
function parseFields(body) {
  const fields = []
  let i = 0
  while (i < body.length) {
    const m = /^[\s,]*([A-Za-z][\w-]*)\s*=\s*/.exec(body.slice(i))
    if (!m) break
    i += m[0].length
    let value
    if (body[i] === '{' || body[i] === '"') {
      const end = closing(body, i)
      value = body.slice(i, end + 1)
      i = end + 1
    } else {
      // bare value: number or macro (month = jan), up to the next comma
      const end = body.indexOf(',', i)
      value = body.slice(i, end === -1 ? body.length : end).trim()
      i = end === -1 ? body.length : end
    }
    fields.push({ name: m[1].toLowerCase(), value })
  }
  return fields
}

// All @type{key, ...} entries. Text between entries (comments, stray
// notes) is ignored, as BibTeX does.
function parseBib(raw) {
  const entries = []
  const re = /@([A-Za-z]+)\s*\{\s*([^,\s]+)\s*,/g
  let m
  while ((m = re.exec(raw))) {
    const type = m[1].toLowerCase()
    const start = m.index + m[0].indexOf('{')
    const end = closing(raw, start)
    const body = raw.slice(m.index + m[0].length, end)
    re.lastIndex = end + 1
    if (type === 'comment' || type === 'string' || type === 'preamble') continue
    entries.push({ type, key: m[2], fields: parseFields(body) })
  }
  return entries
}

const unwrap = v => v.replace(/^[{"]+|[}"]+$/g, '').trim()

// Collapse the indentation and line breaks of a value to single spaces.
const tidy = v => v.replace(/\s*\n\s*/g, ' ').trim()

function toBibtex({ type, key, fields }) {
  const pub = fields.filter(f => !PRIVATE_FIELDS.has(f.name) && unwrap(f.value) !== '')
  const width = Math.max(...pub.map(f => f.name.length))
  const lines = pub.map(f => `  ${f.name.padEnd(width)} = ${tidy(f.value)}`)
  return `@${type}{${key},\n${lines.join(',\n')}\n}\n`
}

// key -> { key, slug, href, bibtex, doi, fields }
// fields: every field (private ones included) as plain text, by lower-case name
export const bibEntries = (() => {
  const map = new Map()
  const slugs = new Map()
  for (const entry of parseBib(bibRaw)) {
    const slug = bibSlug(entry.key)
    if (slugs.has(slug)) {
      throw new Error(`publications.bib: keys "${slugs.get(slug)}" and "${entry.key}" both map to /bib/${slug}.bib`)
    }
    slugs.set(slug, entry.key)
    const doiField = entry.fields.find(f => f.name === 'doi')
    const doi = doiField ? unwrap(doiField.value).replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : null
    const fields = Object.fromEntries(entry.fields.map(f => [f.name, tidy(unwrap(f.value)).replace(/[{}]/g, '')]))
    map.set(entry.key, { key: entry.key, slug, href: `/bib/${slug}.bib`, bibtex: toBibtex(entry), doi, fields })
  }
  return map
})()
