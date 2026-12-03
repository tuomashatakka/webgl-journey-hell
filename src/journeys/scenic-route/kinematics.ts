// THE SCENIC ROUTE — the ride.
//
// A car bolted to a spline like a coaster car to its rail. The world makes it a
// road; this file makes it a *drive*: an integrator for the speed, a gearbox
// for the needle, and a pose that leans, heaves and looks into the turn the way
// a person does rather than the way a camera on a stick does.
//
// ---------------------------------------------------------------------------
// One scalar
// ---------------------------------------------------------------------------
//
// Everything that gets worse is a function of `lapF` — the lap count plus a
// smooth ramp across THE UNDERTOW, the section with no sky and the least on
// screen to slide. Bank gain, speed, drag, the sun, the dashboard warnings and
// (in the scene) how far the city bends all read that one number. Six things
// on six clocks drift apart; one thing on one clock reads as one place going
// wrong. This is loop-line's rule and it is not negotiable.
//
// ---------------------------------------------------------------------------
// Why the speed is an integral
// ---------------------------------------------------------------------------
//
// The driver eases toward a target, gravity acts along the tangent by a
// section-authored weight, drag is quadratic — and every one of those
// parameters is a smooth function of arc length (route.ts's partition of
// unity), so there is no s at which the acceleration jumps. There is therefore
// also no closed form for "where am I at t = 90", which is what makes this a
// simulation the shell has to *seek* with a fixed timestep rather than a curve
// it can evaluate. See 𑁦/web/debugParams.
//
// ---------------------------------------------------------------------------
// The pose
// ---------------------------------------------------------------------------
//
// The car's frame is the level frame at s rolled by the authored bank; that is
// also exactly how the asphalt was swept (𑁦/geometry/sweep + the bank LUT in the vertex
// shader), so the car sits on the road by construction. The camera is then a
// person in that car: their head rolls a fraction *against* the lateral load the
// bank is not cancelling, their body sways with it on a damped spring, they
// lift off the seat over a crest, and they look through the corner rather than
// down the bonnet. In the cave the car floats, and the same pose picks up the
// water's heave, roll and a slow yaw drift on the eddies.

import { CONFIG } from '𑁦/config/config'
import type { EndingClock } from '𑁦/journey/ending'
import type { JourneySimulation, Writable } from '𑁦/journey/types'
import type { TimelineSpec } from '𑁦/journey/timeline'
import { copy3, set2, set4, uniformBlock, vec2, vec3, vec4 } from '𑁦/glsl/uniforms'
import type { Uniforms } from '𑁦/glsl/uniforms'
import type { Frame } from '𑁦/geometry/curve'
import { levelFrame } from '𑁦/geometry/sweep'
import { newFrame } from '𑁦/geometry/curve'
import {
  DECAY_SECTION,
  SECTION_COUNT,
  bankAt,
  getRoute,
  lookAt,
  sectionWeights,
  signedCurvature,
  spanAt,
  speedParamsAt,
  sunDirection,
  sunElevationAt

} from './course'
import type { LookParams, Route, SpeedParams } from './course'
import { approach, hash1, smootherstep } from '𑁦/math/scalar'
import { CurveRide } from '𑁦/journey/curveRide'


const G = 9.81

/** Eye height above the road surface. A low seat in a low car. */
const CAM_H = 1.3

const V_MIN = 0.4

/** How much of the physics lean reaches the head. */
const HEAD_ROLL = 0.35

/** Look-through: radians of yaw per (curvature × speed). */
const LOOK_AHEAD = 1.1
const LOOK_MAX   = 0.42

// --- the gearbox ------------------------------------------------------------
const GEAR_RATIOS = [ 3.6, 2.1, 1.4, 1, 0.8, 0.65 ]
const FINAL_DRIVE = 3.9
const WHEEL_R     = 0.32
const RPM_IDLE    = 850
const RPM_UP      = 6200
const RPM_DOWN    = 2300
const RPM_MAX     = 7800
const CLUTCH_TAU  = 0.18

