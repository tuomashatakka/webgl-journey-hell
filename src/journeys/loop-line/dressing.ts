// THE LOOP LINE — furnishing the bays.
//
// Where every prop goes, every lamp hangs and every headwall stands, as plain
// data for scene.ts to upload once. Nothing here touches GL.
//
// Placement is always relative to the curve's transported frame at an arc
// length: (s, right, up), so a prop sits square to the track wherever the
// track goes and the same dressing code serves a straight and a curve. An
// instance is sixteen floats — position and three scales, forward, up, and
// (s, bay, seed, tint) — because a building needs its own width, height and
// depth, and because the fog in the shader is looked up by arc length, not by
// distance from anything.
//
// Lamps are returned rather than drawn, because one list feeds two things: the
// instanced fittings and the light uniforms. Those two disagreeing is how you
// get a pool of light thrown by nothing.

import { cloneFrame, newFrame } from '𐕣/geometry/curve'
import { mulberry32 } from '𐕣/math/rng'
import type { ClosedCurve, Frame, Vec3 } from '𐕣/geometry/curve'
import { BAYS, Theme } from './stations'
import type { BaySpan, Circuits } from './stations'
import { TIE_PITCH } from './geometry/units'
import { CLIFF_ARM, CLIFF_LAMPS, cliffRelief } from './geometry/cliff'
import { ANNEX, HALL, VIADUCT, portalFor } from './geometry/profiles'
import type { SurfaceKey } from './geometry/surfaces'

/** Floats per instance: (pos, sx), (fwd, sy), (up, sz), (s, bay, seed, tint). */
export const INSTANCE_FLOATS = 16

// Lamp colours, linear, before power.
const WARM_WHITE: [ number, number, number ] = [ 1, 0.86, 0.68 ]
const TUNGSTEN: [ number, number, number ]   = [ 1, 0.62, 0.3 ]
const SODIUM: [ number, number, number ]     = [ 1, 0.52, 0.16 ]
const GREENISH: [ number, number, number ]   = [ 0.7, 1, 0.84 ]
const COLD: [ number, number, number ]       = [ 0.52, 0.74, 1 ]
const RED: [ number, number, number ]        = [ 1, 0.1, 0.06 ]

/** THE CUT's counterfort pitch, metres of arc length. The shader's weep stains keep to it. */
const BUTTRESS_PITCH = 6.5

/** Where a row of cabinets stands off the track's centre line, metres. */
const RACK_ROW = 5.3

export interface Lamp {
  x: number;
  y: number;
  z: number;

  /** Radiant intensity, linear HDR — colour times power. */
  r: number;
  g: number;
  b: number;

  /** Range: the light is windowed to zero here. */
  range: number;

  /** Failure order: a lamp is dead once the lap's lightFail passes this. */
  roll: number;
}

export interface Headwall {
  bay:   number;
  s:     number;
  frame: Frame;

  /** The wall's extent in its own (right, up) plane. */
  rect:    [ number, number, number, number ];
  surface: SurfaceKey;

  /** Openings, as polygons in the same plane. */
  holes: [ number, number ][][];
}

export interface Dressing {

  /** Unit name -> instance floats. */
  instances: Map<string, number[]>;
  lamps:     Lamp[];
}

interface PutOpts {
  yaw?:  number;
  sx?:   number;
  sy?:   number;
  sz?:   number;
  tint?: number;
  seed?: number;

  /** Extra offset along the track, metres. */
  dz?: number;

  /** World y to stand on, overriding the track-relative `u`. */
  y?: number;
}

class Dresser {
  private readonly f = newFrame()
  readonly out = new Map<string, number[]>()
  readonly lamps: Lamp[] = []

  constructor (
    readonly curve: ClosedCurve,
    readonly bay: number,
    readonly rand: () => number,
  ) {}

  frame (s: number): Frame {
    return this.curve.frameAtDistance(s, this.f)
  }

