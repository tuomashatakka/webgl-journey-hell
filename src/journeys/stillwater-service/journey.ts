import { defineJourney } from '𑁦/journey/definition'
import { scene } from '𑁦/journey/render'
import { createStillwaterAudio } from './audio'
import { createStillwaterScene } from './scene'
import { stillwaterLabelAt, stillwaterMarksAt } from './timeline'
import meta from './meta'


export default defineJourney({
  meta,
  render:        scene(createStillwaterScene, { hdr: false, depth: false }),
  createAudio:   createStillwaterAudio,
  marksAt:       stillwaterMarksAt,
  sectionNameAt: stillwaterLabelAt,
})