/** What the simulation hands the scene and the soundtrack, in the order it emits it. The scene reads it on the CPU: no shader declares it. */
export const SCENIC_UNIFORMS = uniformBlock({
  uCamPos:   vec3(),
  uCamFwd:   vec3(),
  uCamUp:    vec3(),
  uCarPos:   vec3(),
  uCarFwd:   vec3(),
  uCarUp:    vec3(),
  uCarRight: vec3(),
  uRide:     vec4(),
  uLoop:     vec4(),
  uCar:      vec4(),
  uSignal:   vec2(),
  uSun:      vec4(),
  uEnv:      vec4(),
  uFogCol:   vec4(),
  uFloat:    vec4(),
  uFall:     vec4(),
})

/** Seven sections to a lap, in metres of road; the signal goes after the lossLaps-th lap. */
export const SCENIC_TIMELINE: TimelineSpec = {
  lap:    getRoute().spans.map(span => ({ name: span.section.name, length: span.s1 - span.s0 })),
  ending: { kind: 'laps', laps: CONFIG.signal.lossLaps.scenicRoute },
  word:   'LAP',
}

const SCALARS = [
  's', 'travelled', 'v', 'lap', 'lapF', 'time', 'sway', 'swayV', 'heave', 'heaveV', 'headRoll', 'fallW', 'rise', 'jawOpen', 'shake',
  'lookYaw', 'steer', 'gear', 'rpmDisp', 'bank', 'curv', 'grade', 'floatW', 'floatH', 'floatYaw',
] as const

const ARRAYS = [ 'carPos', 'carFwd', 'carUp', 'carRight', 'camPos', 'camFwd', 'camUp' ] as const

/**
 * What the scene, the lens, the look and the soundtrack read of the ride. The
 * vectors are the very arrays `uniforms` filled, so they are valid after it,
 * with the layouts SCENIC_UNIFORMS documents (the scene hands most of them to
 * its programs as they are); the scalars are the ride's own: distance round the
 * lap (`s`), speed (`v`), laps done (`lap`, `lapF` eased across the decay), and
 * how long the signal has been gone.
 */
export interface ScenicView {
  readonly camPos:    number[];
  readonly camFwd:    number[];
  readonly camUp:     number[];
  readonly carPos:    number[];
  readonly carFwd:    number[];
  readonly carUp:     number[];
  readonly carRight:  number[];
  readonly ride:      number[];
  readonly loop:      number[];
  readonly car:       number[];
  readonly sun:       number[];
  readonly env:       number[];
  readonly fogCol:    number[];
  readonly float:     number[];
  readonly fall:      number[];
  readonly s:         number;
  readonly v:         number;
  readonly lap:       number;
  readonly lapF:      number;
  readonly signalAge: number;
}

/** What the ride carries between steps: its integrals and springs, the gearbox, the pose the last step left, and the look it blended. */
export interface ScenicSnapshot {
  scalars: Record<(typeof SCALARS)[number], number>;
  arrays:  Record<(typeof ARRAYS)[number], number[]>;
  look:    LookParams;
}

export class ScenicRide extends CurveRide implements JourneySimulation<ScenicSnapshot, ScenicView> {
  private readonly route: Route

  private v = 6
  private time = 0

  // Springs.
  private sway = 0
  private swayV = 0
  private heave = 0
  private heaveV = 0
  private headRoll = 0
  private fallW = 0
  private rise = 0
  private jawOpen = 0
  private shake = 0

  /** Where the mouth is: the eyes go there through the fall. */
  private readonly mouth: [ number, number, number ]
  private lookYaw = 0
  private steer = 0

  // Gearbox.
  private gear = 0
  private rpmDisp = RPM_IDLE

  private readonly frame: Frame = newFrame()
  private readonly w = new Float32Array(SECTION_COUNT)
  private readonly speed: SpeedParams = { vTarget: 0, tau: 1, throttle: 0, gW: 0, cD: 0 }
  private readonly look: LookParams = {
    exposure: 0, sky: 1, fog: [ 0, 0, 0 ], fogDensity: 0, roadHalf: 3, surface: 0,
  }