  /** Place `unit` at (s, r, u) in the track's frame. */
  put (unit: string, s: number, r: number, u: number, o: PutOpts = {}): Vec3 {
    const f  = this.frame(s)
    const dz = o.dz ?? 0
    const x  = f.pos.x + f.right.x * r + f.up.x * u + f.forward.x * dz
    let y    = f.pos.y + f.right.y * r + f.up.y * u + f.forward.y * dz
    const z  = f.pos.z + f.right.z * r + f.up.z * u + f.forward.z * dz
    if (o.y !== undefined)
      y = o.y

    // Yaw about up. Left is up x forward, which is -right.
    const yaw = o.yaw ?? 0
    const c   = Math.cos(yaw),
      sn      = Math.sin(yaw)
    const fx  = f.forward.x * c - f.right.x * sn
    const fy  = f.forward.y * c - f.right.y * sn
    const fz  = f.forward.z * c - f.right.z * sn

    let arr = this.out.get(unit)
    if (!arr) {
      arr = []
      this.out.set(unit, arr)
    }
    arr.push(
      x, y, z, o.sx ?? 1,
      fx, fy, fz, o.sy ?? 1,
      f.up.x, f.up.y, f.up.z, o.sz ?? 1,
      s, this.bay, o.seed ?? this.rand(), o.tint ?? 0,
    )
    return { x, y, z }
  }

  lamp (s: number, r: number, u: number, rgb: [ number, number, number ], power: number, range: number, dz = 0): Lamp {
    const f          = this.frame(s)
    const lamp: Lamp = {
      x:    f.pos.x + f.right.x * r + f.up.x * u + f.forward.x * dz,
      y:    f.pos.y + f.right.y * r + f.up.y * u + f.forward.y * dz,
      z:    f.pos.z + f.right.z * r + f.up.z * u + f.forward.z * dz,
      r:    rgb[0] * power,
      g:    rgb[1] * power,
      b:    rgb[2] * power,
      range,
      roll: this.rand(),
    }
    this.lamps.push(lamp)
    return lamp
  }
}

/**
 * Track for one stretch of one circuit: sleepers, rails, conductor rail.
 * `skip` lets the chord's track hold off until it has diverged far enough not
 * to stand in the main line's sleepers.
 */
function layTrack (
  d: Dresser, s0: number, s1: number, wood: boolean,
  skip?: (s: number) => { sleepers: boolean; rails: boolean },
): void {
  for (let s = s0; s < s1; s += TIE_PITCH) {
    const k = skip?.(s) ?? { sleepers: true, rails: true }
    if (k.sleepers)
      d.put(wood ? 'sleeperWood' : 'sleeperConcrete', s, 0, 0,
            { yaw: (d.rand() - 0.5) * 0.03, dz: (d.rand() - 0.5) * 0.04 })
    if (k.rails) {
      d.put('rail', s, 0, 0, { seed: 0.5 })
      d.put('conductor', s, 0, 0, { seed: 0.5 })
    }
  }
}

/** Is this world point clear of every track by `gap` metres? */
function clearOfTracks (c: Circuits, p: Vec3, s: number, gap: number): boolean {
  for (const curve of [ c.main, c.alt ])
    for (let k = -14; k <= 14; k++) {
      const q = curve.pointAtDistance(s + k * 2)
      if (Math.hypot(q.x - p.x, q.z - p.z) < gap && Math.abs(q.y - p.y) < 6)
        return false
    }
  return true
}

/**
 * Furnish one bay of the main circuit (or the chord, on alt). Everything is
 * placed from the bay's own frames, so it lands where the shell was swept.
 */
