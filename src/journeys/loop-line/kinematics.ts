// THE LOOP LINE — the ride.
//
// A driverless people-mover on a closed circuit. It is never driven and never
// braked to a stand: it eases toward whatever speed the bay it is in asks for —
// nine metres a second along the platform, twenty-one down the daylight — so
// position is an integral with no closed form, and ?t= has to *seek* it.
//
// ---------------------------------------------------------------------------
// One scalar
// ---------------------------------------------------------------------------
//
// Everything that goes wrong is a function of `lapF`: the lap count plus a
// fractional part ramped across THE TURNBACK, where there is nothing on screen
// for a sliding parameter to slide. Shard displacement, dead lamps, rot,
// chatter, speed, the flood, the city's windows, whether the points have
// thrown — one number. Six subsystems on six clocks drift apart, and the
// moment they drift the ride stops reading as one place falling apart.
//
// ---------------------------------------------------------------------------
// The handover
// ---------------------------------------------------------------------------
//
// Two real circuits (stations.ts); the train rides exactly one. When the point
// machine throws, integration moves from MAIN to ALT at the points, where arc
// length is the same on both by construction — no rebase can be wrong by a
// metre because there is no rebase. It never switches back.
//
// ---------------------------------------------------------------------------
// Where the rider looks
// ---------------------------------------------------------------------------
//
// The car banks by the physics (lean until gravity and the centripetal term
// resolve square to the floor) and a fraction of that reaches the head. The
// head also leads into a curve, looking a little toward where the track will
// be rather than straight along where it is — which is what anybody sitting at
// the front of a driverless train actually does, and what makes a bend read as
// a bend instead of the world sliding sideways.

import { CONFIG } from '𐕣/config/config'
import type { JourneySimulation, Writable } from '𐕣/journey/types'
import { createTrack } from '𐕣/journey/timeline'
import type { TimelineSpec, Track } from '𐕣/journey/timeline'
import { set3, set4, uniformBlock, vec3, vec4 } from '𐕣/glsl/uniforms'
import type { Uniforms } from '𐕣/glsl/uniforms'
import type { Frame } from '𐕣/geometry/curve'
import type { BaySpan, Circuits } from './stations'
import { DECAY_BAY, SWITCH_LAP, getCircuits } from './stations'
import { approach, clamp01, hash1, smootherstep } from '𐕣/math/scalar'
import { CurveRide } from '𐕣/journey/curveRide'


const G = 9.81

/** Eye height above rail, metres: seated, at the front, in a low-floor car. */
const CAM_H = 2.05

/** Time constant for easing toward a bay's target speed, seconds. */
const SPEED_TAU = 2.6

/** Bank is capped well short of vertical; this is a people-mover, not a coaster. */
const MAX_BANK = 0.42

/** How much of the car's bank reaches the camera. */
const HEAD_ROLL = 0.55

/** How far ahead the head looks into a curve, metres, and how much it leans to it. */
const LEAD     = 26
const LEAD_MIX = 0.38

/** What the simulation hands the scene and the soundtrack, in the order it emits it. The scene reads it on the CPU: no shader declares it. */
const LOOP_LINE_UNIFORMS = uniformBlock({
  uCamPos:   vec3(),
  uCamFwd:   vec3(),
  uCamUp:    vec3(),
  uTrainFwd: vec3(),
  uTrainUp:  vec3(),
  uRide:     vec4(),
  uDecay:    vec4(),
  uLoop:     vec4(),
  uBay:      vec4(),
})

/**
 * The main circuit's bays are the journey's lap. The chord circuit has the same
 * nine places with the cut replaced by the chord, and reports its position as
 * the main circuit's equivalent so the timeline reads both the same way.
 */
export const LOOP_LINE_TIMELINE = timelineOf(getCircuits().mainBays)

/**
 * What the scene, the look and the soundtrack read of the ride. The vectors are
 * the very arrays `uniforms` filled, so they are valid after it: where the
 * camera and the car are (`cam*`, `train*`), the shaders' `uRide` and `uDecay`
 * (speed, lap, shake, which circuit; fracture, light failure, rot, wear), and
 * the same numbers by name: how far round the circuit it is (`s`) and in all
 * (`travelled`), and which room the soundtrack is in (`sound`).
 */
export interface LoopLineView {
  readonly camPos:    number[];
  readonly camFwd:    number[];
  readonly camUp:     number[];
  readonly trainFwd:  number[];
  readonly trainUp:   number[];
  readonly ride:      number[];
  readonly decay:     number[];
  readonly speed:     number;
  readonly lapF:      number;
  readonly onAlt:     boolean;
  readonly lightFail: number;
  readonly rot:       number;
  readonly s:         number;
  readonly travelled: number;
  readonly sound:     number;
}

/** What the ride carries between steps; the camera and car are what the last step left, so they ride along. */
export interface LoopLineSnapshot {
  s:         number;
  travelled: number;
  speed:     number;
  lap:       number;
  onAlt:     boolean;
  sway:      number;
  swayV:     number;
  roll:      number;
  lapF:      number;
  shake:     number;
  cam:       number[];
  train:     number[];
}

