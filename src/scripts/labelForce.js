// d3 force for a graph whose nodes are text labels: pushes overlapping label
// boxes apart and pulls everything towards the middle, harder along the
// frame's short side, so the layout takes the shape of the frame.
// Nodes need `w` and `h` (label box, in graph units).
export function labelForce(aspect, gravity = 0.06) {
  // labels are wide, so a portrait frame needs a much stronger squeeze
  const squeeze = aspect < 1 ? aspect ** 3 : aspect
  let nodes = []
  function force(alpha) {
    for (const n of nodes) {
      n.vx -= n.x * gravity * alpha / squeeze
      n.vy -= n.y * gravity * alpha * squeeze
    }
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i]
        const b = nodes[j]
        const dx = b.x + b.vx - a.x - a.vx
        const dy = b.y + b.vy - a.y - a.vy
        const overlapX = (a.w + b.w) / 2 - Math.abs(dx)
        const overlapY = (a.h + b.h) / 2 - Math.abs(dy)
        if (overlapX <= 0 || overlapY <= 0) continue
        // separate along the axis that needs the smaller move
        if (overlapX < overlapY) {
          const push = overlapX / 2 * (dx < 0 ? -1 : 1)
          a.vx -= push
          b.vx += push
        } else {
          const push = overlapY / 2 * (dy < 0 ? -1 : 1)
          a.vy -= push
          b.vy += push
        }
      }
    }
  }
  force.initialize = (n) => { nodes = n }
  return force
}