export function dressBay (c: Circuits, span: BaySpan, onAlt: boolean, seed: number): Dressing {
  const curve      = onAlt ? c.alt : c.main
  const bay        = span.bay
  const d          = new Dresser(curve, bay.id, mulberry32(seed))
  const { s0, s1 } = span
  const R          = d.rand

  const woodTrack = bay.theme === Theme.CUT || bay.theme === Theme.DEPOT ||
    bay.theme === Theme.TRESTLE || bay.theme === Theme.CHORD || bay.theme === Theme.VIADUCT

  if (bay.theme !== Theme.CHORD)
    layTrack(d, s0, s1, woodTrack)

  switch (bay.theme) {
    case Theme.STATION: {
      for (let s = s0 + 4.5; s < s1 - 3; s += 9) {
        d.put('column', s, 4.7, 0.92)
        d.put('columnCap', s, 4.7, 0.92)
      }
      for (let s = s0 + 9; s < s1 - 6; s += 9) {
        d.put('benchSlats', s, 7.4, 0.92)
        d.put('benchLegs', s, 7.4, 0.92)
      }
      for (let s = s0 + 13.5; s < s1 - 9; s += 27) {
        d.put('roundelRing', s, 9.56, 3.9, { yaw: Math.PI / 2 })
        d.put('roundelDisc', s, 9.56, 3.9, { yaw: Math.PI / 2 })
        d.put('roundelBar', s, 9.53, 3.9, { yaw: Math.PI / 2 })
      }
      for (let s = s0 + 5; s < s1 - 3; s += 5.5) {
        const tint = Math.floor(R() * 8)
        d.put('posterFrame', s, -3.69, 2.4)
        d.put('poster', s, -3.67, 2.4, { tint })
      }
      // Every glowing fitting carries its own lamp's roll as its seed, so the
      // tube and the light it throws fail on the same lap.
      for (let s = s0 + 3; s < s1 - 1; s += 6.2)
        for (const [ r, ds ] of [[ 1.6, 0 ], [ 6.6, 3.1 ]]) {
          const lamp = d.lamp(s + ds, r, 5.9, WARM_WHITE, 7, 16)
          d.put('fluoroBody', s + ds, r, 6.2)
          d.put('fluoroTube', s + ds, r, 6.2, { seed: lamp.roll })
        }
      break
    }

    case Theme.TUBE: {
      for (let s = s0 + 0.6; s < s1; s += 1.25)
        d.put('rib', s, 0, 0)
      for (let s = s0 + 7; s < s1 - 2; s += 16) {
        const lamp = d.lamp(s, -2.4, 2.3, TUNGSTEN, 2.4, 12)
        d.put('bulkBody', s, -2.72, 2.3)
        d.put('bulkGlass', s, -2.72, 2.3, { seed: lamp.roll })
      }
      break
    }

    case Theme.CONCOURSE: {
      const { left, right, well, floor, deck, depth } = HALL

      const floorEnd =  s1 - HALL.floorEnd
      // Shuttered shops under the galleries, a fascia lit over each shutter.
      for (let s = s0 + 3; s < s1 - 3; s += 5.6) {
        d.put('shutter', s, right - 0.08, floor)
        d.put('shopSign', s, right - 0.2, floor - 0.8, { tint: Math.floor(R() * 8) })
        d.put('shutter', s + 2.8, left + 0.08, floor)
        d.put('shopSign', s + 2.8, left + 0.2, floor - 0.8, { tint: Math.floor(R() * 8) })
      }
      // Balustrades: along both galleries, and round the track well as far
      // as the right floor goes, then across its end.
      for (let s = s0 + 1; s < s1; s += 2.1) {
        for (const r of [ right - depth + 0.05, left + depth - 0.05 ]) {
          d.put('railPost', s, r, deck)
          d.put('railTop', s, r, deck)
        }
        for (const r of [ -well - 0.05, well + 0.05 ]) {
          if (r > 0 && s > floorEnd - 1.2)
            continue
          d.put('railPost', s, r, floor)
          d.put('railTop', s, r, floor)
        }
      }
      for (let r = well + 1.1; r < right - 3; r += 2.1) {
        d.put('railPost', floorEnd - 0.1, r, floor, { yaw: Math.PI / 2 })
        d.put('railTop', floorEnd - 0.1, r, floor, { yaw: Math.PI / 2 })
      }
      // A rib every bay, a column under each gallery front on the rib's line,
      // and the pendants on every other rib.
      for (let s = s0 + 7; s < s1 - 2; s += 7.5) {
        d.put('vaultRib', s, 0, 0)
        for (const r of [ right - depth + 0.55, left + depth - 0.55 ])
          d.put('hallColumn', s, r, 0)
      }
      for (let s = s0 + 7; s < s1; s += 15)
        for (const r of [ -1.5, 13.5 ]) {
          const lamp = d.lamp(s, r, 9.9, WARM_WHITE, 26, 36)
          d.put('pendantRod', s, r, 10.3)
          d.put('pendantShade', s, r, 10.3)
          d.put('pendantGlobe', s, r, 10.3, { seed: lamp.roll })
        }
      // The points, and the machine that throws them, where you can see it.
      d.put('pointMachine', c.junctionS, -2.1, -0.38)
      d.put('signalPost', c.junctionS - 14, -2.4, -0.38)
      d.put('signalLens', c.junctionS - 14, -2.4, -0.38, { tint: 1 })
      break
    }

    case Theme.CUT: {
      // Everything on the walls keeps to one 6.5 m grid in arc length, which
      // the shader's weathering shares: counterforts on it, weep holes halfway
      // between, and an overbridge over a counterfort's place instead of one.
      const grid              = Math.ceil((s0 + 6) / BUTTRESS_PITCH) * BUTTRESS_PITCH
      const bridges: number[] = []
      for (let s = grid + 6 * BUTTRESS_PITCH; s < s1 - 30; s += 13 * BUTTRESS_PITCH)
        bridges.push(s)

      const walls = [[ 0, 0 ], [ 0, Math.PI ]]
      for (let s = grid; s < s1 - 3; s += BUTTRESS_PITCH)
        for (const [ r, yaw ] of walls) {
          d.put('weepPipe', s + BUTTRESS_PITCH / 2, r, 0, { yaw })
          if (bridges.some(b => Math.abs(b - s) < 5))
            continue
          d.put('buttress', s, r, 0, { yaw })
          d.put('buttressCap', s, r, 0, { yaw })
        }
      for (const s of bridges) {
        d.put('overbridgeGirder', s, 0, 0)
        d.put('overbridgeDeck', s, 0, 0)
        d.put('overbridgeRailing', s, 0, 0)
        d.put('overbridgeBearing', s, 0, 0)
      }
      for (let s = s0 + 1; s < s1; s += 2) {
        d.put('trough', s, -4.25, 0)
        d.put('trough', s, 4.25, 0)
      }
      for (let s = s0 + 24; s < s1 - 10; s += 70)
        d.put('locCase', s, Math.round((s - s0) / 70) % 2 ? 3.45 : -3.45, 0)
      for (let s = s0 + 1; s < s1; s += 1.6) {
        d.put('fencePost', s, -9.3, 0)
        d.put('fencePost', s, 9.3, 0)
      }
      for (let s = s0 + 60; s < s1; s += 130) {
        d.put('signalPost', s, -3.6, -0.38)
        d.put('signalLens', s, -3.6, -0.38, { tint: 2 })
      }
      d.put('portalStone', s1, 0, 0)
      break
    }

    case Theme.ANNEX: {
      dressAnnex(d, c, span)
      break
    }

    case Theme.VIADUCT: {
      for (let s = s0 + 6; s < s1 - 4; s += 12) {
        d.put('pier', s, 0, 0)
        d.put('arch', s + 6, 0, 0)
      }
      for (let s = s0 + 10; s < s1; s += 26) {
        const side = Math.round((s - s0) / 26) % 2 ? 1 : -1
        const lamp = d.lamp(s, side * 2.75, 6.1, SODIUM, 9, 26)
        d.put('lampPost', s, side * 3.8, VIADUCT.coping, { yaw: side > 0 ? 0 : Math.PI })
        d.put('lampHead', s, side * 3.8, VIADUCT.coping, { yaw: side > 0 ? 0 : Math.PI, seed: lamp.roll })
      }
      buildCity(d, c, span)
      break
    }

    case Theme.STACKS: {
      // Cabinets in runs of eleven with a slot left out between runs: the gap
      // shows the service corridor behind the row. Tint 1 marks what walks.
      let slot = 0
      for (let s = s0 + 1.5; s < s1 - 1; s += 0.62, slot++) {
        if (slot % 12 === 11)
          continue
        // A rack's face is local +x, which is left: so the right-hand row
        // faces the aisle as placed and the left-hand row turns round.
        d.put('rack', s, -RACK_ROW, -0.38, { yaw: Math.PI, seed: R(), tint: 1 })
        d.put('rack', s, RACK_ROW, -0.38, { seed: R(), tint: 1 })
      }
      for (let s = s0 + 2; s < s1; s += 4) {
        const lamp = d.lamp(s, 0, 4.2, COLD, 2.6, 11)
        d.put('coldStrip', s, 0, 0, { seed: lamp.roll })
        d.put('coldBody', s, 0, 0)
      }
      for (let s = s0 + 4; s < s1; s += 8)
        d.put('stackBeam', s, 0, 0)
      break
    }

    case Theme.DEPOT: {
      const sidings = [ -16, -10.5, 6.5, 12, 17.5 ]
      for (const r of sidings)
        for (let s = s0 - 6; s < s1 + 6; s += TIE_PITCH * 1.4) {
          d.put('sleeperWood', s, r, -0.04)
          d.put('rail', s, r, -0.04, { seed: 0.5, sz: 1.4 })
        }
      for (const r of sidings)
        for (let s = s0 - 4; s < s1 + 4; s += 5.6)
          d.put('sidingBed', s, r, 0, { seed: 0.5 })
      // Parked sets, two to four cars, on some of the sidings.
      for (const r of sidings) {
        let s = s0 + R() * 30
        while (s < s1 - 20) {
          const cars = 2 + Math.floor(R() * 3)
          if (R() < 0.62)
            for (let k = 0; k < cars; k++) {
              const sc = s + k * 18.4
              d.put('carriage', sc, r, -0.04, { seed: R(), tint: R() })
              d.put('bogie', sc, r, -0.04)
              d.put('carriageFrame', sc, r, -0.04, { seed: 0.5 })
            }
          s += cars * 18.4 + 14 + R() * 26
        }
      }
      for (let s = s0 + 14; s < s1; s += 48)
        for (const r of [ -24, 26 ]) {
          const lamp = d.lamp(s, r * 0.94, 21.5, SODIUM, 120, 80)
          d.put('mast', s, r, -0.42)
          d.put('floodHead', s, r, -0.42, { seed: lamp.roll })
        }
      // The running shed, bay by bay. Its windows die with the yard's lamps.
      for (let s = s0 + 20; s < s1 - 30; s += 20.4) {
        for (const unit of [ 'shed', 'shedPlinth', 'shedRoof', 'shedFrame' ])
          d.put(unit, s, 46, -0.42, { seed: 0.5 })
        d.put('shedGlass', s, 46, -0.42, { seed: R() })
      }
      break
    }

    case Theme.TRESTLE: {
      for (let s = s0 + 3; s < s1; s += 6.5)
        d.put('bent', s, 0, -0.95)
      for (let s = s0 + 0.75; s < s1; s += 1.5) {
        d.put('trestleRailPost', s, 2.32, -0.3)
        d.put('trestleRailPost', s, -2.32, -0.3)
      }
      for (let s = s0 + 1.5; s < s1; s += 3) {
        d.put('trestleRail', s, 2.32, -0.3)
        d.put('trestleRail', s, -2.32, -0.3)
      }
      for (let s = s0 + 12; s < s1; s += 28) {
        const r    = Math.round((s - s0) / 28) % 2 ? 2.9 : -2.9
        const lamp = d.lamp(s, r, 2.3, RED, 3.4, 16)
        d.put('redPost', s, r, -0.3)
        d.put('redLamp', s, r, -0.3, { seed: lamp.roll })
      }
      // The cliff: obstruction lamps on arms out of the rock, and a pair of
      // bulkheads over the mouth. Each stands off the relief where it is.
      for (const [ left, up ] of CLIFF_LAMPS) {
        const dz   = -cliffRelief(left, up) - CLIFF_ARM
        const lamp = d.lamp(s1, -left, up, RED, 30, 40, dz)
        d.put('cliffArm', s1, -left, up - 2.6, { dz })
        d.put('redLamp', s1, -left, up - 2.6, { seed: lamp.roll, dz })
      }
      for (const r of [ -2.6, 2.6 ]) {
        const lamp = d.lamp(s1, r, 6.7, TUNGSTEN, 16, 26, -1.3)
        d.put('bulkBody', s1, r, 6.7, { yaw: -Math.PI / 2, dz: -0.85 })
        d.put('bulkGlass', s1, r, 6.7, { yaw: -Math.PI / 2, dz: -0.85, seed: lamp.roll })
      }
      break
    }
    case Theme.CHORD:
    default: {
      // Dead fittings: housings with nothing in them, every thirty metres.
      for (let s = s0 + 12; s < s1 - 6; s += 30)
        d.put('bulkBody', s, -3.05, 2.2)
      break
    }
  }

  return { instances: d.out, lamps: d.lamps }
}

