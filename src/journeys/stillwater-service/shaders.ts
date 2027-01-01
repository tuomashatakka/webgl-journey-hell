// GLSL ES 3.00 for the stillwater service: one shared chunk for the warp, the
// fog, the light and the rooms, and a program per kind of thing drawn.

import { EQUIRECT_UV, MATERIAL_GLSL, SAMPLE_MATERIAL, SHADE_AMBIENT, SHADE_BRDF, SKY_IRRADIANCE, SKY_RADIANCE, SKY_TEXEL } from '𐕣/delta/glsl'
import { HASH12 } from '𐕣/glsl/hash'
import { POST_ENCODE, POST_LUMA } from '𐕣/glsl/post'
import { FLUME, SECTION } from './route'
import { BELT } from './belt'
import { BREAKWATER } from './breakwater'
import { ROOM_COUNT } from './rigs'
import { HALL } from './hall'
import { CEILING_MIRROR, OFFICE } from './office'
import { KIND } from './stage'
import { chunk } from '𐕣/glsl/chunk'
import { program } from '𐕣/glsl/program'


const kinds    = Object.entries(KIND).map(([ name, id ]) => `const int K_${name.toUpperCase()} = ${id};`)
  .join('\n')

export const breakwater = Object.entries(BREAKWATER).map(([ name, v ]) => `const float BW_${name.toUpperCase()} = ${Number.isInteger(v) ? `${v}.0` : v};`)
  .join('\n')

const sections = Object.entries(SECTION).map(([ name, id ]) => `const float S_${name.toUpperCase()} = ${id}.0;`)
  .join('\n')

const RADIUS = FLUME.radius.toFixed(4)
const INNER  = (FLUME.radius + FLUME.shell * 0.5).toFixed(4)
const PITCH  = FLUME.flange.toFixed(4)

/** The warp: everything but the metre round the rider comes apart. */
export const WARP = chunk('stillwater/WARP', /* glsl */`
uniform mat4 uViewProjection;
uniform vec3 uEye;
uniform vec3 uForward;
uniform float uWarp;
uniform float uTime;

vec3 warpWorld (vec3 p) {
  vec3 d = p - uEye;
  float dist = length(d);
  float w = uWarp * smoothstep(2.5, 24.0, dist);
  if (w <= 0.0)
    return p;
  float along = dot(d, uForward);
  d += uForward * along * w * 0.38 * sin(uTime * 0.19);
  float reach = min(dist * 0.07, 3.0);
  d += vec3(sin(p.z * 0.21 + uTime * 0.9), 0.6 * sin(p.x * 0.17 - uTime * 0.7),
    sin(p.x * 0.23 + p.y * 0.19 + uTime * 0.8)) * w * reach;
  // The twist levels off with range: turning on without end, two corners of a
  // far sea cell end up whole turns apart and the cell sweeps past the eye.
  float a = w * dist / (1.0 + dist / 180.0) * 0.011 * (1.0 + 0.6 * sin(uTime * 0.13));
  float c = cos(a);
  float s = sin(a);
  d = d * c + cross(uForward, d) * s + uForward * dot(uForward, d) * (1.0 - c);
  d.y += w * min(dist * dist, 4.0e6) * 0.0011;
  return uEye + d;
}
`)

