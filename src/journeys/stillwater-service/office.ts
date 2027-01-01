// What the annex is made of: carpet tiles, a lay-in ceiling on its bars, the
// troffers in it, fabric screens and painted columns, each marked by how high
// the water has stood; and the ceiling as standing water sees it. Lines are
// filtered over the pixel (lines.ts). Needs the stillwater LIGHT chunk ahead.

import { chunk } from '𐕣/glsl/chunk'
import { LINES } from './lines'
import { ANNEX, RIGS } from './rigs'


/** The carpet's top, and how deep the flood stands on it each lap, metres: lap 2's stays under the trough's floor, 5 cm up. */
export const CARPET = RIGS[ANNEX].min[1] + 0.35

export const FLOOD = [ 0, 0.03, 0.61 ] as const

/** A troffer fills two of the ceiling's tiles; the bars are laid out from it. */
export const TROFFER = { x: 1.16, z: 0.56, tile: 0.6 } as const

/** A lamp of the annex's grid, from a point in plan: its cell, and the point measured from its middle. */
const LAMP_FRAME = chunk('stillwater/lampFrame', /* glsl */`
const int ANNEX = ${ANNEX};

vec2 fromLamp (vec2 q, out vec2 cell) {
  vec4 g = uRoomGrid[ANNEX];
  vec2 at = (q - g.xy) / g.zw;
  cell = floor(at);
  return (at - cell - 0.5) * g.zw;
}
`)

const n = (v: number) => v.toFixed(4)

/**
 * The room as its water mirrors it: the ray taken up to the ceiling plane,
 * which there is either a troffer, alive or dead, or a tile; past the walls
 * the fogged glass; and so low that the screens stand in the way, dark.
 */
export const CEILING_MIRROR = chunk('stillwater/ceilingMirror', /* glsl */`
vec3 ceilingMirror (vec3 p, vec3 R) {
  float up = max(R.y, 0.03);
  float range = (uRoomMax[ANNEX].w - p.y) / up;
  vec2 q = p.xz + R.xz * range;
  vec2 cell;
  vec2 o = abs(fromLamp(q, cell));
  float soft = 0.03 + range * 0.02;
  vec2 cover = 1.0 - smoothstep(vec2(${n(TROFFER.x / 2)}, ${n(TROFFER.z / 2)}) - soft, vec2(${n(TROFFER.x / 2)}, ${n(TROFFER.z / 2)}) + soft, o);
  vec3 tint = uRoomLamp[ANNEX].rgb;
  vec3 seen = tint * (0.07 + 4.0 * cover.x * cover.y * lampAlive(ANNEX, cell));
  vec2 past = max(uRoomMin[ANNEX].xz - q, q - uRoomMax[ANNEX].xz);
  seen = mix(seen, hazeAt(R) * 0.7, smoothstep(-0.5, 0.5, max(past.x, past.y)));
  return mix(tint * 0.03, seen, smoothstep(0.03, 0.2, R.y));
}
`, [ LAMP_FRAME ])