/**
 * THE ANNEX, on one 7.5 m grid: a beam across the hall and a column under it in
 * every row, the lamps halfway between. The platform along the left wall has
 * what a station has, all of it out of use, and on the far road past the
 * rejoin a set stands where the water found it.
 */
function dressAnnex (d: Dresser, c: Circuits, span: BaySpan): void {
  const { s0, s1 }                                    = span
  const { left, right, deck, edge, ramp, rows, road } = ANNEX

  const wall  = left + 0.02
  const inner = (left + edge) / 2
  let k       = 0
  for (let s = s0 + 3.5; s < s1; s += 7.5, k++) {
    d.put('beam', s, (left + right) / 2, 0)
    d.put('pipeStrap', s, 0, 0)
    for (const r of rows) {
      const f = d.frame(s)
      const p = { x: f.pos.x + f.right.x * r, y: f.pos.y, z: f.pos.z + f.right.z * r }
      if (r > 0 && !clearOfTracks(c, p, s, 2.6))
        continue

      // Head and shaft break as one.
      const seed = d.rand()
      d.put('annexColumn', s, r, 0, { seed })
      d.put('annexHead', s, r, 0, { seed })
    }
    // A tube over the platform in every bay of the grid; over the track and
    // over the far road in turn.
    for (const r of [ inner - 0.4, k % 2 ? road + 0.4 : 0.2 ]) {
      const lamp = d.lamp(s + 3.75, r, 3.98, GREENISH, 3.6, 14)
      d.put('tubeTrough', s + 3.75, r, 0)
      d.put('tubeLight', s + 3.75, r, 0, { seed: lamp.roll })
    }
  }

  d.put('annexRamp', s0 + ramp, inner, 0, { yaw: Math.PI })
  d.put('annexRamp', s1 - ramp, inner, 0)

  // The platform's wall: posters in twos, a roundel, a shuttered way out.
  for (let s = s0 + ramp + 6; s < s1 - ramp - 8; s += 30) {
    for (const ds of [ 0, 2.6, 15 ]) {
      d.put('posterFrame', s + ds, wall, deck + 1.65)
      d.put('poster', s + ds, wall + 0.02, deck + 1.65, { tint: Math.floor(d.rand() * 8) })
    }
    for (const unit of [ 'roundelRing', 'roundelDisc', 'roundelBar' ])
      d.put(unit, s + 9, wall + 0.02, deck + 2, { yaw: -Math.PI / 2 })
    d.put('benchSlats', s + 9, left + 0.7, deck, { yaw: Math.PI })
    d.put('benchLegs', s + 9, left + 0.7, deck, { yaw: Math.PI })
    if (s + 24 < s1 - ramp)
      d.put('shutter', s + 21, wall, deck, { sy: 0.7 })

    const seed = d.rand()
    d.put('wayBoard', s + 5, edge - 1.15, 0, { seed })
    d.put('wayFrame', s + 5, edge - 1.15, 0)
  }

  // The far road, once the chord is out of its way, and the set left on it.
  const from = c.rejoinMainS + 6
  for (let s = from; s < s1 - 4; s += TIE_PITCH * 1.4) {
    d.put('sleeperWood', s, road, -0.04)
    d.put('rail', s, road, -0.04, { seed: 0.5, sz: 1.4 })
  }
  for (let i = 0; i < 4; i++) {
    const s = from + 16 + i * 18.4
    d.put('carriage', s, road, -0.04, { seed: d.rand(), tint: i === 2 ? 0.9 : 0.1 })
    d.put('bogie', s, road, -0.04)
    d.put('carriageFrame', s, road, -0.04, { seed: 0.5 })
  }
}