class LoopLineRide extends CurveRide implements JourneySimulation<LoopLineSnapshot, LoopLineView> {
  private readonly circuits: Circuits
  private readonly main:     Track
  private readonly alt:      Track

  private speed = 4
  private onAlt = false
  private sway = 0
  private swayV = 0
  private roll = 0
  private shake = 0

  private frame:         Frame | null = null
  private ahead:         Frame | null = null
  private readonly out = LOOP_LINE_UNIFORMS.create()
  private readonly view: Writable<LoopLineView> = {
    camPos:    this.out.uCamPos,
    camFwd:    this.out.uCamFwd,
    camUp:     this.out.uCamUp,
    trainFwd:  this.out.uTrainFwd,
    trainUp:   this.out.uTrainUp,
    ride:      this.out.uRide,
    decay:     this.out.uDecay,
    speed:     0,
    lapF:      0,
    onAlt:     false,
    lightFail: 0,
    rot:       0,
    s:         0,
    travelled: 0,
    sound:     0,
  }

  private readonly cam = new Float32Array(9)
  private readonly train = new Float32Array(6)

  constructor () {
    super()
    this.circuits = getCircuits()
    this.main     = createTrack(LOOP_LINE_TIMELINE)
    this.alt      = createTrack(timelineOf(this.circuits.altBays))
  }

  private get curve () {
    return this.onAlt ? this.circuits.alt : this.circuits.main
  }

  private get spans (): BaySpan[] {
    return this.onAlt ? this.circuits.altBays : this.circuits.mainBays
  }

  private spanIndex (): number {
    return (this.onAlt ? this.alt : this.main).locate(this.s).section
  }

  // The point machine: once, on the first pass through the points at or after
  // SWITCH_LAP. Arc length is shared up to the points, so `s` carries over.
  private throwPointsIfDue (before: number): void {
    if (this.onAlt || this.lap < SWITCH_LAP)
      return

    const j = this.circuits.junctionS
    if (before <= j && this.s > j)
      this.onAlt = true
  }

  private updatePose (h: number): void {
    const curve = this.curve
    const f     = curve.frameAtDistance(this.s, this.frame ?? undefined)
    this.frame  = f

    const a    = curve.frameAtDistance(this.s + LEAD, this.ahead ?? undefined)
    this.ahead = a

    const curv = curve.curvatureAtDistance(this.s)
    const bank = Math.max(-MAX_BANK, Math.min(MAX_BANK, Math.atan2(this.speed * this.speed * curv, G)))

    // Body sway: a damped spring driven by the lateral acceleration the car is
    // not banking away.
    const lateral = this.speed * this.speed * curv - G * Math.sin(bank)
    this.swayV   += (lateral * 0.01 - this.sway * 7 - this.swayV * 2.6) * h
    this.sway    += this.swayV * h

    const wear  = clamp01(this.lapF * 0.16)
    const joint = this.travelled / 12.5
    // Rail joints at fixed places: hashed on distance, so the same joint is
    // in the same metre forever.
    const jitter = (hash1(Math.floor(joint)) - 0.5) * 2
    this.shake   = jitter * (0.01 + wear * 0.07) * (0.4 + Math.abs(Math.sin(joint * Math.PI)) * 0.6)

    this.roll = approach(this.roll, bank * HEAD_ROLL, h, 0.28)

    // Head roll about the direction of travel (Rodrigues; the axis is unit and
    // already square to up, so two terms drop out).
    const c  = Math.cos(this.roll + this.shake * 0.6)
    const sn = Math.sin(this.roll + this.shake * 0.6)
    const rx = f.right.x,
      ry     = f.right.y,
      rz     = f.right.z
    const ux = f.up.x * c + rx * sn
    const uy = f.up.y * c + ry * sn
    const uz = f.up.z * c + rz * sn

    // Look a little into the curve.
    const ex = f.pos.x + ux * CAM_H,
      ey     = f.pos.y + uy * CAM_H,
      ez     = f.pos.z + uz * CAM_H
    let lx = a.pos.x + a.up.x * (CAM_H - 0.3) - ex
    let ly = a.pos.y + a.up.y * (CAM_H - 0.3) - ey
    let lz = a.pos.z + a.up.z * (CAM_H - 0.3) - ez
    const ll = Math.hypot(lx, ly, lz) || 1
    lx /= ll
    ly /= ll
    lz /= ll

    let fx = f.forward.x + (lx - f.forward.x) * LEAD_MIX
    let fy = f.forward.y + (ly - f.forward.y) * LEAD_MIX + this.shake * 0.3
    let fz = f.forward.z + (lz - f.forward.z) * LEAD_MIX
    const fl = Math.hypot(fx, fy, fz) || 1
    fx /= fl
    fy /= fl
    fz /= fl

    const cam = this.cam
    cam[0]    = ex + rx * this.sway
    cam[1]    = ey + ry * this.sway
    cam[2]    = ez + rz * this.sway
    cam[3]    = fx
    cam[4]    = fy
    cam[5]    = fz
    cam[6]    = ux
    cam[7]    = uy
    cam[8]    = uz

    // The car itself — for the cab and the headlight, which do not turn their
    // heads.
    const t = this.train
    t[0]    = f.forward.x
    t[1]    = f.forward.y
    t[2]    = f.forward.z
    t[3]    = ux
    t[4]    = uy
    t[5]    = uz
  }

