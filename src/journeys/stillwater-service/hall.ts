// What the sorting hall is made of that no photograph gives without shimmer:
// profiled sheeting, the carousel's plates and welded mesh. Each is a function
// of its own coordinate and is filtered in closed form over the pixel, so a
// wall of ribs settles into a flat, rougher wall with range and never beats
// against the raster. Needs the stillwater LIGHT chunk and the Δ material
// types ahead of it.

import { chunk } from '𐕣/glsl/chunk'
import { getRoute } from './route'


const loop = getRoute().legs.find(leg => leg.act === 'carousel')!

/** The carousel: its centre, its plates' edges, the wet tile's ride on them and their speed, metres and radians per second. */
export const CAROUSEL = {
  x:      loop.centerX,
  z:      loop.centerZ,
  outer:  3.56,
  inner:  2.5,
  radius: 3.05,
  height: 1.37,
  speed:  0.21,
  plates: 36,
} as const

/** Sheeting: rib pitch, how proud a rib stands, a sheet's cover width, the dado's top. */
const SHEET = { pitch: 0.25, depth: 0.035, cover: 1, dado: 1.75 } as const

/** Every fifth sheet of the roof is a translucent one. */
const ROOFLIGHT = { every: 5, at: 2 } as const

const n = (v: number) => v.toFixed(4)