/**
 * The city under the viaduct: blocks on both sides out to a hundred-odd metres
 * at a common street level, a skyline beyond, and street lamps in rows. The
 * blocks are unit cubes scaled per instance; their windows are drawn in the
 * shader from the instance seed, so the city is a few hundred boxes.
 */
function buildCity (d: Dresser, c: Circuits, span: BaySpan): void {
  const R = d.rand
  let low = Infinity
  for (let s = span.s0; s < span.s1; s += 10)
    low = Math.min(low, d.frame(s).pos.y)

  const street = low - 15

  const s0 = span.s0 - 120
  const s1 = span.s1 + 60
  for (const side of [ -1, 1 ])
    for (const [ near, far, step, hMin, hMax ] of [
      [ 13, 34, 15, 6, 22 ],
      [ 38, 72, 19, 10, 38 ],
      [ 80, 140, 26, 16, 60 ],
      [ 170, 320, 40, 30, 110 ],
    ] as const)
      for (let s = s0; s < s1; s += step * (0.7 + R() * 0.6)) {
        const r   = side * (near + R() * (far - near))
        const f   = d.frame(s)
        const p   = { x: f.pos.x + f.right.x * r, y: street, z: f.pos.z + f.right.z * r }
        const w   = 9 + R() * (step * 0.9)
        const dep = 9 + R() * 14
        if (!clearOfTracks(c, p, s, Math.max(w, dep) * 0.75 + 7))
          continue

        const h     = hMin + R() * R() * (hMax - hMin)
        const brick = R() < 0.45
        const yaw   = (R() - 0.5) * 0.3
        d.put(brick ? 'buildingBrick' : 'building', s, r, 0,
              { y: street, sx: w, sy: h, sz: dep, yaw, seed: R(), tint: brick ? 1 : 0 })
        dressRoof(d, s, r, street + h, w, dep, yaw, brick)
      }

  // Street lamps: two rows along the streets either side of the viaduct.
  for (let s = s0; s < s1; s += 22)
    for (const r of [ -9.5, 9.5, -46, 46 ])
      d.put('streetLamp', s, r, 0, { y: street + 6 })
}

