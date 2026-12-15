import { defineConfig } from 'astro/config'
import react from '@astrojs/react'
import sitemap from '@astrojs/sitemap'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))

// ---------------------------------------------------------------------------
// Dev-only static serving
//
// In production, ./public is the deploy root, so committed files (artwork
// images, PDFs, generated JSON) are simply there. In dev, publicDir is
// ./static, so serve ./public as a fallback. Also resolves extensionless
// directory URLs in ./static (e.g. /research/ontology -> index.html), which
// the old gatsby-node.js dev middleware did.
// ---------------------------------------------------------------------------
const MIME = {
  '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript',
  '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.txt': 'text/plain',
  '.mp3': 'audio/mpeg', '.bib': 'text/plain',
}

function servePublicInDev() {
  return {
    name: 'serve-public-in-dev',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.middlewares.use((req, res, next) => {
          const urlPath = decodeURIComponent((req.url || '').split('?')[0])
          if (!urlPath.startsWith('/') || urlPath.includes('..')) return next()
          const candidates = [
            path.join(root, 'public', urlPath),
            path.join(root, 'static', urlPath, 'index.html'),
          ]
          for (const file of candidates) {
            if (fs.existsSync(file) && fs.statSync(file).isFile()) {
              res.setHeader('Content-Type', MIME[path.extname(file)] || 'application/octet-stream')
              fs.createReadStream(file).pipe(res)
              return
            }
          }
          next()
        })
      },
    },
  }
}

// ---------------------------------------------------------------------------
// Strip Lato from font stacks. Semantic UI's CSS asks for Lato first but the
// site never loads it, so it only showed for visitors who happen to have it
// installed locally; everyone else got Helvetica Neue/Arial. Now everyone
// gets the same fallback stack. (src/css/site.modded.min.css and
// src/overrides.css were edited directly; this covers node_modules.)
// ---------------------------------------------------------------------------
const stripLato = {
  postcssPlugin: 'strip-lato',
  Declaration: {
    'font-family': (decl) => {
      decl.value = decl.value.replace(/(^|,)\s*Lato\s*(?=,)/g, '$1').replace(/^,\s*/, '')
    },
  },
}

// https://astro.build/config
export default defineConfig({
  site: 'https://www.jonaso.de',
  outDir: './public',
  publicDir: './static',
  // moved pages (a static page that forwards to the new address)
  redirects: {
    '/jufo': '/research/jufo/',
  },
  build: {
    format: 'directory',
  },
  integrations: [
    react(),
    // sitemap-index.xml + sitemap-0.xml, linked from static/robots.txt.
    // 404 is left out automatically; /research/jufo/ and /art/redteam/ are unlisted pages.
    sitemap({
      filter: (page) => !/^\/(research\/jufo|art\/redteam)\/$/.test(new URL(page).pathname),
      // hand-written pages served from ./static, outside src/pages
      customPages: [
        'https://www.jonaso.de/research/ontology/',
        'https://www.jonaso.de/kettlebells/',
      ],
    }),
    servePublicInDev(),
  ],
  vite: {
    css: {
      postcss: { plugins: [stripLato] },
    },
    server: {
      watch: {
        // The repo carries ~125k data/output files (reading_list alone has
        // ~98k) — far beyond the inotify watcher limit. None of these are
        // source code; JSON imported from them at build time just won't
        // hot-reload (restart dev to pick up regenerated data).
        ignored: [
          '**/reading_list/**',
          '**/public/**',
          '**/artworks/**',
          '**/oracle/**',
          '**/stat_aggregator/**',
          '**/nexus/**',
          '**/libs/**',
          '**/dist-newstyle/**',
          '**/ENV/**',
          '**/bin/**',
        ],
      },
    },
  },
})
