import { chunk } from '𑁦/glsl/chunk'
import { builds } from '𑁦/glsl/program'
import { coreGlsl } from './glsl/core'
import { paletteGlsl } from './glsl/palette'
import { setpiecesGlsl } from './glsl/setpieces'
import { labyrinthGlsl } from './glsl/labyrinth'
import { caveGlsl } from './glsl/cave'
import { hydraulicsGlsl } from './glsl/hydraulics'
import { marchGlsl } from './glsl/march'
import { shadingGlsl } from './glsl/shading'
import { CHECKER } from '𑁦/glsl/checker'
import { WJH_EVALS } from '𑁦/glsl/evals'
import { PREMARCH } from '𑁦/glsl/premarch'


const scene = chunk('liminal/scene', coreGlsl + paletteGlsl + setpiecesGlsl + labyrinthGlsl + caveGlsl + hydraulicsGlsl + marchGlsl +
  shadingGlsl, [ WJH_EVALS, PREMARCH, CHECKER ])

/** The builds, heaviest first: the full march, then the light one for phones and wherever the full one will not compile. */
export const LIMINAL_BUILDS = builds({ dialect: '300', stage: 'fragment', chunks: [ scene ]}, [[], [[ 'LITE' ]]])