/**
 * What stands on a block's roof: a plant room or a lift overrun on most, a
 * timber water tank on some of the brick ones. Kept inside the roof's middle
 * half, so the small yaw a block is turned by cannot put one over its edge.
 */
function dressRoof (d: Dresser, s: number, r: number, roof: number,
  w: number, dep: number, yaw: number, brick: boolean): void {
  const R = d.rand
  if (R() < 0.7) {
    const sx = 2.2 + R() * Math.min(5, w * 0.3)
    const sz = 2.2 + R() * Math.min(6, dep * 0.3)
    d.put('roofPlant', s, r + (R() - 0.5) * (w - sx) * 0.5, 0,
          { y: roof, sx, sy: 1.8 + R() * 2.4, sz, yaw, dz: (R() - 0.5) * (dep - sz) * 0.5, seed: 0.5 })
  }
  if (brick && R() < 0.5) {
    const dia = 2.6 + R() * 1.2
    d.put('waterTank', s, r + (R() - 0.5) * (w - dia) * 0.5, 0,
          { y: roof, sx: dia, sy: 3.6 + R() * 1.2, sz: dia, yaw, dz: (R() - 0.5) * (dep - dia) * 0.5, seed: 0.5 })
  }
}

/**
 * The headwalls: where a bay ends against a smaller mouth, or where an open
 * bay runs into a facade or a building. (The turnback's cliff is a mesh:
 * geometry/cliff.ts.) Hand-authored, because which
 * boundaries need one is a matter of what can be seen from where.
 */