/** Sky, haze, fog, rooms and light: everything a lit fragment needs. */
export const LIGHT = chunk('stillwater/LIGHT', /* glsl */`
// 1 when the scene target is the encoded 8-bit fallback: what is written is encoded.
uniform float uEncode;
vec3 sceneOut (vec3 c) { return uEncode > 0.5 ? postEncode(c) : c; }
uniform vec3 uEye;
uniform float uTime;
uniform float uLap;
uniform float uWarp;
uniform float uDissolve;
uniform sampler2D uSky;
uniform float uSkyExposure;
uniform float uSkyYaw;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec4 uRoomMin[${ROOM_COUNT}];
uniform vec4 uRoomMax[${ROOM_COUNT}];
uniform vec4 uRoomGrid[${ROOM_COUNT}];
uniform vec4 uRoomLamp[${ROOM_COUNT}];

float noise2 (vec2 p) {
  vec2 i = floor(p);
  vec2 u = fract(p);
  u = u * u * (3.0 - 2.0 * u);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x),
    mix(hash12(i + vec2(0, 1)), hash12(i + 1.0), u.x), u.y);
}

/**
 * The pall over everything outside: the morning drained to a blue-grey
 * overcast, dimmed, with its bright patch pressed flat so no sun shows
 * through. Every sky sample, reflection and bit of skylight passes through it.
 */
vec3 pall (vec3 c) {
  float l = postLuma(c);
  return mix(vec3(l), c, 0.2) * vec3(0.84, 0.95, 1.0) * 0.84 / (1.0 + l * 0.5);
}

vec3 skyAt (vec3 d, float lod) {
  return pall(skyRadiance(textureLod(uSky, equirectUv(d, uSkyYaw), lod).rgb, uSkyExposure));
}

/** Skylight on a surface facing n. */
vec3 skyLight (vec3 n) {
  return pall(skyIrradiance(uSky, n, uSkyYaw, uSkyExposure));
}

/** Each lap the morning is a little later and a little less kind. */
vec3 lapGrade () {
  return mix(vec3(1.0), mix(vec3(0.78, 0.76, 0.8), vec3(0.58, 0.55, 0.62), step(1.5, uLap)), step(0.5, uLap));
}

vec3 hazeAt (vec3 d) {
  return skyAt(normalize(vec3(d.x, clamp(d.y, -0.25, 0.1), d.z)), 5.5) * lapGrade();
}

const vec3 DEEP = vec3(0.005, 0.03, 0.042);

const float MIST_HEIGHT = 3.2;
const float MIST_DENSITY = 0.013;

/** Height fog over the sea: the same colour as the sky where they meet. */
vec3 fogged (vec3 color, vec3 p, float dist) {
  vec3 d = (p - uEye) / max(dist, 1e-3);
  float dy = (p.y - uEye.y) / 60.0;
  float column = abs(dy) < 1e-3 ? 1.0 : (1.0 - exp(-dy)) / dy;
  float density = 0.0047 * exp(-max(uEye.y, -5.0) / 60.0) * (1.0 + 0.35 * uLap);
  float fog = 1.0 - exp(-density * dist * max(column, 0.0));
  color = mix(color, hazeAt(d), clamp(fog, 0.0, 1.0));
  // Murk only along the part of the sight line that is below the surface:
  // continuous as the eye crosses sea level, and nothing inside the tube.
  float lo = min(uEye.y, p.y);
  float hi = max(uEye.y, p.y);
  float wet = lo >= 0.0 ? 0.0 : hi <= 0.0 ? 1.0 : -lo / max(hi - lo, 1e-3);
  // Sea mist: a layer lying on the water, thick at the surface and gone a
  // few metres up, in banks that drift. Exponential in height, so the depth
  // along the sight line is exact; the banks are sampled twice along it.
  float ya = max(uEye.y, 0.0);
  float yb = max(p.y, 0.0);
  float ea = exp(-ya / MIST_HEIGHT);
  float eb = exp(-yb / MIST_HEIGHT);
  float mean = abs(yb - ya) < 1e-3 ? ea : (ea - eb) * MIST_HEIGHT / (yb - ya);
  vec2 drift = vec2(uTime * 0.25, uTime * 0.11);
  vec2 m1 = mix(uEye.xz, p.xz, 0.5) + drift;
  vec2 m2 = p.xz + drift;
  float banks = noise2(m1 * 0.03) * 0.5 + noise2(m2 * 0.03 + 7.1) * 0.5;
  banks = 0.12 + 1.9 * smoothstep(0.3, 0.8, banks + noise2(m2 * 0.11) * 0.25 - 0.12);
  float mist = 1.0 - exp(-MIST_DENSITY * (1.0 + 0.4 * uLap) * dist * (1.0 - wet) * mean * banks);
  color = mix(color, hazeAt(d) * 1.04, mist);
  float murk = 1.0 - exp(-dist * wet * (0.075 + 0.05 * uLap));
  color = mix(color, DEEP * (0.6 + 0.4 * exp(min(p.y, 0.0) * 0.12)) * lapGrade(), murk);
  return color;
}

/** Which room holds p, -1 outside; the openness is in min.w. */
int roomAt (vec3 p) {
  for (int i = 0; i < ${ROOM_COUNT}; i++)
    if (all(greaterThanEqual(p, uRoomMin[i].xyz - 0.02)) && all(lessThanEqual(p, uRoomMax[i].xyz + 0.02)))
      return i;
  return -1;
}

/** Lamps fail lap by lap, the same ones in the light and in the fitting. */
float lampAlive (int room, vec2 cell) {
  float h = hash12(cell + float(room) * 17.13 + 3.7);
  float alive = uLap < 0.5 ? 1.0 : uLap < 1.5 ? step(0.32, h) : step(0.78, h);
  float flicker = step(0.18, fract(sin(dot(cell, vec2(12.9, 78.2)) + uTime * (3.0 + 7.0 * h)) * 43758.5));
  return alive * mix(1.0, flicker, step(0.5, uLap) * step(h, 0.9));
}

vec2 lampCell (int room, vec3 p) {
  vec4 g = uRoomGrid[room];
  return floor((p.xz - g.xy) / g.zw);
}

vec3 lampsAt (int room, Surface s, vec3 p, vec3 V) {
  vec4 g = uRoomGrid[room];
  vec4 lamp = uRoomLamp[room];
  vec2 lo = floor((uRoomMin[room].xz - g.xy) / g.zw);
  vec2 hi = floor((uRoomMax[room].xz - g.xy) / g.zw) - 1.0;
  // The four lamps round p, each weighted bilinearly, so nothing switches.
  vec2 f = (p.xz - g.xy) / g.zw - 0.5;
  vec2 base = floor(f);
  vec3 sum = vec3(0.0);
  float fill = 0.0;
  for (int j = 0; j < 2; j++)
    for (int i = 0; i < 2; i++) {
      vec2 cell = base + vec2(i, j);
      vec2 o = abs(f - cell);
      float weight = (1.0 - o.x) * (1.0 - o.y) * 2.2;
      cell = clamp(cell, lo, hi);
      float alive = lampAlive(room, cell) * weight;
      vec3 at = vec3(g.x + (cell.x + 0.5) * g.z, uRoomMax[room].w, g.y + (cell.y + 0.5) * g.w);
      vec3 L = at - p;
      float d2 = dot(L, L);
      sum += shadeBrdf(s, V, L * inversesqrt(d2)) * lamp.rgb * lamp.w * alive / (d2 + 0.4);
      fill += alive;
    }
  return sum + s.albedo * s.ao * lamp.rgb * lamp.w * 0.012 * fill;
}

vec3 lit (Surface s, vec3 p, vec3 V, float occlusion) {
  vec3 N = s.normal;
  vec3 irradiance = skyLight(N) * lapGrade();
  vec3 reflected = skyAt(reflect(-V, N), 2.5 + s.rough * 7.0) * lapGrade();
  vec3 sun = shadeBrdf(s, V, uSunDir) * uSunColor * lapGrade();
  vec3 outdoor = sun + shadeAmbient(s, V, irradiance, reflected, occlusion);
  if (p.y < 0.0) {
    float depth = exp(p.y * 0.22);
    vec2 q = p.xz * 0.9 + p.y * 0.3;
    float caustic = pow(abs(sin(q.x + sin(q.y * 1.3 + uTime) * 1.4) * sin(q.y * 1.1 + sin(q.x * 0.8 - uTime * 0.8))), 6.0);
    outdoor = outdoor * vec3(0.35, 0.75, 0.8) * depth + s.albedo * vec3(0.3, 0.8, 0.8) * caustic * depth * max(N.y, 0.0) * 1.6;
  }
  int room = roomAt(p);
  if (room < 0)
    return outdoor;
  float open = uRoomMin[room].w;
  vec3 inside = lampsAt(room, s, p, V) + outdoor * open;
  inside += s.albedo * vec3(1.0, 0.08, 0.03) * 0.16 * step(1.5, uLap) * (0.7 + 0.3 * sin(uTime * 3.1));
  return inside;
}

/** The ending takes the far things first. */
void dissolve (vec3 p, float dist) {
  if (uDissolve <= 0.0)
    return;
  float n = noise2(p.xz * 0.6 + p.y * 0.9) * 0.7 + noise2(p.xz * 3.1 - p.y) * 0.3;
  if (n < uDissolve * 1.55 - (1.0 - smoothstep(0.0, 70.0, dist)) * 0.55)
    discard;
}
`, [ POST_ENCODE, POST_LUMA, HASH12, EQUIRECT_UV, SKY_TEXEL, SKY_RADIANCE, SKY_IRRADIANCE, SHADE_BRDF, SHADE_AMBIENT ])

