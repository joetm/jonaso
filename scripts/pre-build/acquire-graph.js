#!/usr/bin/env node
// Screenshot the publications-per-year chart on jonaso.de/publications/ into
// ./graph.png for the LaTeX CV. Falls back to graph-BAK.png if the chart is missing.

const puppeteer = require('puppeteer')
const fs = require('fs')

const URL = 'https://jonaso.de/publications/'
const SELECTOR = 'figure.barchart#pub-chart' // src/components/charts/BarChart.astro
const OUT = 'graph.png'
const PADDING = 16

;(async () => {
  // tall viewport so the whole chart is rendered on screen
  const browser = await puppeteer.launch({ defaultViewport: { width: 1020, height: 800 } })
  try {
    const page = await browser.newPage()
    // the site follows prefers-color-scheme; the CV needs the light version.
    // reduced motion disables the bar grow-in and value-label fade-in animations,
    // which would otherwise still be running when the screenshot is taken
    await page.emulateMediaFeatures([
      { name: 'prefers-color-scheme', value: 'light' },
      { name: 'prefers-reduced-motion', value: 'reduce' },
    ])
    await page.goto(URL, { waitUntil: 'networkidle0' })

    const el = await page.$(SELECTOR)
    if (!el) {
      fs.copyFileSync(__dirname + '/graph-BAK.png', OUT)
      console.log(`Used fallback citation graph: ${SELECTOR} not found on ${URL}`)
      return
    }

    const r = await el.boundingBox()
    // keep the padded clip inside the page: a negative x/y (the chart spans the
    // full viewport width) makes Chrome capture from the page origin instead
    const x = Math.max(0, r.x - PADDING), y = Math.max(0, r.y - PADDING)
    const vw = page.viewport().width
    await page.screenshot({
      path: OUT,
      clip: { x, y, width: Math.min(vw, r.x + r.width + PADDING) - x, height: r.y + r.height + PADDING - y },
    })
    console.log(`Captured citation graph (${Math.round(r.width)}x${Math.round(r.height)}) to ${OUT}`)
  } finally {
    await browser.close()
  }
})()