  // The car frame and the camera, as flat arrays the uniforms can hand over.
  private readonly carPos = [ 0, 0, 0 ]
  private readonly carFwd = [ 0, 0, 1 ]
  private readonly carUp = [ 0, 1, 0 ]
  private readonly carRight = [ 1, 0, 0 ]
  private readonly camPos = [ 0, 0, 0 ]
  private readonly camFwd = [ 0, 0, 1 ]
  private readonly camUp = [ 0, 1, 0 ]
  private readonly tmp: [ number, number, number ] = [ 0, 0, 0 ]
  private readonly sun: [ number, number, number ] = [ 0, 1, 0 ]

  private bank = 0
  private curv = 0
  private grade = 0
  private floatW = 0
  private floatH = 0
  private floatYaw = 0

  private readonly out: Uniforms<typeof SCENIC_UNIFORMS> = SCENIC_UNIFORMS.create()

  private readonly view: Writable<ScenicView> = {
    camPos:    this.out.uCamPos,
    camFwd:    this.out.uCamFwd,
    camUp:     this.out.uCamUp,
    carPos:    this.out.uCarPos,
    carFwd:    this.out.uCarFwd,
    carUp:     this.out.uCarUp,
    carRight:  this.out.uCarRight,
    ride:      this.out.uRide,
    loop:      this.out.uLoop,
    car:       this.out.uCar,
    sun:       this.out.uSun,
    env:       this.out.uEnv,
    fogCol:    this.out.uFogCol,
    float:     this.out.uFloat,
    fall:      this.out.uFall,
    s:         0,
    v:         0,
    lap:       0,
    lapF:      0,
    signalAge: 0,
  }

  /** The run's ending clock: the signal's age, for the soundtrack's uSignal. */
  constructor (private readonly ending?: EndingClock) {
    super()
    this.route = getRoute()

    const m    = this.route.curve.pointAtDistance(this.route.spans[5].s0)
    this.mouth = [ m.x, m.y, m.z ]
    this.updatePose(0)
  }

  private updateGearbox (h: number): void {
    const look   = this.look
    const flying = look.surface > 1.5 && look.surface < 2.5 && this.floatW < 0.5
    const wet    = this.floatW > 0.55

    let target: number
    if (wet)
      // Stalled. It restarts on the culvert ramp as floatW falls away.
      target = 0
    else if (flying)
      // Wheels off the ground, foot still down: the engine runs away.
      target = RPM_MAX
    else {
      const wheelRpm = this.v / (2 * Math.PI * WHEEL_R) * 60
      let rpm        = wheelRpm * FINAL_DRIVE * GEAR_RATIOS[this.gear]
      if (rpm > RPM_UP && this.gear < GEAR_RATIOS.length - 1) {
        this.gear++
        rpm = wheelRpm * FINAL_DRIVE * GEAR_RATIOS[this.gear]
      }
      else if (rpm < RPM_DOWN && this.gear > 0) {
        this.gear--
        rpm = wheelRpm * FINAL_DRIVE * GEAR_RATIOS[this.gear]
      }
      target = Math.max(RPM_IDLE, Math.min(RPM_MAX, rpm))
    }
    // The needle lags the engine through the clutch.
    this.rpmDisp = approach(this.rpmDisp, target, h, CLUTCH_TAU)
  }

