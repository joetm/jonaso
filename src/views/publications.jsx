import 'semantic-ui-css/components/button.min.css'
import 'semantic-ui-css/components/grid.min.css'
import 'semantic-ui-css/components/item.min.css'
import '../styles/publication-entry.css'

import React from "react"
import { noMarginGrid } from "../common"
import Icon from "../components/Icon.jsx"
import { references, referencesDetail, citations, citationGroups, emphasize } from "./publications-data"
import { bibEntries } from "../data/bibtex.js"

// Each entry shows its paper thumbnail (static/img/thumbs/, made by
// scripts/pre-build/extract_thumbs.py) in place of the pub-icon. Entries are matched by the /bib/<slug>.bib link in their
// HTML -> bibkey -> manifest record. Falls back to the icon without a match.

// All three list views are prerendered; a small vanilla script in
// publications.astro toggles them (was useState + client-side fetches).
// The responsive icon sizing (was @artsy/fresnel) is a CSS media query,
// see publications.astro.

const styles = {
  menu: {
    textAlign: 'center',
    fontSize: '1.5em',
    lineHeight: '2em',
    marginBottom: '1em',
    marginTop: '0.5em',
  },
}

const PubIcon = ({icostr}) => (
  <Icon name={icostr} className="grey pub-icon" />
)

// The manifest is optional: until extract_thumbs.py has written it, the glob
// matches nothing and every entry falls back to its icon (no build error).
const manifestGlob = import.meta.glob("../../static/img/thumbs/manifest.json", { eager: true, import: "default" })
const thumbManifest = Object.values(manifestGlob)[0] || []
const thumbById = new Map(thumbManifest.map(t => [t.id, t]))
const keyBySlug = new Map([...bibEntries.values()].map(e => [e.slug, e.key]))

function thumbFor(html) {
  const m = html.match(/href="\/bib\/([^"]+)\.bib"/)
  const key = m && keyBySlug.get(m[1])
  return key ? thumbById.get(key) : null
}

const PubThumb = ({html, icostr}) => {
  const t = thumbFor(html)
  if (!t) return <PubIcon icostr={icostr} />
  // every thumbnail is shown at 133:84, cropped to fill (object-fit: cover,
  // see pub2.astro); width/height reserve that box so nothing shifts on load
  return (
    <img className="pub-thumb" src={`/img/thumbs/${t.file}`} width="266" height="168"
      loading="lazy" decoding="async" alt="" />
  )
}


export default function Publications() {
  const keysYear = Object.keys(references).reverse()
  const keysType = Object.keys(referencesDetail).reverse()

  // custom sort order
  let customSortOrder = []
  if (keysType.length > 0) {
    customSortOrder = [
      "Journal Articles",
      "Book Chapters",
      "Conference Papers",
      "Workshops",
      "Workshop Proceedings",
      "Doctoral Consortia",
      "Conference Posters and Position Papers",
      "Pre-prints and Working Papers",
      "Theses and Seminal Works",
    ]
  }

  return (
      <div className="ui container">

        <div id="publicationButtons" style={styles.menu}>
          <div style={{float:'right',marginTop:'0.5em'}}>
            <a title="Download publications as pdf" href="/cv/oppenlaender-publications.pdf" target="_blank">
              <Icon name="file pdf outline" className="large" />
            </a>
          </div>
          <div className="ui buttons">
            <button
              title="Sort by year"
              className="ui button"
              id="btn-year"
              disabled
            >YEAR</button>
            <div className="or"></div>
            <button
              title="Sort by type"
              className="ui button"
              id="btn-type"
              tabIndex="-1"
            >TYPE</button>
            {
              citations.length > 0 &&
              <>
                <div className="or"></div>
                <button
                  title="Sort by citations"
                  className="ui button"
                  id="btn-cits"
                  tabIndex="-1"
                >CITATIONS</button>
              </>
            }
          </div>
          <div style={{clear:'both'}}></div>
        </div>


        <div className="ui container" id="publications-type" style={{display:'none'}}>
              {
                customSortOrder.map(typ => {
                  return (
                    <div className="ui grid" key={typ} style={noMarginGrid}>
                        <div className="row">
                          <h1>{typ}</h1>
                        </div>
                        {
                          referencesDetail[typ] && referencesDetail[typ].map((ref, index) => {
                            const title = emphasize(ref.title)
                            const icostr = title.indexOf('.pdf') === -1 ? 'file outline' : 'file alternate outline'
                            return (
                              <div className="row" key={index}>
                                <div className="two wide column pub-thumb-col">
                                  <PubThumb html={title} icostr={icostr} />
                                </div>
                                <div className="fourteen wide column pub-text-col">
                                  <div className="item">
                                    <div className="content">
                                      <div className="header" dangerouslySetInnerHTML={{__html: title}}></div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )
                          })
                        }
                    </div>
                  )
                })
              }
            <div className="spacer"></div>
        </div>

        <div className="ui container" id="publications-year">
              {
                keysYear.map(year => {
                  return (
                    <div className="ui grid" key={year} data-year={year} style={noMarginGrid}>
                        <div className="row">
                          <h1>{year}</h1>
                        </div>
                        {
                          references[year].map((item, index) => {
                            const html = emphasize(item.__html)
                            const icostr = html.indexOf('.pdf') === -1 ? 'file outline' : 'file alternate outline'
                            return (
                              <div className="row" key={index}>
                                <div className="two wide column pub-thumb-col">
                                  <PubThumb html={html} icostr={icostr} />
                                </div>
                                <div className="fourteen wide column pub-text-col">
                                  <div className="item">
                                    <div className="content">
                                      <div className="header" dangerouslySetInnerHTML={{__html: html}}></div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )
                          })
                        }
                    </div>
                  )
                })
              }
        </div>

        <div className="ui container" id="publications-cits" style={{display:'none'}}>
              {
                citationGroups.map(group => {
                  return (
                    <div className="ui grid" key={group.label} style={noMarginGrid}>
                        <div className="row">
                          <h1>{group.label}</h1>
                        </div>
                        {
                          group.entries.map((item, index) => {
                            const html = emphasize(item.__html)
                            const icostr = html.indexOf('.pdf') === -1 ? 'file outline' : 'file alternate outline'
                            return (
                              <div className="row" key={index}>
                                <div className="two wide column pub-thumb-col">
                                  <PubThumb html={html} icostr={icostr} />
                                </div>
                                <div className="fourteen wide column pub-text-col">
                                  <div className="item">
                                    <div className="content">
                                      <div className="header" dangerouslySetInnerHTML={{__html: html}}></div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )
                          })
                        }
                    </div>
                  )
                })
              }
          <div className="spacer"></div>
        </div>

      </div>
  )
}
