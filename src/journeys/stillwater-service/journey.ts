import { defineJourney, geometryRenderer } from '@wjh/journey/definition'
import { createStillwaterAudio } from './audio'
import { createStillwaterScene } from './scene'
import { stillwaterLabelAt, stillwaterMarksAt } from './timeline'
import meta from './meta'


export default defineJourney({
  meta,
  renderer:      geometryRenderer(createStillwaterScene),
  createAudio:   createStillwaterAudio,
  marksAt:       stillwaterMarksAt,
  sectionNameAt: stillwaterLabelAt,
})