  private updatePose (h: number): void {
    const route = this.route
    const curve = route.curve
    const f     = this.frame
    const s     = this.s

    lookAt(route, s, this.w, this.look)
    // The undertow's weight is the float weight: it rises over the last 30 m of
    // the throat and falls away over the culvert, like everything else here.
    sectionWeights(route, s, this.w)
    this.floatW = this.w[DECAY_SECTION]

    // The fall: its section weight, less the water once the car is in it.
    const coast = route.spans[3]
    const fall  = route.spans[4]
    const under = route.spans[DECAY_SECTION]
    this.fallW  = this.w[4] * (1 - this.floatW)

    // The fish surfaces as the car comes along the headland and is up before
    // the lip; it sinks back under once the car is in the river. The mouth
    // stays shut until the car is off the edge, then gapes through the fall.
    const up     = smootherstep(coast.s0 + (coast.s1 - coast.s0) * 0.45, fall.s0 + 15, s)
    const down   = 1 - smootherstep(under.s0, under.s0 + 60, s)
    this.rise    = Math.min(up, down)
    this.jawOpen = smootherstep(fall.s0 + (fall.s1 - fall.s0) * 0.2, fall.s1 - 8, s)
    this.shake   = this.fallW * Math.min(1, this.v / 40)

    // Signed curvature and its vertical twin, from the tangent's rate of turn.
    this.curv = signedCurvature(curve, s, 1)

    const fa = curve.frameAtDistance(s - 1)
    const fb = curve.frameAtDistance(s + 1)
    const kv = ((fb.forward.x - fa.forward.x) * f.up.x +
      (fb.forward.y - fa.forward.y) * f.up.y +
      (fb.forward.z - fa.forward.z) * f.up.z) / 2

    // The water: heave and roll from a small wave field on (distance, t), and
    // a slow yaw drift on the eddies. Weighted in by floatW so the car settles
    // into the current rather than snapping onto it. The phases run on the
    // distance travelled, not on s: the float weight is still one half at the
    // lap seam, and a phase on s would wrap there with the loop and snap the
    // roll and the yaw by up to their full amplitude.
    const t     = this.time
    const fw    = this.floatW
    const d     = this.travelled
    this.floatH = fw * (0.16 * Math.sin(d * 0.35 - t * 1.6) + 0.08 * Math.sin(d * 0.83 + t * 2.3 + 1.7))

    const floatRoll = fw * 0.11 * Math.sin(d * 0.27 + t * 1.1)
    this.floatYaw   = fw * 0.34 * Math.sin(d * 0.011 + 2.1)

    // The car frame: level frame rolled by the authored bank (+ the water).
    this.bank = bankAt(route, s, this.lapF) + floatRoll

    const c  = Math.cos(this.bank)
    const sn = Math.sin(this.bank)
    const fx = f.forward.x
    const fy = f.forward.y
    const fz = f.forward.z
    // Positive bank rolls the right side down: up leans toward right.
    const rx = f.right.x * c - f.up.x * sn
    const ry = f.right.y * c - f.up.y * sn
    const rz = f.right.z * c - f.up.z * sn
    const ux = f.up.x * c + f.right.x * sn
    const uy = f.up.y * c + f.right.y * sn
    const uz = f.up.z * c + f.right.z * sn

    // What the rider feels: gravity along the car's right minus the centripetal
    // term, and along the car's up plus the vertical curvature term.
    const v2   = this.v * this.v
    const aLat = G * -ry - v2 * this.curv
    const nUp  = G * uy + v2 * kv

    if (h > 0) {
      // Body sway: a damped spring toward the felt lateral load.
      this.swayV += (aLat * 0.012 - this.sway * 9 - this.swayV * 3.2) * h
      this.sway  += this.swayV * h

      // Heave: airtime lifts the head off the seat; a compression pushes it down.
      const heaveT = -(nUp / G - 1) * 0.055
      this.heaveV += ((heaveT - this.heave) * 60 - this.heaveV * 9) * h
      this.heave  += this.heaveV * h

      // Head roll against the load, eased.
      const rollT   = -HEAD_ROLL * Math.atan2(aLat, G)
      this.headRoll = approach(this.headRoll, rollT, h, 0.28)

      // Looking through the corner, eased.
      const lookT  = Math.max(-LOOK_MAX, Math.min(LOOK_MAX, LOOK_AHEAD * this.curv * this.v))
      this.lookYaw = approach(this.lookYaw, lookT, h, 0.35)

      // The wheel.
      const steerT = Math.max(-1, Math.min(1, this.curv * 14))
      this.steer   = approach(this.steer, steerT, h, 0.15)
    }

    // Suspension: fixed bumps in fixed places, by surface and by lap.
    const surf   = this.look.surface
    const onRoad = 1 - smootherstep(1.5, 2.2, surf) + smootherstep(3.2, 3.8, surf) * 0.6
    const bumpA  = (0.006 + (surf > 0.5 && surf < 1.5 ? 0.008 : 0)) * onRoad * (1 - fw) * (1 + this.lapF * 0.6)
    const joint  = this.travelled / 2.7
    const bump   = (hash1(Math.floor(joint)) - 0.5) * 2 * bumpA * (0.4 + Math.abs(Math.sin(joint * Math.PI)) * 0.6)

    const car        = this.carPos
    car[0]           = f.pos.x
    car[1]           = f.pos.y
    car[2]           = f.pos.z
    this.carFwd[0]   = fx
    this.carFwd[1]   = fy
    this.carFwd[2]   = fz
    this.carUp[0]    = ux
    this.carUp[1]    = uy
    this.carUp[2]    = uz
    this.carRight[0] = rx
    this.carRight[1] = ry
    this.carRight[2] = rz

    // The camera: head roll about the tangent (with the fall's flutter), then
    // the eye offset (with the fall's shake), then yaw.
    const tmp     = this.tmp
    const flutter = this.fallW * 0.05 * Math.sin(t * 9.1) * (0.6 + 0.4 * Math.sin(t * 2.3))
    rotate(ux, uy, uz, fx, fy, fz, this.headRoll + flutter, tmp)

    const cux = tmp[0]
    const cuy = tmp[1]
    const cuz = tmp[2]

    const jx       = this.shake * 0.022 * (Math.sin(t * 37.1) + 0.6 * Math.sin(t * 23.7))
    const jy       = this.shake * 0.018 * (Math.sin(t * 29.3 + 1.7) + 0.5 * Math.sin(t * 41.9))
    const lift     = CAM_H + this.heave + this.floatH + bump + jy
    const side     = this.sway * 0.06 + jx
    this.camPos[0] = car[0] + ux * lift + rx * side
    this.camPos[1] = car[1] + uy * lift + ry * side
    this.camPos[2] = car[2] + uz * lift + rz * side

    rotate(fx, fy + bump * 2.5, fz, cux, cuy, cuz, this.lookYaw + this.floatYaw, tmp)

    // Off the edge the eyes go to the mouth: the gaze blends from the car's
    // heading toward the thing the car is falling into, and shivers with it.
    let mx = this.mouth[0] - this.camPos[0]
    let my = this.mouth[1] - this.camPos[1]
    let mz = this.mouth[2] - this.camPos[2]
    const ml = Math.hypot(mx, my, mz) || 1
    mx      /= ml
    my      /= ml
    mz      /= ml

    const gaze = this.fallW * 0.75 * Math.min(1, ml / 25)
    tmp[0]     = tmp[0] * (1 - gaze) + mx * gaze + cux * jx * 0.6
    tmp[1]     = tmp[1] * (1 - gaze) + my * gaze
    tmp[2]     = tmp[2] * (1 - gaze) + mz * gaze + cuz * jx * 0.6

    const fl       = Math.hypot(tmp[0], tmp[1], tmp[2]) || 1
    this.camFwd[0] = tmp[0] / fl
    this.camFwd[1] = tmp[1] / fl
    this.camFwd[2] = tmp[2] / fl
    this.camUp[0]  = cux
    this.camUp[1]  = cuy
    this.camUp[2]  = cuz
  }