export function buildHeadwalls (c: Circuits): Headwall[] {
  const L               = c.main.length
  const out: Headwall[] = []
  const wall            = (fromId: number, toId: number, rect: Headwall['rect'], surface: SurfaceKey,
    extraHoles: [ number, number ][][] = []): Headwall => {
    const s            = BAYS[toId].u0 * L
    const frame        = cloneFrame(c.main.frameAtDistance(s))
    const portal       = portalFor(BAYS[toId].theme)
    const hw: Headwall = {
      bay:   fromId,
      s,
      frame,
      rect,
      surface,
      holes: [ ...portal ? [ portal ] : [], ...extraHoles ],
    }
    out.push(hw)
    return hw
  }

  wall(0, 1, [ -3.7, -0.38, 9.6, 6.3 ], 'tile')

  // The concourse end wall carries both portals: daylight, and the chord.
  const chordHole = projectPortal(c, c.chordStartAltS, c.main.frameAtDistance(BAYS[3].u0 * L))
  wall(2, 3, [ HALL.left, -0.38, HALL.right, 16.1 ], 'tile', [ chordHole ])

  // The concourse floors' start, seen past the tube's mouth: the well open.
  const well = HALL.well
  wall(2, 2, [ HALL.left, -0.38, HALL.right, HALL.floor ], 'concrete',
       [[[ -well, -0.6 ], [ well, -0.6 ], [ well, HALL.floor + 0.2 ], [ -well, HALL.floor + 0.2 ]]])

  wall(3, 4, [ -8.7, -0.38, 8.7, 11.7 ], 'brickCut')
  wall(4, 5, [ ANNEX.left, -0.38, ANNEX.right, ANNEX.ceiling ], 'tideTile')
  wall(5, 6, [ -26, -18, 26, 13 ], 'cladding')
  return out
}

