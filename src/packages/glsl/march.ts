// The raymarch kit: the functions every raymarched journey writes around its
// own distance field, as generators. GLSL ES 1.00 has no function pointers, so
// each takes the name of the journey's map function and emits a copy for it,
// as `valueNoise2('hash21')` does for a hash. Numbers are passed as the strings
// they are spelled with, so a generated function is the journey's own, byte
// for byte (tools/shader-digest.ts holds them to that).
//
// The output starts at its first keyword and indents its body by two spaces
// past a two-space margin, so it reads in place in a template:
//
//   ${normalTetra({ map: 'mapScene', eps: '0.0015 + 0.0016 * t' })}

export interface NormalOptions {

  /** The function's name (default calcNormal). */
  name?: string;

  /** The distance function: float map(vec3). */
  map: string;

  /** The position parameter's name (default p). */
  p?: string;

  /** The finite-difference step, a GLSL expression that may use `t`, the hit distance. */
  eps: string;
}

export interface OcclusionOptions {

  /** The function's name (default calcAO). */
  name?: string;

  /** The distance function: float map(vec3). */
  map: string;

  /** The position parameter's name (default p). */
  p?: string;

  /** Samples along the normal, and where the first one is. */
  taps:  number;
  first: string;

  /** Spacing between samples, how fast each counts for less, and the result's gain. */
  spacing: string;
  falloff: string;
  gain:    string;
}

/** A surface normal from four taps on a tetrahedron (Iñigo Quílez's): vec3 name(vec3 p, float t). */
export function normalTetra ({ name = 'calcNormal', map, p = 'p', eps }: NormalOptions): string {
  return `vec3 ${name}(vec3 ${p}, float t) {
    vec2 e = vec2(1.0, -1.0) * (${eps});
    return normalize(
      e.xyy * ${map}(${p} + e.xyy) +
      e.yyx * ${map}(${p} + e.yyx) +
      e.yxy * ${map}(${p} + e.yxy) +
      e.xxx * ${map}(${p} + e.xxx));
  }`
}

/** Ambient occlusion from `taps` distance samples along the normal: float name(vec3 p, vec3 n). */
export function occlusion ({ name = 'calcAO', map, p = 'p', taps, first, spacing, falloff, gain }: OcclusionOptions): string {
  return `float ${name}(vec3 ${p}, vec3 n) {
    float occ = 0.0, sca = 1.0;
    for (int i = 0; i < ${taps}; i++) {
      float h = ${first} + ${spacing} * float(i);
      occ += (h - ${map}(${p} + n * h)) * sca;
      sca *= ${falloff};
    }
    return clamp(1.0 - ${gain} * occ, 0.0, 1.0);
  }`
}