  snapshot (): ScenicSnapshot {
    const scalars = {} as ScenicSnapshot['scalars']
    const arrays  = {} as ScenicSnapshot['arrays']
    for (const k of SCALARS)
      scalars[k] = this[k]
    for (const k of ARRAYS)
      arrays[k] = [ ...this[k] ]
    return { scalars, arrays, look: { ...this.look, fog: [ ...this.look.fog ] as LookParams['fog'] }}
  }

  restore (saved: ScenicSnapshot): void {
    for (const k of SCALARS)
      this[k] = saved.scalars[k]
    for (const k of ARRAYS)
      for (let i = 0; i < 3; i++)
        this[k][i] = saved.arrays[k][i]
    Object.assign(this.look, saved.look, { fog: [ ...saved.look.fog ]})
  }

  step (dt: number, time: number): void {
    const h   = this.capStep(dt)
    this.time = time

    const route = this.route
    const p     = speedParamsAt(route, this.s, this.lapF, this.w, this.speed)

    // Grade from the tangent — the curve is C¹, so this is continuous.
    levelFrame(route.curve, this.s, this.frame)
    this.grade = Math.asin(Math.max(-1, Math.min(1, this.frame.forward.y)))

    // The driver, gravity, drag. In the cave the current is the driver: a
    // buoyant car eases to the water's speed and gravity along the tangent is
    // weighted out, because the water is doing the falling for it.
    const surge = 1 + 0.2 * Math.sin(this.travelled * 0.021 + 1.3) * this.floatW
    let a       = p.throttle * (p.vTarget * surge - this.v) / p.tau
    a          -= p.gW * G * Math.sin(this.grade)
    a          -= p.cD * this.v * this.v
    this.v      = Math.max(V_MIN, this.v + a * h)

    this.advance(this.v * h, route.length)

    // lapF ramps across the decay section rather than stepping at the seam.
    const decay = route.spans[DECAY_SECTION]
    this.bandLap(decay.s0, decay.s1)

    this.updateGearbox(h)
    this.updatePose(h)
  }

