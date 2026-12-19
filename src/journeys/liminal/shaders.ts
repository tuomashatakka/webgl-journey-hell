import { chunk } from '𐕣/glsl/chunk'
import { builds } from '𐕣/glsl/program'
import { coreGlsl } from './glsl/core'
import { paletteGlsl } from './glsl/palette'
import { setpiecesGlsl } from './glsl/setpieces'
import { labyrinthGlsl } from './glsl/labyrinth'
import { caveGlsl } from './glsl/cave'
import { hydraulicsGlsl } from './glsl/hydraulics'
import { marchGlsl } from './glsl/march'
import { shadingGlsl } from './glsl/shading'
<<<<<<< ours
import { CHECKER } from '𐕣/glsl/checker'
import { WJH_EVALS } from '𐕣/glsl/evals'
import { PREMARCH } from '𐕣/glsl/premarch'
=======
import { CHECKER } from '𐕣/glsl/checker'
import { WJH_EVALS } from '𐕣/glsl/evals'
>>>>>>> theirs


const scene = chunk('liminal/scene', coreGlsl + paletteGlsl + setpiecesGlsl + labyrinthGlsl + caveGlsl + hydraulicsGlsl + marchGlsl +
  shadingGlsl, [ WJH_EVALS, PREMARCH, CHECKER ])

/** The builds, heaviest first: the full march, then the light one for phones and wherever the full one will not compile. */
export const LIMINAL_BUILDS = builds({ dialect: '300', stage: 'fragment', chunks: [ scene ]}, [[], [[ 'LITE' ]]])
