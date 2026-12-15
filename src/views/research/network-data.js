// Build-time construction of the collaboration graph (was fetched +
// computed client-side on /research/network).
import { publications } from "../../data/build-data"

// people who appear under several names in the bibliography
const ALIASES = {
  'Jonas Oppenländer': 'Jonas Oppenlaender',
  'Johanna Maria Silvennoinen': 'Johanna Silvennoinen',
}

function buildAuthorname(a) {
  const authorname = a.given + ' ' + (a['dropping-particle'] ? a['dropping-particle'] + ' ' : '') + a.family
  return ALIASES[authorname] ?? authorname
}

const uniquenodes = {}
const uniqueedges = {}
const _self = 'Jonas Oppenlaender'

publications.forEach(pub => {
  if (pub.author) {
    pub.author.forEach(a => {
      let authorname = buildAuthorname(a)
      // NODES
      if (!uniquenodes[authorname]) {
        let group = 2
        if (authorname === _self) { group = 1 }
        uniquenodes[authorname] = { id: authorname, group }
      }
      // EDGES
      // edges to all other co-authors of this publication
      if (authorname !== _self) { // skip self
        pub.author.forEach(a2 => {
          let authorname2 = buildAuthorname(a2)
          // skip self-links, and count each pair of co-authors once (links to
          // me are only added from the co-author's side)
          if (authorname2 !== authorname && (authorname2 === _self || authorname < authorname2)) {
            if (!uniqueedges[authorname + '-' + authorname2]) {
              uniqueedges[authorname + '-' + authorname2] = { source: authorname, target: authorname2, val: 1 }
            } else {
              uniqueedges[authorname + '-' + authorname2].val += 1
            }
          }
        })
      }
    })
  }
})

export const nodes = Object.values(uniquenodes)
export const edges = Object.values(uniqueedges)