  uniforms (): Uniforms<typeof SCENIC_UNIFORMS> {
    const o    = this.out
    const look = this.look
    const span = spanAt(this.route, this.s)

    copy3(o.uCamPos, this.camPos)
    copy3(o.uCamFwd, this.camFwd)
    copy3(o.uCamUp, this.camUp)
    copy3(o.uCarPos, this.carPos)
    copy3(o.uCarFwd, this.carFwd)
    copy3(o.uCarUp, this.carUp)
    copy3(o.uCarRight, this.carRight)
    set4(o.uRide, this.v, this.lapF, this.bank, span.section.id)
    set4(o.uLoop, this.s, this.travelled, this.lap, (this.s - span.s0) / (span.s1 - span.s0))

    // Headlights come on with the dusk and in the dark.
    const sunEl  = sunElevationAt(this.lapF)
    const lights = Math.max(1 - look.sky, smootherstep(7 * Math.PI / 180, 2 * Math.PI / 180, sunEl))
    set4(o.uCar, this.rpmDisp / RPM_MAX, this.gear + 1, this.steer, lights)
    set2(o.uSignal, this.ending?.age ?? 0, this.lap)

    sunDirection(this.lapF, this.sun)
    set4(o.uSun, this.sun[0], this.sun[1], this.sun[2], sunEl)

    // Exposure adapts to the dusk as well as to the room.
    const water = -40 - 15 * (this.s - this.route.spans[DECAY_SECTION].s0) /
      (this.route.spans[DECAY_SECTION].s1 - this.route.spans[DECAY_SECTION].s0) + 0.45 * this.lapF
    set4(o.uEnv, look.exposure + this.lapF * 0.55, look.sky, look.fogDensity, water)
    set4(o.uFogCol, look.fog[0], look.fog[1], look.fog[2], look.surface)
    set4(o.uFloat, this.floatW, this.floatH, this.floatYaw, look.roadHalf)
    set4(o.uFall, this.fallW, this.rise, this.jawOpen, this.shake)

    return o
  }

  protected get metresPerSecond (): number {
    return this.v
  }

  /** Distance along the route since the start, laps unwrapped: the timeline folds it. */
  position (): number {
    return this.lap * this.route.length + this.s
  }

  state (): ScenicView {
    const view     = this.view
    view.s         = this.s
    view.v         = this.v
    view.lap       = this.lap
    view.lapF      = this.lapF
    view.signalAge = this.ending?.age ?? 0
    return view
  }
}

/** Rotate v about unit axis k by angle a (Rodrigues), into out. */
function rotate (
  vx: number, vy: number, vz: number,
  kx: number, ky: number, kz: number, a: number,
  out: [ number, number, number ],
): void {
  const c  = Math.cos(a)
  const sn = Math.sin(a)
  const d  = kx * vx + ky * vy + kz * vz
  const cx = ky * vz - kz * vy
  const cy = kz * vx - kx * vz
  const cz = kx * vy - ky * vx
  out[0]   = vx * c + cx * sn + kx * d * (1 - c)
  out[1]   = vy * c + cy * sn + ky * d * (1 - c)
  out[2]   = vz * c + cz * sn + kz * d * (1 - c)
}

export function createScenicRouteSimulation (ending: EndingClock): JourneySimulation<ScenicSnapshot, ScenicView> {
  return new ScenicRide(ending)
}
