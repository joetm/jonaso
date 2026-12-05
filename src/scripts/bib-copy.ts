// Copy-BibTeX buttons in publication entries (markup: reworkLinks in
// src/views/publications-data.js). One delegated listener; the entry is
// fetched from its /bib/<key>.bib file on click, so pages don't carry the
// BibTeX text. Shows a check mark for a moment after copying. If the
// clipboard is unavailable, opens the .bib file instead.

const fetchBib = (href: string) =>
  fetch(href).then((r) => {
    if (!r.ok) throw new Error(`${href}: HTTP ${r.status}`)
    return r.text()
  })

async function copy(href: string) {
  // Safari only allows clipboard writes during the click itself, so hand
  // it a pending ClipboardItem; others take the text after the fetch.
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    const blob = fetchBib(href).then((t) => new Blob([t], { type: 'text/plain' }))
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })])
      return
    } catch {
      // Chrome < 98 rejects promise-valued items: fall through
    }
  }
  await navigator.clipboard.writeText(await fetchBib(href))
}

function flash(btn: HTMLElement) {
  const idle = btn.querySelector<HTMLElement>('.bib-copy-idle')
  const done = btn.querySelector<HTMLElement>('.bib-copy-done')
  idle?.setAttribute('hidden', '')
  done?.removeAttribute('hidden')
  btn.title = 'Copied'
  setTimeout(() => {
    done?.setAttribute('hidden', '')
    idle?.removeAttribute('hidden')
    btn.title = 'Copy BibTeX'
  }, 1500)
}

document.addEventListener('click', (e) => {
  const btn = (e.target as Element).closest<HTMLElement>('button.bib-copy')
  const href = btn?.dataset.bib
  if (!btn || !href) return
  copy(href).then(() => flash(btn), () => window.open(href, '_blank'))
})
