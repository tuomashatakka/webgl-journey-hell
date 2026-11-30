// What a changed file means for the open journey, so how much of it is rebuilt.
//
//   render  the renderer alone: shader, look and GLSL files. The pipeline is
//           rebuilt in the same GL context and the run is kept, so t, the
//           simulation's state and the frame's uniforms are all as they were.
//   full    anything that can change the run, or a file the renderer may share
//           with the simulation: the run is re-seeked to the same t and the
//           pipeline rebuilt with it. Classified by name, so a shared file
//           that matches no render pattern is full: the safe answer.
//   page    the dev tools themselves: the page reloads.

import path from 'node:path'


/** Basenames that are a renderer's: the shader, its look and the GLSL it is built from. */
const RENDER_NAME = /(shader|shading|palette|glsl|look|render|preview|sdf|material|film|post|color|light|shadow)/i

/** The journey's own pipeline and its helpers, which only the renderer reads. */
const RENDER_FILES = new Set([
  'src/packages/journey/pipeline.ts',
  'src/packages/journey/render.ts',
  'src/packages/journey/builds.ts',
])

type ChangeKind = 'render' | 'full' | 'page'

export function kindOf (file: string): ChangeKind {
  const f = file.split(path.sep).join('/')
  if (f.startsWith('tools/harness/dev/'))
    return f === 'tools/harness/dev/core.ts' ? 'full' : 'page'
  if (f.startsWith('tools/harness/'))
    return 'full'
  if (f.startsWith('src/packages/gl/') || f.startsWith('src/packages/glsl/') || RENDER_FILES.has(f))
    return 'render'
  if (f.startsWith('src/journeys/')) {
    if ((/\/(journey|meta)\.ts$/).test(f))
      return 'full'
    return RENDER_NAME.test(path.basename(f)) ? 'render' : 'full'
  }
  return 'full'
}

/** The kind of a set of changes: page if any file needs the page, else full if any needs the run, else render. */
export function kindOfAll (files: readonly string[]): ChangeKind {
  const kinds = files.map(kindOf)
  if (kinds.includes('page'))
    return 'page'
  if (kinds.includes('full') || kinds.length === 0)
    return 'full'
  return 'render'
}
