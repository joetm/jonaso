// recharts' treemap palette
export const COLORS = ['#1890FF', '#66B5FF', '#41D9C7', '#2FC25B', '#6EDB8F', '#9AE65C', '#FACC14', '#E6965C', '#57AD71', '#223273', '#738AE6', '#7564CC', '#8543E0', '#A877ED', '#5C8EE6', '#13C2C2', '#70E0E0', '#5CA3E6', '#3436C7', '#8082FF', '#DD81E6', '#F04864', '#FA7D92', '#D598D9']

// Build-time squarified treemap (Bruls, Huizing & van Wijk), aiming for
// golden-ratio tiles like recharts' Treemap did.
//
// values: positive numbers, largest first.
// Returns one { x, y, w, h } per value, in the same order.
const RATIO = 0.5 * (1 + Math.sqrt(5))

export function squarify(values, width, height) {
  const scale = width * height / values.reduce((a, b) => a + b, 0)
  const areas = values.map(v => v * scale)
  const tiles = []
  const free = { x: 0, y: 0, w: width, h: height }

  // worst deviation from RATIO in a row of these areas along `side`
  const worst = (row, side) => {
    const sum = row.reduce((a, b) => a + b, 0)
    const max = Math.max(...row)
    const min = Math.min(...row)
    return Math.max(side * side * max * RATIO / (sum * sum), sum * sum / (side * side * min * RATIO))
  }

  for (let i = 0; i < areas.length;) {
    const side = Math.min(free.w, free.h)
    // add tiles to the row for as long as that improves it
    let n = 1
    while (i + n < areas.length
      && worst(areas.slice(i, i + n + 1), side) <= worst(areas.slice(i, i + n), side)) n++
    const row = areas.slice(i, i + n)
    const depth = row.reduce((a, b) => a + b, 0) / side
    let offset = 0
    const horizontal = free.w <= free.h
    for (const area of row) {
      const length = area / depth
      tiles.push(horizontal
        ? { x: free.x + offset, y: free.y, w: length, h: depth }
        : { x: free.x, y: free.y + offset, w: depth, h: length })
      offset += length
    }
    if (horizontal) { free.y += depth; free.h -= depth } else { free.x += depth; free.w -= depth }
    i += n
  }
  return tiles
}
