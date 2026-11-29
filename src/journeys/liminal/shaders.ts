import { es300 } from '𑁦/glsl/dialect'
import { coreGlsl } from './glsl/core'
import { paletteGlsl } from './glsl/palette'
import { setpiecesGlsl } from './glsl/setpieces'
import { labyrinthGlsl } from './glsl/labyrinth'
import { caveGlsl } from './glsl/cave'
import { hydraulicsGlsl } from './glsl/hydraulics'
import { marchGlsl } from './glsl/march'
import { shadingGlsl } from './glsl/shading'


const scene = coreGlsl + paletteGlsl + setpiecesGlsl + labyrinthGlsl + caveGlsl + hydraulicsGlsl + marchGlsl + shadingGlsl

/** The builds, heaviest first: the full march, then the light one for phones and wherever the full one will not compile. */
export const LIMINAL_BUILDS = [ es300(scene), es300(`#define LITE\n${scene}`) ]
