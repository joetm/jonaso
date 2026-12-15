import { textWidth } from './textWidth.js'

// Build-time word cloud layout. Words are placed largest first, each on a
// spiral from the centre to the first spot where its box is free. There is no
// randomness, so the same data always gives the same cloud.
//
// words: [{ text, size }]; width: maximum width of the cloud; aspect:
// width/height of the spiral. Words wider than the cloud are scaled down.
// Returns { x, y, width, height, words: [{ text, size, x, y, w }] }: the
// bounding box (for viewBox) and, per word, its baseline start and width.
const PAD = 1.5

export function layoutCloud(words, { width, aspect }) {
  const placed = []
  const sorted = words
    .map(({ text, size }) => {
      const s = Math.min(size, size * (width - 2 * PAD) / textWidth(text, size))
      return { text, size: s, w: textWidth(text, s) }
    })
    .sort((a, b) => b.size - a.size)

  for (const { text, size, w } of sorted) {
    // box around the glyphs: ascenders, and descenders only if there are any
    const up = size * 0.74
    const down = size * (/[gjpqy,;()]/.test(text) ? 0.22 : 0.02)
    for (let t = 0; ; t += 0.05) {
      const r = t * 0.5
      // kept within the width; further turns reach free space above or below
      const left = Math.max(PAD - width / 2, Math.min(width / 2 - PAD - w, r * aspect * Math.cos(t) - w / 2))
      const base = r * Math.sin(t) + (up - down) / 2
      const box = { l: left - PAD, r: left + w + PAD, t: base - up - PAD, b: base + down + PAD }
      if (placed.some(({ box: o }) => box.l < o.r && box.r > o.l && box.t < o.b && box.b > o.t)) continue
      placed.push({ text, size, w, x: left, y: base, box })
      break
    }
  }

  const x = Math.min(...placed.map(p => p.box.l))
  const y = Math.min(...placed.map(p => p.box.t))
  return {
    x,
    y,
    width: Math.max(...placed.map(p => p.box.r)) - x,
    height: Math.max(...placed.map(p => p.box.b)) - y,
    words: placed.map(({ box, ...word }) => word),
  }
}
