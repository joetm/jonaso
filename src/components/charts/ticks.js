// Gridline values for a count axis: 0..top in a "nice" integer step,
// at most `maxSteps` steps. Returns { yMax, yTicks }.
export function countTicks(max, maxSteps = 4) {
  const step = [1, 2, 3, 4, 5, 10, 20, 25, 50, 100].find(s => Math.ceil(max / s) <= maxSteps)
    ?? Math.ceil(max / maxSteps)
  const yMax = Math.max(step, Math.ceil(max / step) * step)
  const yTicks = []
  for (let t = 0; t <= yMax; t += step) yTicks.push(t)
  return { yMax, yTicks }
}

// Axis from 0 to max in about `count` ticks, in steps of 5% of a power of ten
// (1, 2, .. 10, 15, 20, .. 100, 150, ..). The last tick is the first one >= max.
export function niceTicks(max, count = 5) {
  const rough = max / (count - 1)
  const unit = rough < 10 ? 1 : 10 ** (Math.floor(Math.log10(rough)) + 1) / 20
  const step = Math.max(1, Math.ceil(rough / unit)) * unit
  const steps = Math.max(1, Math.ceil(max / step))
  return Array.from({ length: steps + 1 }, (_, i) => i * step)
}