export const worldVert = program({
  dialect:   '300',
  stage:     'vertex',
  precision: 'highp',
  chunks:    [
    chunk('stillwater/worldVert:0', /* glsl */`layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
uniform vec3 uOffset;
out vec3 vWorld;
out vec3 vNormal;
out float vDist;
`),
    WARP,
    chunk('stillwater/worldVert:1', /* glsl */`
void main () {
  vec3 p = aPosition + uOffset;
  vWorld = p;
  vNormal = aNormal;
  vDist = length(p - uEye);
  gl_Position = uViewProjection * vec4(warpWorld(p), 1.0);
}
`),
  ],
})

export const worldFrag = program({
  dialect:   '300',
  stage:     'fragment',
  precision: 'highp',
  chunks:    [
    MATERIAL_GLSL,
    SAMPLE_MATERIAL,
    LIGHT,
    HALL,
    OFFICE,
    CEILING_MIRROR,
    chunk('stillwater/worldFrag', /* glsl */`${kinds}
${breakwater}
uniform int uKind;
uniform float uLayer;
uniform vec3 uTint;
uniform float uRough;
in vec3 vWorld;
in vec3 vNormal;
in float vDist;
out vec4 fragColor;

float grid (vec2 p, float width) {
  vec2 l = abs(fract(p + 0.5) - 0.5);
  float c = min(l.x, l.y);
  return 1.0 - smoothstep(width, width + fwidth(c) + 1e-4, c);
}

void main () {
  vec3 p = vWorld;
  dissolve(p, vDist);
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uEye - p);
  vec2 uv = abs(N.y) > 0.6 ? p.xz : abs(N.x) > 0.6 ? p.zy : p.xy;
  float alpha = 1.0;
  vec3 color;

  if (uKind == K_LAMP) {
    int room = roomAt(p - N * 0.05);
    float alive = room < 0 ? 1.0 : lampAlive(room, lampCell(room, p));
    color = uTint * mix(0.03, 5.0, alive) * lapGrade();
  }
  else if (uKind == K_TROFFER)
    color = troffer(p, N, V, uTint) * lapGrade();
  else if (uKind == K_SCREEN)
    color = terminal(p, uv, uTint) * lapGrade();
  else if (uKind == K_GLASS) {
    float fresnel = 0.04 + 0.96 * pow(1.0 - abs(dot(N, V)), 5.0);
    vec3 R = reflect(-V, N * sign(dot(N, V)));
    color = skyAt(R, 1.5) * lapGrade() * (0.25 + 0.75 * fresnel) + uTint * 0.02;
    float grime = noise2(uv * vec2(1.3, 0.6)) * smoothstep(1.2, 0.0, fract(uv.y * 0.3));
    alpha = clamp(0.16 + fresnel * 0.7 + grime * 0.12, 0.0, 0.92);
  }
  else if (uKind == K_SPRAY) {
    // A plume per cell along the toe, each on its own clock: thrown up as a
    // crest breaks on the armour, leaning downwind toward the trestle, then
    // hanging as mist and gone. Higher and thicker every lap.
    float cell = floor((p.z - BW_SOUTH) / BW_SPRAY);
    float seed = hash12(vec2(cell, 7.3));
    float phase = fract(uTime / (6.5 + seed * 4.0) + seed);
    float up = 1.0 - min(phase * 3.5, 1.0);
    float top = (4.5 + 3.0 * seed) * (1.0 + 0.55 * uLap) * (1.0 - up * up);
    float y = max(p.y, 0.0);
    vec2 off = vec2(p.x - BW_SURF - BW_DRIFT * y, p.z - BW_SOUTH - (cell + 0.5) * BW_SPRAY);
    float width = 0.5 + y * 0.35 + phase * 2.0;
    float body = exp(-dot(off, off) / (width * width)) * (1.0 - smoothstep(BW_SPRAY * 0.3, BW_SPRAY * 0.5, abs(off.y)));
    float head = 1.0 - smoothstep(top * 0.55, top + 0.01, y);
    float life = smoothstep(0.0, 0.04, phase) * (1.0 - smoothstep(0.3, 0.85, phase));
    float n = noise2(vec2(off.x + off.y, y * 0.8) * 1.6 + vec2(seed * 31.0, -uTime * 1.4)) * 0.6
      + noise2(vec2(off.x - off.y, y) * 4.0 + vec2(0.0, -uTime * 3.0)) * 0.4;
    float density = body * head * life * smoothstep(0.25, 0.75, n + 0.25 * body);
    float lapAmount = uLap < 0.5 ? 0.35 : uLap < 1.5 ? 0.85 : 1.0;
    alpha = clamp(density * lapAmount * smoothstep(0.2, 0.6, abs(dot(N, V))) * smoothstep(1.5, 6.0, vDist), 0.0, 0.8);
    vec3 sky = skyLight(vec3(0.0, 1.0, 0.0));
    float forward = pow(max(dot(-V, uSunDir), 0.0), 6.0);
    color = (uTint * sky * 0.9 + uSunColor * forward * 0.35) * lapGrade();
  }
  else if (uKind == K_MESH) {
    // Welded wire on a frame: what it covers of the pixel, lit as the wire is.
    alpha = weldmesh(uv);
    if (alpha < 0.004)
      discard;
    Surface wire;
    wire.normal = N * sign(dot(N, V));
    wire.albedo = uTint;
    wire.rough = 0.5;
    wire.ao = 1.0;
    wire.metal = 0.0;
    wire.height = 0.0;
    color = lit(wire, p, V, 1.0);
  }
  else if (uKind == K_WATER) {
    // Standing water: clear, so what is under it shows through tinted by the
    // depth of it, and over it the room or the sky reflected through the same
    // light as everything else, on a surface that is never quite still.
    vec2 q = p.xz;
    vec2 ripple = vec2(noise2(q * 1.7 + uTime * 0.35) - noise2(q * 1.7 + vec2(3.1, uTime * 0.3)),
      noise2(q * 2.3 - uTime * 0.28) - noise2(q * 2.3 + 5.0)) * 0.08;
    ripple += vec2(noise2(q * 6.0 - uTime * 0.6) - noise2(q * 6.0 + vec2(1.7, -uTime * 0.5)),
      noise2(q * 7.3 + uTime * 0.5) - noise2(q * 7.3 + 9.0)) * 0.03;
    // Ripples closer together than a pixel are a duller mirror, not sparks.
    ripple /= 1.0 + 9.0 * max(fwidth(q.x), fwidth(q.y));
    vec3 n = normalize(vec3(ripple.x, 1.0, ripple.y));
    float F = 0.02 + 0.98 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
    Surface w;
    w.normal = n;
    w.albedo = vec3(0.0);
    w.rough = 0.04;
    w.ao = 1.0;
    w.metal = 0.0;
    w.height = 0.0;
    vec3 reflection = lit(w, p, V, 1.0);
    // Indoors the lamps it mirrors are panels, not points.
    if (roomAt(p) == ANNEX)
      reflection = ceilingMirror(p, reflect(-V, n)) * lapGrade() * F;
    w.albedo = vec3(1.0);
    w.rough = 1.0;
    w.normal = vec3(0.0, 1.0, 0.0);
    vec3 body = lit(w, p, V, 1.0) * uTint * 0.4;
    float absorb = 0.3;
    alpha = F + (1.0 - F) * absorb;
    color = (reflection + body * (1.0 - F) * absorb) / alpha;
    if (V.y < 0.0) {
      // From under it: what is overhead, through Snell's window, and round
      // that the surface as a mirror of the dark water.
      float window = smoothstep(0.56, 0.74, -dot(n, V));
      color = DEEP * 2.4 * lapGrade();
      alpha = mix(0.9, 0.16, window);
    }
  }
  else {
    Surface s;
    vec3 glow = vec3(0.0);
    if (uKind == K_LIBRARY) {
      s = sampleMaterial(uLayer, uv, N, p, V, 0);
      s.albedo *= uTint;
      if (uRough > 0.0)
        s.rough = uRough;
      // Specular anti-aliasing: a normal map finer than the pixel is a rougher
      // surface, not a shimmer (Kaplanyan's geometric roughness).
      vec3 dn = fwidth(s.normal);
      s.rough = sqrt(min(s.rough * s.rough + dot(dn, dn) * 1.5, 1.0));
    }
    else {
      s.normal = N;
      s.ao = 1.0;
      s.metal = 0.0;
      s.height = 0.0;
      s.rough = uRough > 0.0 ? uRough : 0.8;
      s.albedo = uTint;
      float grain = noise2(uv * 40.0);
      if (uKind == K_CARPET)
        s = carpet(s, p, V);
      else if (uKind == K_CEILING)
        s = layInCeiling(s, p);
      else if (uKind == K_FABRIC)
        s = woven(s, p, uv);
      else if (uKind == K_GYPSUM)
        s = gypsum(s, p, uv);
      else if (uKind == K_MOSAIC) {
        // Square white mosaic, 0.2 m, in dark grout, fading to its mean with
        // range. Where the sea reaches it is wet, slimed green-black at the
        // swell line, and rust runs down from the joints above.
        vec2 cell = uv / 0.2;
        vec2 f = abs(fract(cell) - 0.5);
        float w = max(fwidth(cell.x), fwidth(cell.y));
        float keep = 1.0 - smoothstep(0.2, 0.6, w);
        float grout = smoothstep(0.462 - w, 0.462 + w, max(f.x, f.y));
        float tile = hash12(floor(cell) + 0.37);
        s.albedo *= mix(1.0, 0.9 + 0.1 * tile, keep);
        s.albedo *= 1.0 - mix(0.07, grout * 0.5, keep);
        s.rough = mix(0.65, mix(0.22, 0.9, grout), keep);
        float rise = p.y + (noise2(vec2(uv.x * 0.6, uTime * 0.2)) - 0.5) * 0.8;
        float wet = 1.0 - smoothstep(0.8, 4.0 + uLap * 1.5, rise);
        float slime = 1.0 - smoothstep(-0.2, 1.4 + uLap * 0.6, rise);
        float rust = smoothstep(0.6, 0.95, noise2(vec2(uv.x * 2.3, p.y * 0.05))) * smoothstep(0.3, 0.7, noise2(vec2(uv.x * 0.4, p.y * 0.3)));
        s.albedo *= mix(vec3(1.0), vec3(0.78, 0.66, 0.52), rust * 0.5);
        s.albedo *= mix(vec3(1.0), vec3(0.6, 0.68, 0.7), wet);
        s.albedo = mix(s.albedo, vec3(0.05, 0.08, 0.07), slime * 0.8);
        s.rough = mix(s.rough, 0.12, wet * 0.8);
      }
      else if (uKind == K_CLADDING) {
        s = cladding(s, p, uv);
        glow = rooflight(N, p) * lapGrade();
      }
      else if (uKind == K_PLATES)
        s = plates(s, p);
      else if (uKind == K_RUBBER) {
        s.albedo *= 0.8 + 0.3 * grain;
        s.rough = 0.75;
      }
      else
        s.albedo *= 0.9 + 0.1 * grain;
    }
    color = lit(s, p, V, 1.0) + glow;
  }
  color = fogged(color, p, vDist);
  // Held to a little over a lamp: the instant the eye crosses a sheet of water
  // it is edge on, and one pixel of it would light the whole lens.
  fragColor = vec4(sceneOut(min(color, vec3(6.0))), alpha);
}
`),
  ],
})

