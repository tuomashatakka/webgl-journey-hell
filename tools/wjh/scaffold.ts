// The files `wjh new` writes for a journey: the smallest one that is a whole
// journey (docs/adding-a-journey.md). A raymarched picture assembled by program(),
// a simulation with a position, a typed uniform block and a typed snapshot, a
// timeline of two rooms and a laps ending, a look, a preview. Each file is a
// template function of the slug and the title, so the scaffold has one source
// and the names agree everywhere.
//
// The contract (src/journeys/contract.test.mjs) and the consistency test
// (src/journeys/journeys.test.mjs) hold for it as written. tools/wjh/scaffold.test.mjs
// writes it into a copy of the repository and typechecks and runs the contract
// on the result, so an interface change that breaks the scaffold fails there.

/** A slug is a folder, a route segment and a catalog key: lower case, digits and dashes, starting with a letter. */
export const SLUG_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/

/** The names every template uses, from the slug: `wjh-scratch` is wjhScratch, WJH_SCRATCH, WjhScratch. */
export interface Names {
  slug:   string;
  title:  string;
  camel:  string;
  upper:  string;
  pascal: string;
}

export function namesOf (slug: string, title: string): Names {
  const words = slug.split('-')
  const camel = words.map((w, i) => i === 0 ? w : w[0].toUpperCase() + w.slice(1)).join('')
  return {
    slug,
    title,
    camel,
    upper:  slug.toUpperCase().replace(/-/g, '_'),
    pascal: camel[0].toUpperCase() + camel.slice(1),
  }
}

/** Every file of the journey's folder, by its path relative to the folder. */
export function journeyFiles (n: Names): Record<string, string> {
  return {
    'meta.ts':       metaTs(n),
    'journey.ts':    journeyTs(n),
    'timeline.ts':   timelineTs(n),
    'uniforms.ts':   uniformsTs(n),
    'kinematics.ts': kinematicsTs(n),
    'shader.ts':     shaderTs(n),
    'look.ts':       lookTs(n),
    'preview.ts':    previewTs(n),
  }
}

/** The spec every journey has at docs/journeys/<slug>.md. */
export function specMd (n: Names): string {
  return `# ${n.title} — Scene Specification

A scaffold from \`bun run wjh new\`. Replace this with the journey's own
specification: what it shows, its route, and the constants a change must keep.

## Route

| Quantity | Value | Notes |
| --- | --- | --- |
| Speed | 1 m/s | \`${n.upper}_SPEED\` in \`timeline.ts\` |
| Lap | 40 m, two rooms of 20 m | \`${n.upper}_TIMELINE\` |
| Ending | the signal goes after two laps | \`laps\` ending |

## Picture

One fragment shader (\`shader.ts\`), assembled by \`program\` from one chunk and
\`main\`: a raymarched sphere the camera drifts past, lit from one side. The
simulation's uniforms (\`uniforms.ts\`) carry the position, the progress through
the lap and the section.
`
}

function metaTs (n: Names): string {
  return `// What the index and the title card know about this journey: light, so the
// index can list every journey without loading any of them.

import type { JourneyMeta } from '𐕣/journey/definition'
import { ${n.camel}Preview } from './preview'

const meta: JourneyMeta = {
  slug:     '${n.slug}',
  title:    '${n.title}',
  tagline:  'A scaffold from wjh new: replace this line.',
  tags:     [ 'raymarch' ],
  accent:   '#9fd8ff',
  gradient: [ '#000000', '#111111' ],
  poster:   '',
  preview:  ${n.camel}Preview,
}

export default meta
`
}

function journeyTs (n: Names): string {
  return `// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𐕣/journey/definition'
import { raymarch } from '𐕣/journey/render'
import { create${n.pascal}Simulation } from './kinematics'
import { ${n.camel}Look } from './look'
import meta from './meta'
import { ${n.camel}Frag } from './shader'
import { ${n.upper}_TIMELINE } from './timeline'

const ${n.camel} = defineJourney({
  meta,
  render:           raymarch(${n.camel}Frag, { look: ${n.camel}Look }),
  createSimulation: create${n.pascal}Simulation,
  timeline:         ${n.upper}_TIMELINE,
  continuity:       { uSection: 'step', uProgress: 'step' }, // indices and a wrap at the lap boundary: discrete by design
  cues:             { entry: { lap: 1 }, exit: 'signal', seam: { colour: [ 0.02, 0.03, 0.05 ], fog: 0.6, shape: 'void' }}, // the late broadcast: tuned in at lap 1, offered when the signal goes, torn away to the sky's dark
})

export default ${n.camel}
`
}

function timelineTs (n: Names): string {
  return `// The route's structure, declared once (𐕣/journey/timeline). Position is metres.

import type { TimelineSpec } from '𐕣/journey/timeline'

/** The walk's speed, metres per second of journey time. */
export const ${n.upper}_SPEED = 1

/** One lap of two rooms; the signal goes after two laps. */
export const ${n.upper}_TIMELINE: TimelineSpec = {
  lap: [
    { name: 'THE FIRST ROOM', length: 20 },
    { name: 'THE CORRIDOR', length: 20 },
  ],
  ending:     { kind: 'laps', laps: 2 },
  word:       'LOOP',
  bareFirst:  true,
  numbering:  'SECTION',
}
`
}

