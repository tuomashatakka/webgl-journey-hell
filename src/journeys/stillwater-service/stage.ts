// What the rooms and props are made of, and the builder that batches them.
//
// One draw per material (and per lap gate), so a room of a few hundred boxes is
// a dozen draws. Surfaces from the Δ library carry their layer; the rest are
// procedural kinds the world shader knows by number.

import { createMeshBuilder } from '𐕣/geometry/meshBuilder'
import type { MeshBuilder } from '𐕣/geometry/meshBuilder'
import { createMesh } from '𐕣/gl/mesh'
import type { Mesh } from '𐕣/gl/mesh'
import { MAT } from '𐕣/delta/manifest'


/** Procedural kinds, mirrored as constants in the world shader. */
export const KIND = { library: 0, lamp: 1, carpet: 2, glass: 3, ceiling: 4, paint: 5, rubber: 6, water: 7, spray: 8, mosaic: 9, cladding: 10, plates: 11, mesh: 12, fabric: 13, gypsum: 14, troffer: 15, screen: 16 } as const

const MATERIALS = {
  wallTile:   library('TILE', [ 0.92, 0.97, 0.95 ]),
  poolTile:   library('TILE', [ 0.42, 0.78, 0.8 ]),
  // Under the water, where its colour belongs: the basin floor is a pool mosaic.
  poolFloor:  library('MOSAIC', [ 0.72, 0.8, 0.8 ]),
  deck:       library('FLOOR', [ 0.86, 0.86, 0.82 ]),
  terrazzo:   library('TERRAZZO', [ 0.9, 0.92, 0.9 ]),
  shuttered:  library('PANEL'),
  concrete:   library('CONCRETE', [ 0.86, 0.88, 0.88 ]),
  steel:      library('STEEL', [ 0.9, 0.9, 0.88 ]),
  galvanised: library('STEEL', [ 0.62, 0.66, 0.68 ], 0.45),
  timber:     library('PLANKS', [ 0.86, 0.8, 0.72 ]),
  plaster:    library('PLASTER', [ 0.92, 0.88, 0.8 ]),
  hazard:     library('HAZARD'),
  sand:       library('SAND', [ 0.86, 0.84, 0.78 ]),
  rock:       library('ROCK', [ 0.6, 0.62, 0.62 ]),
  lamp:       { kind: KIND.lamp, tint: [ 0.88, 1, 0.86 ]},
  coldLamp:   { kind: KIND.lamp, tint: [ 0.8, 0.97, 0.9 ]},
  redLamp:    { kind: KIND.lamp, tint: [ 1, 0.16, 0.08 ]},
  carpet:     { kind: KIND.carpet, tint: [ 0.33, 0.33, 0.28 ]},
  glass:      { kind: KIND.glass, tint: [ 0.62, 0.72, 0.72 ]},
  ceiling:    { kind: KIND.ceiling, tint: [ 0.86, 0.84, 0.78 ]},
  partition:  { kind: KIND.fabric, tint: [ 0.38, 0.42, 0.43 ]},
  spandrel:   { kind: KIND.paint, tint: [ 0.4, 0.42, 0.42 ], rough: 0.6 },
  gypsum:     { kind: KIND.gypsum, tint: [ 0.66, 0.65, 0.58 ], rough: 0.7 },
  troffer:    { kind: KIND.troffer, tint: [ 0.8, 0.97, 0.9 ]},
  screen:     { kind: KIND.screen, tint: [ 0.25, 0.95, 0.6 ]},
  darkGlass:  { kind: KIND.paint, tint: [ 0.025, 0.032, 0.03 ], rough: 0.12 },
  laminate:   { kind: KIND.paint, tint: [ 0.56, 0.5, 0.4 ], rough: 0.4 },
  putty:      { kind: KIND.paint, tint: [ 0.5, 0.48, 0.41 ], rough: 0.5 },
  upholstery: { kind: KIND.fabric, tint: [ 0.1, 0.14, 0.18 ]},
  laneLine:   { kind: KIND.paint, tint: [ 0.03, 0.08, 0.16 ], rough: 0.35 },
  laneRed:    { kind: KIND.paint, tint: [ 0.62, 0.06, 0.05 ], rough: 0.5 },
  laneBlue:   { kind: KIND.paint, tint: [ 0.05, 0.2, 0.55 ], rough: 0.5 },
  white:      { kind: KIND.paint, tint: [ 0.8, 0.8, 0.78 ], rough: 0.45 },
  yellow:     { kind: KIND.paint, tint: [ 0.75, 0.55, 0.08 ], rough: 0.5 },
  navy:       { kind: KIND.paint, tint: [ 0.04, 0.07, 0.14 ], rough: 0.55 },
  rubber:     { kind: KIND.rubber, tint: [ 0.07, 0.075, 0.08 ]},
  poolWater:  { kind: KIND.water, tint: [ 0.2, 0.55, 0.55 ]},
  floodWater: { kind: KIND.water, tint: [ 0.25, 0.22, 0.14 ]},
  spray:      { kind: KIND.spray, tint: [ 0.9, 0.94, 0.93 ]},
  mosaic:     { kind: KIND.mosaic, tint: [ 0.84, 0.88, 0.88 ], rough: 0.3 },
  cladding:   { kind: KIND.cladding, tint: [ 0.64, 0.66, 0.62 ], rough: 0.5 },
  plates:     { kind: KIND.plates, tint: [ 0.1, 0.105, 0.11 ], rough: 0.5 },
  mesh:       { kind: KIND.mesh, tint: [ 0.2, 0.22, 0.22 ]},
  frame:      { kind: KIND.paint, tint: [ 0.3, 0.37, 0.36 ], rough: 0.5 },
  stainless:  { kind: KIND.paint, tint: [ 0.46, 0.48, 0.49 ], rough: 0.32 },
  caseGrey:   { kind: KIND.paint, tint: [ 0.17, 0.18, 0.19 ], rough: 0.5 },
  carton:     { kind: KIND.paint, tint: [ 0.42, 0.29, 0.17 ], rough: 0.95 },
  caseTan:    { kind: KIND.paint, tint: [ 0.2, 0.115, 0.06 ], rough: 0.55 },
  caseRed:    { kind: KIND.paint, tint: [ 0.13, 0.04, 0.035 ], rough: 0.5 },
  caseGreen:  { kind: KIND.paint, tint: [ 0.08, 0.1, 0.075 ], rough: 0.6 },
} satisfies Record<string, Material>