  snapshot (): LoopLineSnapshot {
    const { s, travelled, speed, lap, onAlt, sway, swayV, roll, lapF, shake } = this
    return { s, travelled, speed, lap, onAlt, sway, swayV, roll, lapF, shake, cam: Array.from(this.cam), train: Array.from(this.train) }
  }

  restore (saved: LoopLineSnapshot): void {
    this.s         = saved.s
    this.travelled = saved.travelled
    this.speed     = saved.speed
    this.lap       = saved.lap
    this.onAlt     = saved.onAlt
    this.sway      = saved.sway
    this.swayV     = saved.swayV
    this.roll      = saved.roll
    this.lapF      = saved.lapF
    this.shake     = saved.shake
    this.cam.set(saved.cam)
    this.train.set(saved.train)
  }

  step (dt: number): void {
    const h    = this.capStep(dt)
    const span = this.spans[this.spanIndex()]

    // Drag falls away as the line ages: darker and faster together.
    const target = span.bay.speed * (1 + this.lapF * 0.065)
    this.speed   = approach(this.speed, target, h, SPEED_TAU)

    const before = this.s
    this.advance(this.speed * h, this.curve.length)
    this.throwPointsIfDue(before)

    const decay = this.spans.find(sp => sp.bay.id === DECAY_BAY)!
    this.bandLap(decay.s0, decay.s1)
    this.updatePose(h)
  }

  uniforms (): Uniforms<typeof LOOP_LINE_UNIFORMS> {
    const span = this.spans[this.spanIndex()]
    const cam  = this.cam
    const out  = this.out

    set3(out.uCamPos, cam[0], cam[1], cam[2])
    set3(out.uCamFwd, cam[3], cam[4], cam[5])
    set3(out.uCamUp, cam[6], cam[7], cam[8])
    set3(out.uTrainFwd, this.train[0], this.train[1], this.train[2])
    set3(out.uTrainUp, this.train[3], this.train[4], this.train[5])
    set4(out.uRide, this.speed, this.lapF, this.shake, this.onAlt ? 1 : 0)
    setDecay(out.uDecay, this.lapF)
    // uLoop[3] is the audio engine's room, which is a sound, not a bay id: two
    // tunnels may sound alike without being the same place.
    set4(out.uLoop, this.s, this.travelled, this.lap, span.bay.sound)
    set4(out.uBay, span.bay.id, this.spanIndex(), 0, 0)
    return out
  }

  state (): LoopLineView {
    const view     = this.view
    view.speed     = this.speed
    view.lapF      = this.lapF
    view.onAlt     = this.onAlt
    view.lightFail = view.decay[1]
    view.rot       = view.decay[2]
    view.s         = this.s
    view.travelled = this.travelled
    view.sound     = this.spans[this.spanIndex()].bay.sound
    return view
  }

  /** The chord's own name where the circuit is the chord's; the timeline names the main line's. */
  event (): string | undefined {
    return this.onAlt ? this.spans[this.spanIndex()].bay.name : undefined
  }

  protected get metresPerSecond (): number {
    return this.speed
  }

  /** Laps unwrapped, in metres of the main circuit: on the chord's, each bay is scaled onto its main-line counterpart. */
  position (): number {
    if (!this.onAlt)
      return this.lap * this.main.lapLength + this.s

    const place = this.alt.locate(this.s)
    const there = this.alt.sections[place.section].length
    const here  = this.main.sections[place.section].length
    const into  = place.within - this.alt.starts[place.section]
    return this.lap * this.main.lapLength + this.main.starts[place.section] + into * here / there
  }
}

/** One lap of nine bays by their arc length on a circuit; the signal goes after the lossLaps-th lap. */
function timelineOf (bays: BaySpan[]): TimelineSpec {
  return {
    lap:    bays.map(span => ({ name: span.bay.name, length: span.s1 - span.s0 })),
    ending: { kind: 'laps', laps: CONFIG.signal.lossLaps.loopLine },
    word:   'LAP',
  }
}

/** The rupture channels, from lapF alone: fracture, lightFail, rot, wear. */
function setDecay (out: number[], lapF: number): void {
  // The rates matter more than the effects. At three times these the line was
  // rubble by lap four, and a room that has stopped being a room cannot decay
  // any further. As set, lap two is a place with something wrong with it, lap
  // four is coming apart, and the next lap is always worse than this one.
  set4(out, clamp01((lapF - 0.8) * 0.135), Math.min(0.85, lapF * 0.135), Math.min(1, lapF * 0.105), clamp01(lapF * 0.16))
}

export function createLoopLineSimulation (): JourneySimulation<LoopLineSnapshot, LoopLineView> {
  return new LoopLineRide()
}