export const OFFICE = chunk('stillwater/office', /* glsl */`
/** How deep the flood stands on the carpet this lap. */
float floodDepth () {
  return uLap < 0.5 ? ${n(FLOOD[0])} : uLap < 1.5 ? ${n(FLOOD[1])} : ${n(FLOOD[2])};
}

/** What the flood has done to a thing stood in it: wicked up dark, a silt line where it stopped. */
Surface soaked (Surface s, float high, float along, float wick) {
  if (uLap < 0.5)
    return s;
  float line = floodDepth() + wick * (0.6 + 0.8 * noise2(vec2(along * 2.1, 4.0)) + 0.3 * noise2(vec2(along * 9.0, 1.0)));
  float wet = 1.0 - smoothstep(line - 0.05, line, high);
  float silt = smoothstep(line - 0.06, line, high) * (1.0 - smoothstep(line, line + 0.02, high));
  s.albedo *= mix(vec3(1.0), vec3(0.5, 0.47, 0.4), wet);
  s.albedo *= mix(vec3(1.0), vec3(0.62, 0.52, 0.38), silt);
  return s;
}

/**
 * Carpet tiles, half a metre, laid quarter-turned: the pile of each leans its
 * own way, so neighbours are a tone apart from wherever they are looked at.
 */
Surface carpet (Surface s, vec3 p, vec3 V) {
  vec2 at = p.xz / 0.5;
  vec2 cell = floor(at);
  vec2 fw = max(fwidth(p.xz), vec2(1e-4));
  float px = max(fw.x, fw.y);
  bool turned = mod(cell.x + cell.y, 2.0) > 0.5;
  float id = hash12(cell + 0.61);
  vec2 lie = (turned ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * (id > 0.5 ? 1.0 : -1.0);
  float lean = dot(normalize(V.xz + 1e-4), lie);
  s.albedo *= 0.94 + 0.12 * id + 0.07 * lean;

  // Loops in rows a centimetre apart, flecked; both gone before they are a pixel.
  vec2 row = turned ? p.zx : p.xz;
  float loops = 0.5 + 0.5 * cos(row.x * 628.3185) * cos(row.y * 420.0);
  float fleck = noise2(p.xz * 130.0);
  float close = 1.0 - smoothstep(0.002, 0.007, px);
  s.albedo *= mix(1.0, (0.72 + 0.4 * loops) * (0.72 + 0.56 * fleck), close);
  float seam = max(lineIn(nearest(p.x, 0.5), 0.003, fw.x), lineIn(nearest(p.z, 0.5), 0.003, fw.y));
  s.albedo *= 1.0 - 0.5 * seam;

  // Trodden paths and old spills; then the flood, patchy on its way in.
  float trod = smoothstep(0.35, 0.75, noise2(p.xz * 0.5 + 3.0) * 0.75 + noise2(p.xz * 2.1) * 0.25);
  s.albedo *= 1.0 - 0.2 * trod;
  float spill = noise2(p.xz * 1.3 + 17.0) + 0.25 * noise2(p.xz * 6.0);
  s.albedo *= 1.0 - 0.28 * smoothstep(1.0, 1.05, spill) * (1.0 - 0.6 * smoothstep(1.07, 1.11, spill));
  s.albedo *= 1.0 - 0.45 * step(0.5, uLap);
  s.rough = 1.0;
  return s;
}

/** Mineral tiles on white bars, laid out so that a troffer fills two of them. */
Surface layInCeiling (Surface s, vec3 p) {
  vec4 g = uRoomGrid[ANNEX];
  vec2 q = p.xz - g.xy - 0.5 * g.zw + vec2(0.0, ${n(TROFFER.tile / 2)});
  vec2 cell = floor(q / ${n(TROFFER.tile)});
  vec2 fw = max(fwidth(p.xz), vec2(1e-4));
  float px = max(fw.x, fw.y);
  float id = hash12(cell + 0.17);
  float pits = smoothstep(0.62, 0.8, noise2(p.xz * vec2(55.0, 90.0)));
  s.albedo *= 0.95 + 0.07 * id;
  s.albedo *= 1.0 - 0.3 * mix(pits, 0.2, smoothstep(0.003, 0.012, px));

  // Water from the roof over it: rings of it, dried one inside the other.
  float leak = noise2(p.xz * 0.42 + 9.0) * 0.8 + noise2(p.xz * 2.6) * 0.2;
  float reach = 0.74 - 0.08 * uLap;
  float stain = smoothstep(reach, reach + 0.03, leak);
  float ring = stain * (1.0 - smoothstep(reach + 0.03, reach + 0.07, leak));
  s.albedo *= mix(vec3(1.0), vec3(0.78, 0.66, 0.46), stain * 0.55 + ring * 0.45);

  // Where it has come down: a black square with the slab far up in it.
  float gone = step(0.985 - 0.05 * uLap, hash12(cell + 5.3));
  s.albedo *= 1.0 - 0.94 * gone;

  vec2 d = vec2(nearest(q.x, ${n(TROFFER.tile)}), nearest(q.y, ${n(TROFFER.tile)}));
  float bar = max(lineIn(d.x, 0.012, fw.x), lineIn(d.y, 0.012, fw.y));
  float shade = max(lineIn(d.x - 0.017, 0.005, fw.x), lineIn(d.y - 0.017, 0.005, fw.y));
  s.albedo *= 1.0 - 0.4 * shade;
  s.albedo = mix(s.albedo, vec3(0.74, 0.76, 0.72) * (0.8 + 0.2 * (1.0 - stain)), bar);
  s.rough = mix(0.95, 0.5, bar);
  return s;
}

/**
 * A troffer's face: two tubes behind a louvre of bright blades. The blades cut
 * the tubes off from low down, so a far one is a dimmer panel than a near one.
 */
vec3 troffer (vec3 p, vec3 N, vec3 V, vec3 tint) {
  vec2 cell;
  vec2 o = fromLamp(p.xz, cell);
  float alive = lampAlive(ANNEX, cell);
  if (N.y > -0.6)
    return tint * mix(0.02, 0.25, alive);
  vec2 fw = max(fwidth(p.xz), vec2(1e-4));
  float off = (abs(o.y) - 0.14) / 0.045;
  float tube = exp(-off * off);
  float blade = max(lineIn(nearest(o.x, 0.097), 0.006, fw.x), lineIn(nearest(o.y, 0.14), 0.006, fw.y));
  float rim = max(smoothstep(${n(TROFFER.x / 2 - 0.03)}, ${n(TROFFER.x / 2 - 0.02)}, abs(o.x)), smoothstep(${n(TROFFER.z / 2 - 0.03)}, ${n(TROFFER.z / 2 - 0.02)}, abs(o.y)));
  float cut = smoothstep(0.1, 0.55, abs(V.y));
  float glow = mix(2.6, 2.2 + 4.6 * tube, cut) * (1.0 - 0.45 * blade);
  return tint * mix(0.03, mix(glow, 0.9, rim), alive);
}

/** Woven cloth stretched over a panel: a weave close to, a nap further off. */
Surface woven (Surface s, vec3 p, vec2 uv) {
  float px = max(length(fwidth(uv)), 1e-4);
  float close = 1.0 - smoothstep(0.0012, 0.004, px);
  float weave = sin(uv.x * 1570.0) * sin(uv.y * 1570.0);
  s.albedo *= 1.0 + 0.22 * weave * close;
  s.albedo *= 0.9 + 0.14 * noise2(uv * vec2(7.0, 2.0)) + 0.06 * noise2(uv * 31.0);
  float worn = smoothstep(0.55, 0.85, noise2(uv * 1.6 + 5.0));
  s.albedo *= mix(vec3(1.0), vec3(0.82, 0.77, 0.66), worn * 0.6);
  s.rough = 1.0;
  return soaked(s, p.y - ${n(CARPET)}, uv.x, 0.22);
}

/** Painted plasterboard: a rubber skirting, scuffs at trolley height, damp down from the slab. */
Surface gypsum (Surface s, vec3 p, vec2 uv) {
  float high = p.y - ${n(CARPET)};
  float fy = max(fwidth(p.y), 1e-4);
  s.albedo *= 0.95 + 0.06 * noise2(uv * 9.0);
  float scuff = smoothstep(0.66, 0.8, noise2(vec2(uv.x * 5.0, p.y * 46.0))) * smoothstep(0.1, 0.3, high) * (1.0 - smoothstep(0.7, 1.1, high));
  s.albedo *= 1.0 - 0.16 * scuff;
  float drop = noise2(vec2(uv.x * 3.1, 2.0)) * 0.9 + noise2(vec2(uv.x * 11.0, 7.0)) * 0.3;
  float damp = smoothstep(${n(RIGS[ANNEX].max[1])} - drop * (0.5 + 0.4 * uLap), ${n(RIGS[ANNEX].max[1])} + 0.2, p.y);
  s.albedo *= mix(vec3(1.0), vec3(0.62, 0.5, 0.33), damp);
  s = soaked(s, high, uv.x, 0.3);
  float skirting = clamp((0.11 - high) / fy + 0.5, 0.0, 1.0);
  s.albedo = mix(s.albedo, vec3(0.05, 0.055, 0.06), skirting);
  s.rough = mix(s.rough, 0.45, skirting);
  return s;
}

/** A terminal nobody logged out of: rows of text on a tube, and the band that rolls down it. */
vec3 terminal (vec3 p, vec2 uv, vec3 tint) {
  float fy = max(fwidth(p.y), 1e-4);
  float row = floor(p.y / 0.014);
  float said = step(hash12(vec2(row, floor(uv.x * 0.7))), 0.6);
  float word = step(0.42, noise2(vec2(uv.x * 95.0, row * 7.0)));
  float ink = said * word * lineIn(nearest(p.y, 0.014), 0.0035, fy);
  float roll = fract(p.y * 1.7 + uTime * 0.21);
  return tint * (0.16 + 1.5 * ink) * (0.85 + 0.3 * smoothstep(0.8, 1.0, roll));
}
`, [ LINES, LAMP_FRAME ])
