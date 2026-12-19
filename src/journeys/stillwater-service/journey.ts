import { defineJourney } from '𐕣/journey/definition'
import { scene } from '𐕣/journey/render'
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
  cues:        { entry: { lap: 2 }, exit: 'signal', seam: { colour: [ 0.5, 0.62, 0.66 ], fog: 0.9, shape: 'water' }},
})
