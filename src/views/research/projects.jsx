import 'semantic-ui-css/components/grid.min.css'
import 'semantic-ui-css/components/item.min.css'
import 'semantic-ui-css/components/image.min.css'

import React from "react"
import { spacer } from "../../common.js"
import ProjectItem from "../../components/ProjectItem"

import projects from "../../../static/static/projects.json"


const CustomImage = ({image}) => (
  <img className="ui fluid image"
    style={{
      padding:'0 0 20px 0',
      width: '100%',
      height: 'auto',
    }}
    src={image.src}
    title={image.title}
    alt=""
  />
)


export default function Projects() {
  return (
      <div className="ui container">
            <h1 id="projects">Research Projects</h1>

            <p style={{...spacer, textAlign:'center'}}>
              &rarr; To view my web development projects, visit my <a href="https://www.komasurfer.com/portfolio/">portfolio</a> at <a href="https://www.komasurfer.com/portfolio/">komasurfer.com</a>.
            </p>

            {
              projects.map((project,index) => {
                const { title, subtitle, description, date, organisation, organisation_href, funding, img,
                  medium = [], presentations = [], workshops = [] } = project
                return (
                  <div id={`project-${index}`} className="ui grid" key={`grid_${title}`} style={{marginBottom:'20px'}}>

                    <div className="row" key={`row_${title}`}>

                      <div className="two wide column">{date}</div>

                      <div className="fourteen wide column">
                      <div className="item">

                        <h2 style={{textAlign:'left'}}>{title}{subtitle ? ` – ${subtitle}` : null}</h2>

                        <CustomImage image={img} />

                        <div className="content">
                          <div className="extra">
                            {
                              organisation_href ?
                                <a href={organisation_href}>{organisation}</a>
                              :
                                organisation
                            }
                          </div>
                          <div className="header" dangerouslySetInnerHTML={description}></div>

                          {
                            funding &&
                              <div className="extra">
                                <p>{funding}</p>
                              </div>
                          }

                          {
                            medium.length > 0 &&
                              <h3 style={{textAlign:'left'}}>Medium</h3>
                          }
                          {
                            medium.map((post, i) => <ProjectItem key={`${title}_${i}`} item={post} i={i} /> )
                          }

                          {
                            presentations.length > 0 &&
                              <h3 style={{textAlign:'left'}}>Presentations / Articles</h3>
                          }
                          {
                            presentations.map((pres, i) => <ProjectItem key={`${title}_${i}`} item={pres} i={i} /> )
                          }

                          {
                            workshops.length > 0 &&
                              <h3 style={{textAlign:'left'}}>Workshops</h3>
                          }
                          {
                            workshops.map((pres, i) => <ProjectItem key={`${title}_${i}`} item={pres} i={i} /> )
                          }

                        </div>

                      </div>
                      </div>
                    </div>

                  </div>
                )
              })
            }

      </div>
  )
}
