// The camera kit: the ray a raymarcher fires through a pixel, from the three
// angles it looks along (yaw about +y from +z, pitch up from the horizon, roll
// about the view axis) and a focal length, written once.
//
// There is one basis: right = cross(up, forward), the right-handed camera,
// where yaw 0 looks along +z with +x on the screen's right. Two journeys were
// authored the other way round (natatorium and hollow-orchard wrote
// right = cross(forward, up), so their screen's right is -x at yaw 0, and a
// pointer to the right lowers their yaw). A world is not a mirror image of
// itself, so those two cannot be turned into the first convention without
// moving the picture; `handed: -1` says that the journey's screen runs the
// other way, and is the one place that says so (the picture's x and the roll
// change sign, and the arithmetic is the same operation for operation: the
// probe cannot tell the two spellings apart).
//
//   ${cameraRay({ yaw: 'yaw', pitch: 'pitch', roll: 'roll', focal: '1.05' })}
//
// The output starts at its first keyword; later lines are indented by `indent`
// spaces (default 2).

export interface CameraOptions {

  /** The angles as GLSL expressions (floats in scope). */
  yaw:   string;
  pitch: string;
  roll:  string;

  /** The focal length as spelled; parenthesise a sum. */
  focal: string;

  /** 1 for right = cross(up, forward); -1 for the mirrored screen of natatorium and hollow-orchard. */
  handed?: 1 | -1;

  /** The screen position, a vec2 in focal units (default uv). */
  uv?: string;

  /** The names the basis and the ray are declared under (defaults fwd, rgt, up, rd). */
  fwd?: string;
  rgt?: string;
  up?:  string;
  rd?:  string;

  /**
   * Roll as a tilt of the world's up vector (`normalize(vec3(sin(roll), cos(roll), 0.0))`),
   * which is foundry's, instead of a rotation of the finished basis.
   */
  tilt?: boolean;

  indent?: number;
}

interface Names {
  fwd: string;
  rgt: string;
  up:  string;
}

/** The basis and the ray: `fwd`, `rgt`, `up` and `rd`, declared. */
export function cameraRay (o: CameraOptions): string {
  const { yaw, pitch, roll, focal, handed = 1, uv = 'uv', fwd = 'fwd', rgt = 'rgt', up = 'up', rd = 'rd', tilt = false, indent = 2 } = o
  if (tilt && handed < 0)
    throw new Error('cameraRay: a tilted roll has no mirrored form')

  const lines = [
    `vec3 ${fwd} = normalize(vec3(sin(${yaw}) * cos(${pitch}), sin(${pitch}), cos(${yaw}) * cos(${pitch})));`,
    ...tilt ? tiltBasis(o, { fwd, rgt, up }) : rotateBasis(o, { fwd, rgt, up }),
    `vec3 ${rd} = normalize(${handed < 0 ? '-' : ''}${uv}.x * ${rgt} + ${uv}.y * ${up} + ${focal} * ${fwd});`,
  ]
  return lines.map((l, i) => i === 0 ? l : ' '.repeat(indent) + l).join('\n')
}

/** The roll as a tilt of the up vector the right vector is crossed from. */
function tiltBasis ({ roll }: CameraOptions, { fwd, rgt, up }: Names): string[] {
  return [
    `vec3 wup = normalize(vec3(sin(${roll}), cos(${roll}), 0.0));`,
    `vec3 ${rgt} = normalize(cross(wup, ${fwd}));`,
    `vec3 ${up} = cross(${fwd}, ${rgt});`,
  ]
}

/** The basis from the horizon's up, then rolled about the view axis (the other way round when mirrored). */
function rotateBasis ({ roll, handed = 1 }: CameraOptions, { fwd, rgt, up }: Names): string[] {
  const sign = handed < 0 ? '-' : ''
  return [
    `vec3 ${rgt} = normalize(cross(vec3(0.0, 1.0, 0.0), ${fwd}));`,
    `vec3 ${up} = cross(${fwd}, ${rgt});`,
    `float camC = cos(${roll}), camS = ${sign}sin(${roll});`,
    `vec3 camR = ${rgt} * camC - ${up} * camS;`,
    `${up} = ${rgt} * camS + ${up} * camC;`,
    `${rgt} = camR;`,
  ]
}