export const flumeVert = program({
  dialect:   '300',
  stage:     'vertex',
  precision: 'highp',
  chunks:    [
    chunk('stillwater/flumeVert:0', /* glsl */`layout(location = 0) in vec4 aSpine;
layout(location = 1) in vec4 aRight;
layout(location = 2) in vec4 aUp;
layout(location = 3) in vec4 aProfile;
out vec3 vWorld;
out vec3 vNormal;
out vec4 vRidge;
out float vDist;
`),
    WARP,
    chunk('stillwater/flumeVert:1', /* glsl */`
void main () {
  vec3 p = aSpine.xyz + aRight.xyz * aRight.w + aUp.xyz * aUp.w;
  vWorld = p;
  vNormal = aRight.xyz * aProfile.x + aUp.xyz * aProfile.y;
  vRidge = vec4(aSpine.w, aRight.w, aUp.w, aProfile.w);
  vDist = length(p - uEye);
  gl_Position = uViewProjection * vec4(warpWorld(p), 1.0);
}
`),
  ],
})

export const flumeFrag = program({
  dialect:   '300',
  stage:     'fragment',
  precision: 'highp',
  chunks:    [
    MATERIAL_GLSL,
    SAMPLE_MATERIAL,
    LIGHT,
    BELT,
    CEILING_MIRROR,
    chunk('stillwater/flumeFrag', /* glsl */`${sections}

const float S_FLANGE = 4.0;
const vec3 GELCOAT = vec3(0.4, 0.55, 0.55);
uniform int uPass;

/** The water film's height in (across, along), in millimetres, with the flow advanced to flow. */
float film (vec2 at, float flow) {
  float comb = noise2(vec2(at.x * 14.0, flow * 1.2)) * 2.0;
  float chop = noise2(vec2(at.x * 30.0, flow * 4.2) + 3.0) * 0.8;
  float past = fract(at.y / ${PITCH}) * ${PITCH} - 0.14 - abs(at.x) * 0.35;
  float stand = exp(-past * past / 0.004) * 1.6;
  return comb + chop + stand;
}
in vec3 vWorld;
in vec3 vNormal;
in vec4 vRidge;
in float vDist;
out vec4 fragColor;

void main () {
  vec3 p = vWorld;
  dissolve(p, vDist);
  float s = vRidge.x;
  float section = floor(vRidge.w + 0.5);
  vec2 rad = vec2(vRidge.y, vRidge.z - ${RADIUS});
  float angle = atan(rad.x, -rad.y);
  bool inner = length(rad) < ${INNER};
  bool acrylic = section == S_ACRYLIC;
  if (uPass < 2 && (uPass == 0) == acrylic)
    discard;

  vec3 N = normalize(vNormal);
  vec3 V = normalize(uEye - p);
  if (!gl_FrontFacing)
    N = -N;

  if (uPass == 2) {
    // The water: a film a few centimetres deep running down the trough. Its
    // surface is a height field in (across, along): combed into long ridges by
    // the flow, a finer chop over that, and a standing ripple kicked up in a V
    // behind every panel joint. It reflects whatever is over it through the
    // same light as everything else, lets the gelcoat show through a little
    // green, and breaks white where it runs against the walls.
    float flow = s - uTime * 4.1;
    vec2 at = vec2(rad.x, s);
    float e = 0.012;
    float h0 = film(at, flow);
    vec2 slope = vec2(film(at + vec2(e, 0.0), flow) - h0, film(at + vec2(0.0, e * 2.5), flow + e * 2.5) - h0) / vec2(e, e * 2.5);
    mat3 frame = cotangentFrame(N, p, at);
    vec3 n = normalize(frame * vec3(-slope * 0.012, 1.0));
    if (dot(n, V) < 0.0)
      n = reflect(n, N);
    float F = 0.02 + 0.98 * pow(1.0 - max(dot(n, V), 0.0), 5.0);

    Surface w;
    w.normal = n;
    w.albedo = vec3(0.0);
    w.rough = 0.05;
    w.ao = 1.0;
    w.metal = 0.0;
    w.height = 0.0;
    vec3 reflection = lit(w, p, V, 1.0);
    w.albedo = vec3(1.0);
    w.rough = 1.0;
    w.normal = N;
    vec3 light = lit(w, p, V, 1.0);
    // Under a roof the film mirrors the room: a glancing ray meets the
    // trough's own wall round the bend, a steep one the lit walls and roof.
    int room = roomAt(p);
    if (room >= 0) {
      vec3 R = reflect(-V, n);
      float walled = smoothstep(0.5, 0.1, dot(R, N));
      vec3 round = light * mix(vec3(0.4), GELCOAT * 0.8, walled);
      reflection += round * 0.75 * (1.0 - uRoomMin[room].w);
      if (room == ANNEX)
        reflection += ceilingMirror(p, R) * lapGrade() * F * (1.0 - walled);
    }

    // Air in it: a line of froth against each wall, and threads of bubbles
    // drawn out along the flow, thicker past each joint.
    float wall = smoothstep(${RADIUS} - 0.06, ${RADIUS} - 0.004, length(rad));
    float past = fract(s / ${PITCH}) * ${PITCH};
    float churn = exp(-past * 3.0);
    float threads = smoothstep(0.72 - churn * 0.15, 0.9, noise2(vec2(rad.x * 34.0, flow * 1.3)) * 0.7 + noise2(vec2(rad.x * 80.0, flow * 4.0)) * 0.3);
    float lace = smoothstep(0.35, 0.8, noise2(vec2(flow * 5.0, rad.x * 9.0)) * 0.7 + noise2(vec2(flow * 17.0, rad.x * 31.0)) * 0.3);
    float froth = clamp(wall * lace * 0.8 + threads * 0.5, 0.0, 1.0);

    float absorb = 0.16;
    vec3 body = light * vec3(0.1, 0.24, 0.22);
    float alpha = F + (1.0 - F) * absorb;
    vec3 c = (reflection + body * (1.0 - F) * absorb) / alpha;
    c = mix(c, light * 0.82, froth);
    alpha = mix(alpha, 0.95, froth * 0.85);
    fragColor = vec4(sceneOut(fogged(c, p, vDist)), clamp(alpha, 0.0, 0.97));
    return;
  }

  Surface m;
  m.normal = N;
  m.ao = 1.0;
  m.metal = 0.0;
  m.height = 0.0;
  float alpha = 1.0;
  if (section == S_TILED) {
    m = sampleMaterial(MAT_TILE, vec2(angle * ${RADIUS}, s), N, p, V, 0);
    m.albedo *= inner ? vec3(0.5, 0.66, 0.65) : vec3(0.8, 0.82, 0.78);
  }
  else if (section == S_FLANGE) {
    m.albedo = vec3(0.78, 0.8, 0.8);
    m.rough = 0.4;
    float bolt = smoothstep(0.08, 0.04, abs(fract(angle * 3.0) - 0.5));
    m.albedo *= 1.0 - bolt * 0.6;
  }
  else if (section == S_BELT && inner)
    m = belt(N, p, V, angle, s);
  else if (acrylic) {
    float fresnel = 0.05 + 0.95 * pow(1.0 - abs(dot(N, V)), 4.0);
    vec3 env = mix(skyAt(reflect(-V, N), 2.0) * 0.5, DEEP * 1.5, smoothstep(0.4, -0.4, p.y)) * lapGrade();
    float scratch = noise2(vec2(angle * 80.0, s * 0.8)) * noise2(vec2(angle * 6.0, s * 9.0));
    // The joint between two lengths of tube: a thin clear collar, seen mostly
    // where it catches the light edge-on.
    float aaRing = max(fwidth(s), 1e-4);
    float seamRing = (0.5 - abs(fract(s / ${PITCH}) - 0.5)) * ${PITCH};
    float ring = (1.0 - smoothstep(0.02, 0.02 + aaRing * 1.5, seamRing)) * min(1.0, 0.03 / aaRing);
    vec3 c = env * fresnel + vec3(0.6, 0.8, 0.85) * scratch * 0.08 + env * ring * 0.25;
    float near = smoothstep(0.7, 3.0, vDist);
    fragColor = vec4(sceneOut(fogged(c, p, vDist)), clamp(0.03 + (fresnel * 0.22 + scratch * 0.12) * near + ring * (0.08 + fresnel * 0.3), 0.0, 0.7));
    return;
  }
  else {
    // Gelcoat: hand-laid fibreglass, a sun-bleached aqua inside and a
    // yellowed white outside, glossy where the water keeps it wet. Its wear is
    // what years of water and riders leave: a chalky tide line where the
    // film's edge runs, fine scratches combed along the run, grime gathered at
    // the joints, and the outside chalked by the weather.
    m.albedo = inner ? GELCOAT : vec3(0.68, 0.68, 0.63);
    float lod = clamp(fwidth(s) * 6.0, 0.0, 1.0);
    // Hand-laid gelcoat is never flat: a faint orange peel breaks the highlight.
    vec2 peel = (vec2(noise2(vec2(angle * 60.0, s * 9.0)), noise2(vec2(angle * 60.0 + 7.0, s * 9.0))) - 0.5) * (1.0 - lod);
    m.normal = normalize(N + vec3(peel.x, 0.0, peel.y) * 0.03);
    // A panel joint is a sealant line a centimetre wide, thinning out with range.
    float aa = max(fwidth(s), 1e-4);
    float seam = (0.5 - abs(fract(s / ${PITCH}) - 0.5)) * ${PITCH};
    float joint = (1.0 - smoothstep(0.005, 0.005 + aa * 1.5, seam)) * min(1.0, 0.012 / aa);
    float gunk = (1.0 - smoothstep(0.01, 0.05, seam)) * (1.0 - lod) * noise2(vec2(angle * 20.0, s * 3.0));
    float tide = inner ? smoothstep(0.08, 0.0, abs(abs(angle) - 0.62 - 0.05 * noise2(vec2(s * 0.8, angle)))) : 0.0;
    float wet = inner ? smoothstep(0.7, 0.45, abs(angle)) : 0.0;
    float scratch = smoothstep(0.55, 0.95, noise2(vec2(angle * 160.0, s * 0.35))) * (1.0 - lod);
    float weather = inner ? 0.0 : noise2(vec2(angle * 3.0, s * 0.3));
    m.albedo *= (1.0 - joint * 0.55) * (1.0 - gunk * 0.25);
    m.albedo = mix(m.albedo, vec3(0.72, 0.72, 0.66), tide * 0.55);
    m.albedo = mix(m.albedo, m.albedo * vec3(0.86, 0.88, 0.86), wet * 0.4);
    m.albedo = mix(m.albedo, vec3(0.74, 0.73, 0.68), weather * 0.35);
    m.rough = inner ? mix(0.2, 0.07, wet) : 0.42 + weather * 0.2;
    m.rough = clamp(m.rough + scratch * 0.12 + tide * 0.3 + gunk * 0.3, 0.05, 1.0);
    if (section == S_BELT)
      m.albedo = mix(vec3(0.55, 0.56, 0.55), m.albedo, 0.3);
  }
  vec3 c = lit(m, p, V, inner ? 0.75 : 1.0);
  fragColor = vec4(sceneOut(fogged(c, p, vDist)), alpha);
}
`),
  ],
})

export const skyFrag = program({
  dialect:   '300',
  stage:     'fragment',
  precision: 'highp',
  chunks:    [
    MATERIAL_GLSL,
    SAMPLE_MATERIAL,
    LIGHT,
    chunk('stillwater/skyFrag', /* glsl */`uniform mat4 uInverse;
uniform vec2 uResolution;
out vec4 fragColor;

void main () {
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec4 far = uInverse * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
  vec3 ray = normalize(far.xyz / far.w - uEye);
  vec3 color = skyTexel(uSky, ray, uSkyYaw);
  color = pall(skyRadiance(color, uSkyExposure)) * lapGrade();
  color = mix(hazeAt(ray), color, smoothstep(-0.02, 0.22, ray.y));
  // Under the surface only the gap at the horizon reaches the sky pass; it is
  // water all the way out there.
  color = mix(color, DEEP * 0.7 * lapGrade(), smoothstep(0.0, -0.6, uEye.y));
  fragColor = vec4(sceneOut(color), 1.0);
}
`),
  ],
})