/**
 * The longest piece of anything built, metres. The warp moves vertices, and
 * the flume is swept in short steps: a floor of one 30 m quad stays flat while
 * the trough over it bends, and comes up through it. Capped per side for the
 * sea bed and the colossi, which are hundreds of metres across.
 */
const PIECE = 2

const PIECES_MAX = 14

/**
 * Thinner than this, metres, a box keeps its edges sharp, 12 triangles for 44:
 * its chamfer is under a pixel from anywhere but on top of it. Clutter is never
 * met closer than a desk away, so more of it goes without.
 */
const BEVEL_MIN = { built: 0.01, clutter: 0.05 } as const

interface Material {
  kind:   number;
  layer?: number;
  tint:   [number, number, number];
  rough?: number;
}

export type MaterialKey = keyof typeof MATERIALS

export interface Style {
  mat: MaterialKey;

  /** Rides the carousel instead of standing still. */
  carried?:  boolean;
  firstLap?: number;
  lastLap?:  number;

  /** Drawn only while the eye is this near in plan (set by `clutter`). */
  near?: Near;
}

/** A point in plan and how far from it a thing is still worth drawing, metres. */
export interface Near {
  x:     number;
  z:     number;
  range: number;
}

export interface Batch {
  mesh:     Mesh;
  style:    Style;
  material: Material;
}

type V3 = [number, number, number]

export type Stage = ReturnType<typeof createStage>

/**
 * A box with its edges chamfered: nothing built is knife-sharp, and an edge
 * that catches the light is half of what makes a box read as a made thing.
 * Each face keeps its own normal on its own vertices, so the chamfer strips
 * and corner triangles between faces interpolate from one normal to the next
 * and shade like a rounded edge. Sides longer than PIECE are cut into pieces,
 * the same cuts on every face that shares them, so it bends without opening.
 * 24 vertices and 44 triangles where nothing is cut. Up to 1.5 cm, never more
 * than 30 % of the thinnest side, and none under `bevelMin`. `yaw` turns it about its own upright.
 */
function bevelBox (g: MeshBuilder, c: V3, h: V3, yaw: number, bevelMin: number): void {
  const sharp = Math.min(...h) * 2 < bevelMin
  const r     = sharp ? 0 : Math.min(0.015, 0.3 * Math.min(...h))
  const cuts  = h.map(half => Math.min(PIECES_MAX, Math.ceil(half * 2 / PIECE)))
  const cy    = Math.cos(yaw)
  const sy    = Math.sin(yaw)
  const turn  = ([ x, y, z ]: number[]): V3 => [ x * cy + z * sy, y, z * cy - x * sy ]
  const index = new Map<string, number>()
  // The vertex of face `axis` at cut `k` along each side (0 or its last along its own axis).
  const at = (axis: number, k: V3): number => {
    const key = `${axis}/${k.join('/')}`
    let i     = index.get(key)
    if (i === undefined) {
      const side = [ 0, 1, 2 ].map(d => k[d] / cuts[d] * 2 - 1)
      const p    = turn(side.map((v, d) => v * (d === axis ? h[d] : h[d] - r)))
      const n    = turn(side.map((v, d) => d === axis ? v : 0))
      i          = g.vertex(c[0] + p[0], c[1] + p[1], c[2] + p[2], n[0], n[1], n[2], 0, 0)
      index.set(key, i)
    }
    return i
  }
  const quad = (a: number, b: number, d: number, e: number) => {
    g.face(a, b, d)
    g.face(a, d, e)
  }
  for (let a = 0; a < 3; a++) {
    const u     = (a + 1) % 3
    const w     = (a + 2) % 3
    const place = (ka: number, ku: number, kw: number): V3 => {
      const v: V3 = [ 0, 0, 0 ]
      v[a]        = ka
      v[u]        = ku
      v[w]        = kw
      return v
    }
    for (const ka of [ 0, cuts[a] ])
      for (let kw = 0; kw < cuts[w]; kw++) {
        // The face itself, then the chamfer along its edges with the next axis round.
        for (let ku = 0; ku < cuts[u]; ku++)
          quad(at(a, place(ka, ku, kw)), at(a, place(ka, ku + 1, kw)), at(a, place(ka, ku + 1, kw + 1)), at(a, place(ka, ku, kw + 1)))
        for (const ku of sharp ? [] : [ 0, cuts[u] ]) {
          const e = [ place(ka, ku, kw), place(ka, ku, kw + 1) ]
          quad(at(a, e[0]), at(a, e[1]), at(u, e[1]), at(u, e[0]))
        }
      }
  }
  if (sharp)
    return
  // A triangle at every corner, between its three faces.
  for (const x of [ 0, cuts[0] ])
    for (const y of [ 0, cuts[1] ])
      for (const z of [ 0, cuts[2] ])
        g.face(at(0, [ x, y, z ]), at(1, [ x, y, z ]), at(2, [ x, y, z ]))
}

