// Text measuring without a canvas or DOM, for build-time SVG layouts.
// Advance widths of Arial Bold Italic (Helvetica has the same metrics) for
// ASCII 32..126, in 1/1000 em. Regular Arial is slightly narrower, so for
// regular text this errs on the safe side.
const WIDTHS = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
]

export function textWidth(text, fontSize) {
  let w = 0
  for (const ch of text) w += WIDTHS[ch.codePointAt(0) - 32] ?? 700
  return w * fontSize / 1000
}