/**
 * The chord's mouth, as it lands on the concourse end wall. The chord crosses
 * the wall at an angle, so its own portal outline is pushed along its own
 * direction of travel onto the wall plane — stretched across, exactly as a
 * skewed tunnel mouth is in a real wall.
 */
function projectPortal (c: Circuits, altS: number, plane: Frame): [ number, number ][] {
  const f      = c.alt.frameAtDistance(altS)
  const portal = portalFor(Theme.CHORD) ?? []
  return portal.map(([ r, u ]) => {
    const px = f.pos.x + f.right.x * r + f.up.x * u
    const py = f.pos.y + f.right.y * r + f.up.y * u
    const pz = f.pos.z + f.right.z * r + f.up.z * u
    // Ray along the chord's forward to the wall plane.
    const dn = f.forward.x * plane.forward.x + f.forward.y * plane.forward.y + f.forward.z * plane.forward.z
    const t  = -((px - plane.pos.x) * plane.forward.x + (py - plane.pos.y) * plane.forward.y +
      (pz - plane.pos.z) * plane.forward.z) / (dn || 1)
    const qx = px + f.forward.x * t - plane.pos.x
    const qy = py + f.forward.y * t - plane.pos.y
    const qz = pz + f.forward.z * t - plane.pos.z
    return [
      qx * plane.right.x + qy * plane.right.y + qz * plane.right.z,
      qx * plane.up.x + qy * plane.up.y + qz * plane.up.z,
    ] as [ number, number ]
  })
}

/**
 * The chord's own track, from the points to the rejoin on ALT, holding off its
 * sleepers until it has diverged far enough not to stand in the main line's,
 * and its rails until they have parted at all.
 */
export function chordTrack (c: Circuits, seed: number): Dressing {
  const d     = new Dresser(c.alt, 9, mulberry32(seed))
  const p     = { x: 0, y: 0, z: 0 }
  const q     = { x: 0, y: 0, z: 0 }
  const apart = (s: number): number => {
    c.alt.pointAtDistance(s, p)

    // Before the chord's own span the circuits share arc length; after it they
    // share the distance back from the seam.
    const mainS = s <= c.chordStartAltS ? s : c.rejoinMainS - (c.rejoinAltS - s)
    c.main.pointAtDistance(mainS, q)
    return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)
  }
  layTrack(d, c.junctionS + 1, c.rejoinAltS - 1, true, s => {
    const a = apart(s)
    return { sleepers: a > 2.75, rails: a > 0.1 }
  })
  return { instances: d.out, lamps: d.lamps }
}
