import { defineJourney } from '𑁦/journey/definition'
import { scene } from '𑁦/journey/render'
import { createStillwaterAudio } from './audio'
import { createStillwaterScene } from './scene'
import { stillwaterLens, stillwaterLook, stillwaterSensor } from './look'
import { STILLWATER_TIMELINE } from './timeline'
import meta from './meta'


export default defineJourney({
  meta,
  render:      scene(createStillwaterScene, { msaa: true, effects: [ stillwaterLens, stillwaterSensor ], look: stillwaterLook }),
  createAudio: createStillwaterAudio,
  timeline:    STILLWATER_TIMELINE,
  clock:       1,
})