export const HALL = chunk('stillwater/hall', /* glsl */`
/** How much of a pixel fw wide a line half-width half, d away, covers. */
float lineIn (float d, float halfWidth, float fw) {
  return clamp((min(d + fw * 0.5, halfWidth) - max(d - fw * 0.5, -halfWidth)) / max(fw, 1e-5), 0.0, 1.0);
}

/** Distance to the nearest multiple of period. */
float nearest (float x, float period) {
  return abs(fract(x / period + 0.5) - 0.5) * period;
}

/** The sheet's section over one pitch, 0 in the pan and 1 on the crown. */
float ribAt (float x) {
  float d = abs(fract(x) - 0.5);
  return 1.0 - smoothstep(0.15, 0.27, d);
}

/**
 * Profiled steel sheeting with its ribs upright (across the roof, on it). The
 * slope is the profile's own difference across the pixel, which is its mean
 * there exactly; what that averages away comes back as roughness.
 */
Surface cladding (Surface s, vec3 p, vec2 uv) {
  bool roof = abs(s.normal.y) > 0.6;
  float along = roof ? p.z : uv.x;
  float down = roof ? p.x : p.y;
  float fw = max(fwidth(along), 1e-4);
  float fy = max(fwidth(down), 1e-4);
  float x = along / ${n(SHEET.pitch)};
  float w = max(fw / ${n(SHEET.pitch)}, 0.02);
  float slope = (ribAt(x + w * 0.5) - ribAt(x - w * 0.5)) * ${n(SHEET.depth / SHEET.pitch)} / w;
  float blur = smoothstep(0.1, 0.7, w);
  vec3 side = roof || abs(s.normal.x) > 0.6 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
  s.normal = normalize(s.normal - side * slope);
  s.rough = sqrt(min(s.rough * s.rough + 0.14 * blur, 1.0));
  // A pan sees less of the room than a crown does.
  s.ao = mix(0.74 + 0.26 * ribAt(x), 0.86, blur);

  // Sheets lap every metre and at the girts, a dark line and its shadow.
  float sheet = floor(along / ${n(SHEET.cover)});
  float tone = hash12(vec2(sheet, roof ? 3.0 : 9.0));
  s.albedo *= 0.94 + 0.06 * tone;
  s.albedo *= 1.0 - 0.55 * lineIn(nearest(along, ${n(SHEET.cover)}), 0.004, fw);
  if (roof)
    return s;

  // A darker dado to shoulder height, as a store paints what trolleys hit.
  float dado = clamp((${n(SHEET.dado)} - p.y) / fy + 0.5, 0.0, 1.0);
  s.albedo = mix(s.albedo, vec3(0.2, 0.3, 0.29), dado);

  // Fixings in the pans at each girt, a few of them weeping rust.
  float pan = nearest(along, ${n(SHEET.pitch)});
  float row = nearest(p.y - 1.9, 1.8);
  float head = lineIn(pan, 0.011, fw) * lineIn(row, 0.011, fy);
  float id = hash12(vec2(floor(along / ${n(SHEET.pitch)} + 0.5), floor((p.y - 1.9) / 1.8) + 1.0));
  float fall = fract((p.y - 1.9) / 1.8);
  float weep = lineIn(pan + 0.006 * noise2(vec2(p.y * 9.0, id * 40.0)), 0.012, max(fw, 0.012)) * smoothstep(0.45, 1.0, fall) * step(0.78 - 0.12 * uLap, id);

  // The sea's damp up from the floor, higher every lap, and what runs down
  // the sheets from the eaves.
  float ragged = noise2(vec2(along * 1.7, 3.0)) * 0.5 + noise2(vec2(along * 6.0, p.y * 1.5)) * 0.3;
  float damp = 1.0 - smoothstep(0.5, 1.5 + 0.5 * uLap, p.y - ragged * 0.7);
  float run = smoothstep(0.55, 0.9, noise2(vec2(along * 2.6, p.y * 0.12))) * smoothstep(2.5, 7.0, p.y);
  float stain = noise2(vec2(along * 0.5, p.y * 0.4));
  s.albedo *= 1.0 - 0.16 * smoothstep(0.35, 0.8, stain);
  s.albedo *= mix(vec3(1.0), vec3(0.72, 0.68, 0.58), run * 0.6);
  s.albedo = mix(s.albedo, vec3(0.21, 0.1, 0.05), clamp(weep * 0.6 + damp * damp * 0.55, 0.0, 0.8));
  s.albedo *= 1.0 - head * 0.6;
  s.rough = mix(s.rough, 0.8, clamp(damp + weep, 0.0, 1.0) * 0.6);
  return s;
}

/** The roof's translucent sheets: the overcast through dirty fibreglass. */
vec3 rooflight (vec3 N, vec3 p) {
  if (N.y > -0.6)
    return vec3(0.0);
  float strip = mod(floor(p.z / ${n(SHEET.cover)}), ${n(ROOFLIGHT.every)}) == ${n(ROOFLIGHT.at)} ? 1.0 : 0.0;
  float moss = noise2(p.xz * vec2(0.7, 3.0)) * 0.5 + noise2(p.xz * vec2(3.0, 9.0)) * 0.25;
  return skyLight(vec3(0.0, 1.0, 0.0)) * vec3(0.8, 0.92, 0.84) * strip * (1.05 - moss);
}

/**
 * The carousel's belt of overlapping plates: crescents that slide over each
 * other round the bend, scuffed along the way the bags are dragged off, and
 * still wet where the tile has been.
 */
Surface plates (Surface s, vec3 p) {
  vec2 d = p.xz - vec2(${n(CAROUSEL.x)}, ${n(CAROUSEL.z)});
  float r = length(d);
  float across = clamp((r - ${n(CAROUSEL.inner)}) / ${n(CAROUSEL.outer - CAROUSEL.inner)}, 0.0, 1.0);
  float bow = (across - across * across) * 0.34;
  float turn = atan(d.x, d.y) - uTime * ${n(CAROUSEL.speed)};
  float f = (turn + bow) * ${n(CAROUSEL.plates / (Math.PI * 2))};
  float width = r * ${n(Math.PI * 2 / CAROUSEL.plates)};
  float fw = max(length(fwidth(p.xz)), 1e-4);
  float at = fract(f) * width;
  float id = hash12(vec2(mod(floor(f), ${n(CAROUSEL.plates)}), 5.0));
  // Each plate's leading edge stands over the next: a worn bright lip, and
  // the gap's shadow behind it.
  float lip = lineIn(min(at, width - at), 0.008, fw);
  float gap = lineIn(at - 0.024, 0.016, fw);
  float near = 1.0 - smoothstep(0.01, 0.05, fw);
  float scuff = noise2(vec2(r * 60.0, (turn + id * 9.0) * r * 1.6)) * noise2(vec2(r * 17.0, turn * r * 4.0 + id * 31.0));
  float wet = smoothstep(0.5, 0.75, noise2(vec2(turn * 2.4, r * 1.6) + 4.0) * 0.7 + 0.25 * smoothstep(0.7, 0.0, abs(fract(turn * 0.15915494 + 0.5) - 0.5) * 6.2831853));
  s.albedo *= 0.8 + 0.35 * id;
  s.albedo = mix(s.albedo, vec3(0.24), smoothstep(0.2, 0.7, scuff) * 0.7 * (0.4 + 0.6 * near));
  s.albedo *= 1.0 - gap * 0.75;
  s.albedo = mix(s.albedo, vec3(0.3), lip * 0.7);
  vec3 tangent = vec3(d.y, 0.0, -d.x) / max(r, 1e-3);
  s.normal = normalize(s.normal + tangent * (fract(f) - 0.5) * 0.07 * near);
  s.albedo *= 1.0 - wet * 0.35;
  s.rough = mix(s.rough + scuff * 0.2, 0.14, wet * 0.8);
  return s;
}

/** Welded mesh, 4 mm wire at 50 mm: what of the pixel is wire. */
float weldmesh (vec2 uv) {
  vec2 fw = max(fwidth(uv), vec2(1e-4));
  float a = lineIn(nearest(uv.x, 0.05), 0.0022, fw.x);
  float b = lineIn(nearest(uv.y, 0.05), 0.0022, fw.y);
  vec2 mean = clamp(fw / 0.05 - 0.4, 0.0, 1.0);
  a = mix(a, 0.088, mean.x);
  b = mix(b, 0.088, mean.y);
  return 1.0 - (1.0 - a) * (1.0 - b);
}
`)