function library (id: string, tint: [number, number, number] = [ 1, 1, 1 ], rough?: number): Material {
  return { kind: KIND.library, layer: MAT[id], tint, rough }
}

export function createStage () {
  const groups = new Map<string, { geometry: MeshBuilder; style: Style }>()

  let near: Near | undefined

  function geometry (style: Style | MaterialKey): MeshBuilder {
    const s   = { ...typeof style === 'string' ? { mat: style } : style, near }
    const key = [ s.mat, s.carried, s.firstLap, s.lastLap, near?.x, near?.z ].join('/')
    let group = groups.get(key)
    if (!group) {
      group = { style: s, geometry: createMeshBuilder() }
      groups.set(key, group)
    }
    return group.geometry
  }

  /**
   * Whatever `build` adds is small stuff inside a room: batched apart, and not
   * drawn from further off than the haze and its size let it be told apart.
   */
  function clutter (from: Near, build: () => void): void {
    near = from
    build()
    near = undefined
  }

  /** An axis-aligned box by centre and full size, its edges eased (see `bevelBox`), turned by `yaw` about its upright. */
  function box (style: Style | MaterialKey, center: V3, size: V3, yaw = 0): void {
    bevelBox(geometry(style), center, [ size[0] / 2, size[1] / 2, size[2] / 2 ], yaw, near ? BEVEL_MIN.clutter : BEVEL_MIN.built)
  }

  /** A box from its minimum corner to its maximum one. */
  function span (style: Style | MaterialKey, min: V3, max: V3): void {
    box(style, [ (min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2 ],
        [ max[0] - min[0], max[1] - min[1], max[2] - min[2] ])
  }

  /** A round bar between two points, cut as a box is. */
  function bar (style: Style | MaterialKey, a: V3, b: V3, radius: number, sides = 8): void {
    const vertical = Math.abs(b[1] - a[1]) > 0.9 * Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const up       = vertical ? [ 1, 0, 0 ] : [ 0, 1, 0 ]
    const cuts     = Math.min(PIECES_MAX, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / PIECE))
    const path     = Array.from({ length: cuts + 1 }, (_, i) => [ ...a.map((v, k) => v + (b[k] - v) * i / cuts), ...up ])
    geometry(style).tube(path, radius, sides)
  }

  /**
   * A profile of [ radius, height ] turned about the upright through (x, z),
   * smooth round it and hard between its segments. Run the profile up the
   * outside and in over the top: the normals point left of the way it runs.
   */
  function turned (style: Style | MaterialKey, x: number, z: number, profile: [number, number][], sides: number): void {
    const g = geometry(style)
    for (let k = 1; k < profile.length; k++) {
      const [ r0, y0 ] = profile[k - 1]
      const [ r1, y1 ] = profile[k]
      const l          = Math.hypot(r1 - r0, y1 - y0) || 1
      const out        = (y1 - y0) / l
      const up         = (r0 - r1) / l
      let last         = -1
      for (let i = 0; i <= sides; i++) {
        const s = Math.sin(i / sides * Math.PI * 2)
        const c = Math.cos(i / sides * Math.PI * 2)
        const a = g.vertex(x + s * r0, y0, z + c * r0, s * out, up, c * out, 0, 0)
        const b = g.vertex(x + s * r1, y1, z + c * r1, s * out, up, c * out, 0, 0)
        if (last >= 0) {
          g.face(last, a, b)
          g.face(last, b, last + 1)
        }
        last = a
      }
    }
  }

  return {
    geometry,
    box,
    span,
    bar,
    turned,
    clutter,
    upload (gl: WebGL2RenderingContext): Batch[] {
      return Array.from(groups.values(), ({ style, geometry: mesh }) => ({
        style,
        material: MATERIALS[style.mat],
        mesh:     createMesh(gl, mesh),
      }))
    },
  }
}
