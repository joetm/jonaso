// One stand-alone BibTeX file per publication: /bib/<slug>.bib
// (see src/data/bibtex.js). Prerendered at build time.
import { bibEntries } from '../../data/bibtex.js'

export function getStaticPaths() {
  return [...bibEntries.values()].map(entry => ({
    params: { slug: entry.slug },
    props: { bibtex: entry.bibtex },
  }))
}

export function GET({ props }) {
  return new Response(props.bibtex, {
    headers: { 'Content-Type': 'text/x-bibtex; charset=utf-8' },
  })
}
