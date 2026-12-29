import React from "react"
import { niceTicks } from "./charts/ticks.js"

// Citations per paper (most cited first) with the diagonal that marks the
// h-index. Static SVG.
const SIZE = 400
const LEFT = 65
const RIGHT = SIZE - 5
const TOP = 5
const BOTTOM = SIZE - 35
const axis = { stroke: 'var(--chart-axis, #666)' }
const grid = { stroke: 'var(--chart-grid, #ccc)' }
const text = { fill: 'var(--chart-axis, #666)' }

export default function HIndexGraph({ citation_graph_data }) {
  const maxVal = Math.max(1, ...citation_graph_data.flatMap(d => [d.x, d.y]))
  // same scale on both axes
  const ticks = niceTicks(maxVal)
  const top = ticks[ticks.length - 1]
  const x = v => LEFT + v / top * (RIGHT - LEFT)
  const y = v => BOTTOM - v / top * (BOTTOM - TOP)

  return (
      <div style={{display: 'flex', justifyContent: 'center', alignItems: 'center', marginTop: '1rem', marginBottom: '2rem'}}>
        <svg width={SIZE} height={SIZE} style={{overflow: 'visible'}} role="img" aria-label="Citations per paper, most cited first">
          {ticks.map(t => (
            <g key={t}>
              <path d={`M${x(t)} ${TOP}V${BOTTOM}M${LEFT} ${y(t)}H${RIGHT}`} style={grid} />
              <path d={`M${x(t)} ${BOTTOM}v6M${LEFT} ${y(t)}h-6`} style={axis} />
              <text x={x(t)} y={BOTTOM + 8} dy="0.71em" textAnchor="middle" style={text}>{t}</text>
              <text x={LEFT - 8} y={y(t)} dy="0.355em" textAnchor="end" style={text}>{t}</text>
            </g>
          ))}
          <path d={`M${LEFT} ${TOP}V${BOTTOM}H${RIGHT}`} fill="none" style={axis} />
          {citation_graph_data.map(d => <circle key={d.x} cx={x(d.x)} cy={y(d.y)} r="4.5" fill="gray" />)}
          <path d={`M${x(0)} ${y(0)}L${x(maxVal)} ${y(maxVal)}`} style={axis} />
        </svg>
      </div>
  )
}