function uniformsTs (n: Names): string {
  return `// What the simulation emits and the shader declares, in the shader's order.

import { float, uniformBlock } from '𐕣/glsl/uniforms'

export const ${n.upper}_UNIFORMS = uniformBlock({
  uPosition: float(),
  uProgress: float(),
  uSection:  float(),
})
`
}

function kinematicsTs (n: Names): string {
  return `// The simulation: the walk along the route. A position that only grows; the
// engine folds it into laps and sections (𐕣/journey/timeline), so this only
// keeps the uniforms the picture reads. Its state is one number, which is what
// the snapshot carries: a seek through snapshots restores it bit for bit.

import type { Uniforms } from '𐕣/glsl/uniforms'
import { createTrack } from '𐕣/journey/timeline'
import type { Place } from '𐕣/journey/timeline'
import type { JourneySimulation, Writable } from '𐕣/journey/types'
import { ${n.upper}_SPEED, ${n.upper}_TIMELINE } from './timeline'
import { ${n.upper}_UNIFORMS } from './uniforms'

/** Everything \`step\` carries from one call to the next. */
interface WalkState {
  distance: number;
}

/** What the look and a soundtrack read of the walk (\`JourneySimulation.state\`): typed, filled in place. */
export interface WalkView {
  readonly distance: number;
}

export function create${n.pascal}Simulation (): JourneySimulation<WalkState, WalkView> {
  const track = createTrack(${n.upper}_TIMELINE)
  const place: Place = { lap: 0, section: 0, progress: 0, within: 0, ending: false }
  const out = ${n.upper}_UNIFORMS.create()
  const view: Writable<WalkView> = { distance: 0 }
  let distance = 0

  return {
    step (dt) {
      distance += ${n.upper}_SPEED * dt
    },

    position: () => distance,

    uniforms (): Uniforms<typeof ${n.upper}_UNIFORMS> {
      track.locate(distance, place)
      out.uPosition = distance
      out.uProgress = place.progress
      out.uSection  = place.section
      return out
    },

    state () {
      view.distance = distance
      return view
    },

    snapshot: () => ({ distance }),

    restore (saved) {
      distance = saved.distance
    },
  }
}
`
}

function shaderTs (n: Names): string {
  return `// The picture: one raymarched sphere, lit from one side. Assembled by program
// (docs/pipeline.md, "Assembling a program"): the uniform block, the scene chunk,
// then main. The program is ES 3.00; its chunk and main are written in ES 1.00
// and converted by program's es300.

import { chunk } from '𐕣/glsl/chunk'
import { program } from '𐕣/glsl/program'
import { ${n.upper}_UNIFORMS } from './uniforms'

const SCENE = chunk('${n.slug}/scene', \`
uniform vec2 iResolution;
uniform float iTime;

float map (vec3 p) {
  return length(p - vec3(0.0, 0.0, 4.0)) - 1.0;
}
\`)

export const ${n.camel}Frag = program({
  dialect:   '300',
  stage:     'fragment',
  precision: 'highp',
  uniforms:  ${n.upper}_UNIFORMS,
  chunks:    [ SCENE ],
  main:      \`
void main () {
  vec2 uv = (2.0 * gl_FragCoord.xy - iResolution) / iResolution.y;
  vec3 ro = vec3(0.0, 0.0, uProgress * 2.0);
  vec3 rd = normalize(vec3(uv, 1.6));

  float t = 0.0;
  bool hit = false;
  for (int i = 0; i < 64; i++) {
    float d = map(ro + rd * t);
    if (d < 0.002) { hit = true; break; }
    t += d;
    if (t > 16.0) break;
  }

  vec3 sky = mix(vec3(0.02, 0.03, 0.05), vec3(0.18, 0.24, 0.34), uv.y * 0.5 + 0.5);
  vec3 col = sky;
  if (hit) {
    vec3 p = ro + rd * t;
    vec2 e = vec2(0.001, 0.0);
    vec3 n = normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx)));
    float diff = max(dot(n, normalize(vec3(0.5, 0.8, -0.6))), 0.0);
    col = vec3(0.9, 0.55, 0.3) * (0.15 + diff) * (0.8 + 0.2 * uSection);
  }
  gl_FragColor = vec4(col, 1.0);
}
\`,
})
`
}

function lookTs (n: Names): string {
  return `// The finishing, as the shared film takes it (docs/pipeline.md).

import type { Look } from '𐕣/gl/look'

export const ${n.camel}Look: Partial<Look> = {
  tone:  'aces',
  gamma: [ 2.2, 2.2, 2.2 ] as const,
}
`
}

function previewTs (n: Names): string {
  return `// The index's channel for this journey: GLSL ES 1.00, self-driving from iTime
// alone (the index attaches no simulation).

export const ${n.camel}Preview = /* glsl */\`
  precision highp float;
  uniform vec2 iResolution;
  uniform float iTime;

  void main() {
    vec2 uv = (gl_FragCoord.xy * 2.0 - iResolution) / iResolution.y;
    float r = length(uv - vec2(sin(iTime * 0.5) * 0.3, 0.0));
    vec3 col = mix(vec3(0.9, 0.55, 0.3), vec3(0.02, 0.03, 0.05), smoothstep(0.3, 0.5, r));
    gl_FragColor = vec4(col, 1.0);
  }
\`
`
}
