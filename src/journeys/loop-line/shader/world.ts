// THE LOOP LINE — shaders.
//
// Two versions of GLSL live here on purpose:
//
//   * everything prefixed `loopLine…` and the post chain is **GLSL ES 3.00**,
//     for the WebGL2 context its renderer asks for;
//   * `loopLinePreviewFrag` is **GLSL ES 1.00**, because the index's CRT draws
//     every card's preview through one shared WebGL 1.0 context and has no
//     simulation to feed it — it fakes the shot from iTime alone.
//
// ---------------------------------------------------------------------------
// What a fragment knows
// ---------------------------------------------------------------------------
//
// Every surface is shaded from the Δ material library — colour, normal,
// roughness, displacement, AO and metalness, all six maps of an ambientCG set —
// with parallax occlusion close up, under:
//
//   * the bay's ambient, *blended along the track* (see below), plus sky-map
//     irradiance and a sun where the bay is open;
//   * the 24 lamps of its own bay nearest the camera, GGX against each;
//   * the train's headlight;
//   * the occlusion baked into the shell's sections (the vertex normal's length).
//
// ---------------------------------------------------------------------------
// The medium is a function of arc length, and so the seams vanish
// ---------------------------------------------------------------------------
//
// The old renderer gave every draw its own bay's fog and the clear colour the
// camera's bay's, so looking down a tunnel into the next room showed a hard
// line where one fog met the other, and crossing a boundary changed the colour
// of everything at once. Now each vertex computes its medium — fog colour,
// density, ambient, openness — from its *arc length*, smoothly blended across
// fifteen metres either side of every boundary, and the camera's medium comes
// from the CPU by the same function. The fog is then integrated as two
// half-segments, the camera's medium near and the surface's far:
//
//   C = C0·Tc·Ts + fogS·(1 − Ts)·Tc + fogC·(1 − Tc)
//
// which is continuous everywhere and correct at both ends.
//
// ---------------------------------------------------------------------------
// Light in the air
// ---------------------------------------------------------------------------
//
// The eight lamps nearest the camera also scatter into the view ray, using
// Miles Macklin's closed form for single scattering from a point light along a
// segment ("Faster Fog", 2010): with b = rd·(ro − p), h the ray's closest
// approach, the integral of 1/r² is (atan((d + b)/h) − atan(b/h))/h. It costs
// two atans per lamp and gives every lamp its halo without a single texture.

import { EQUIRECT_UV, MATERIAL_GLSL, SAMPLE_MATERIAL, SHADE_AMBIENT, SHADE_BRDF, SKY_IRRADIANCE, SKY_RADIANCE, SKY_TEXEL } from '𐕣/delta/glsl'
import { chunk } from '𐕣/glsl/chunk'
import { HASH11, HASH12 } from '𐕣/glsl/hash'
import { valueNoise2 } from '𐕣/glsl/noise'
import { POST_ENCODE, POST_LUMA } from '𐕣/glsl/post'
import { program } from '𐕣/glsl/program'
import { CARRIAGE_GLSL } from './carriage'
import { FACADE_GLSL } from './facade'
import { MAX_HOLE, MAX_LAMPS, MAX_SCATTER } from './header'

// --- vertex ---------------------------------------------------------------------

export const loopLineVert = program({
  dialect:   '300',
  stage:     'vertex',
  precision: 'highp',
  chunks:    [ chunk('loopLine/surface.vert', /* glsl */`
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aShard;   // shard pivot (local), seed
layout(location = 4) in vec4 iA;       // position, scale x
layout(location = 5) in vec4 iB;       // forward, scale y
layout(location = 6) in vec4 iC;       // up, scale z
layout(location = 7) in vec4 iD;       // s, bay, seed, tint

uniform mat4 uViewProj;
uniform vec4 uDecay;      // fracture, lightFail, rot, wear
uniform vec4 uRupture;    // shard weight, special amount, mode, unused
uniform vec4 uBay;        // s0, s1, blend, isShell
uniform vec4 uFogA;       // previous bay: fog rgb, density
uniform vec4 uFogB;       // this bay
uniform vec4 uFogC;       // next bay
uniform vec4 uAmbA;       // previous bay: ambient rgb, open
uniform vec4 uAmbB;
uniform vec4 uAmbC;
uniform float uLift;      // world-y offset for the whole draw (the flood)
uniform vec3 uCamPos;

out vec3 vWorld;
out vec3 vNormal;
out vec2 vUv;
out vec3 vLocal;
out vec3 vLocalN;
out vec4 vFog;
out vec4 vAmb;
out vec3 vCamL;           // the camera in the prop's own frame, unscaled
out vec3 vSize;           // the instance's scale: a building's width, height and depth
out vec4 vInst;           // seed, tint, broken, s

mat3 axisAngle (vec3 axis, float angle) {
  float c = cos(angle), s = sin(angle), t = 1.0 - c;
  vec3 a = normalize(axis);
  return mat3(
    t * a.x * a.x + c,       t * a.x * a.y + s * a.z, t * a.x * a.z - s * a.y,
    t * a.x * a.y - s * a.z, t * a.y * a.y + c,       t * a.y * a.z + s * a.x,
    t * a.x * a.z + s * a.y, t * a.y * a.z - s * a.x, t * a.z * a.z + c
  );
}

void main () {
  vec3 F = iB.xyz;
  vec3 U = iC.xyz;
  vec3 Lf = cross(U, F);
  vec3 sc = vec3(iA.w, iB.w, iC.w);
  float isShell = uBay.w;

  vec3 lp = aPos * sc;

  // ADVANCE: the racks walk in toward the aisle, a fraction of a metre a lap,
  // and stop a hand's width off the car. Only what is tinted 1 walks: the
  // rails, the battens and the beams of the same bay stay where they are.
  if (uRupture.z > 5.5 && uRupture.z < 6.5)
    lp.x += min(uRupture.y * (0.6 + fract(iD.z * 13.7) * 0.8), 3.0) * iD.w;

  vec3 world = iA.xyz + Lf * lp.x + U * lp.y + F * lp.z;
  vec3 ln = aNormal / sc;
  vec3 n = Lf * ln.x + U * ln.y + F * ln.z;
  // A shell's normal carries its baked occlusion in its length; a prop's is
  // unit, and is re-normalised here because a non-uniform scale stretched it.
  if (isShell < 0.5)
    n = normalize(n);

  vec3 pivotL = aShard.xyz * sc;
  vec3 pivot = iA.xyz + Lf * pivotL.x + U * pivotL.y + F * pivotL.z;
  float seed = fract(aShard.w + iD.z * 7.31);
  float amount = uDecay.x * uRupture.x;

  if (amount > 0.001 && aShard.w > 0.0) {
    vec3 axis = vec3(sin(seed * 91.7), cos(seed * 47.3) + 0.35, sin(seed * 13.1 + 2.0));
    // Small. A slab that has turned five degrees and dropped thirty
    // centimetres reads as a wall that is failing; one that has turned thirty
    // reads as confetti, and there is nowhere left for the next lap to go.
    float spin = amount * (0.2 + seed * 0.8) * 0.4;
    mat3 R = axisAngle(axis, spin);
    world = pivot + R * (world - pivot);
    n = R * n;
    float throwDist = amount * amount * (0.25 + seed * 1.1);
    world += normalize(axis) * throwDist;
    world.y -= throwDist * (0.7 + seed * 1.1);
  }

  // VANISH: a member that has left is collapsed to its pivot, not drawn.
  float gone = 0.0;
  if (uRupture.z > 7.5 && aShard.w > 0.0 && seed < uRupture.y)
    gone = 1.0;
  if (gone > 0.5)
    world = pivot;

  world.y += uLift;

  // The medium at this arc length: previous, own, next bay, blended across
  // each boundary so a surface's fog and light do not step at the seam.
  float s = isShell > 0.5 ? aUv.x : iD.x;
  float t0 = smoothstep(uBay.x - uBay.z, uBay.x + uBay.z, s);
  float t1 = smoothstep(uBay.y - uBay.z, uBay.y + uBay.z, s);
  vFog = mix(mix(uFogA, uFogB, t0), uFogC, t1);
  vAmb = mix(mix(uAmbA, uAmbB, t0), uAmbC, t1);

  vWorld  = world;
  vNormal = n;
  vUv     = aUv;
  vLocal  = lp;
  vLocalN = aNormal;
  vec3 dc = uCamPos - iA.xyz;
  vCamL   = vec3(dot(dc, Lf), dot(dc, U), dot(dc, F));
  vSize   = sc;
  vInst   = vec4(iD.z, iD.w, amount, s);
  gl_Position = uViewProj * vec4(world, 1.0);
}
`) ],
})

// --- shared fragment code ----------------------------------------------------------

/** The Δ code every fragment program of the bay shades with. */
const DELTA = [
  MATERIAL_GLSL, SAMPLE_MATERIAL, SHADE_BRDF, SHADE_AMBIENT, EQUIRECT_UV, SKY_TEXEL, SKY_RADIANCE, SKY_IRRADIANCE,
]

/** What the vertex stage hands a surface fragment. */
const SURFACE_IN = chunk('loopLine/surface.in', /* glsl */`
in vec3 vWorld;
in vec3 vNormal;
in vec2 vUv;
in vec3 vLocal;
in vec3 vLocalN;
in vec4 vFog;
in vec4 vAmb;
in vec3 vCamL;
in vec3 vSize;
in vec4 vInst;
`)

/** What it hands the sky. */
const SKY_IN = chunk('loopLine/sky.in', 'in vec3 vDir;\n')

const FRAG_COMMON = chunk('loopLine/common', /* glsl */`
uniform vec3  uCamPos;
uniform vec4  uCamFog;     // the camera's medium: rgb, density
uniform vec4  uDecay;
uniform vec4  uRide;       // speed, lapF, shake, onAlt
uniform float uTime;
uniform float uHeavy;

uniform vec4 uLampPos[${MAX_LAMPS}];   // xyz, range
uniform vec4 uLampCol[${MAX_LAMPS}];   // rgb intensity, alive
uniform int  uLampCount;

uniform vec4 uScatPos[${MAX_SCATTER}];
uniform vec4 uScatCol[${MAX_SCATTER}];
uniform int  uScatCount;
uniform float uScatter;    // single-scattering coefficient of the camera's air

uniform vec3 uHeadPos;
uniform vec3 uHeadDir;
uniform float uHeadOn;

// Without float render targets the scene is stored Reinhard-encoded in RGBA8
// and decoded by the post chain; 1 here selects that path.
uniform float uEncode;

uniform sampler2D uSkyA;
uniform sampler2D uSkyB;
uniform vec4 uSky;         // mix B over A, exposure A, exposure B, yaw
uniform vec4 uSun;         // direction, intensity

out vec4 fragColor;

${HASH12}

${HASH11}

vec3 skyColour (vec3 d) {
  vec3 a = skyRadiance(skyTexel(uSkyA, d, uSky.w), uSky.y);
  if (uSky.x <= 0.001)
    return a;
  vec3 b = skyRadiance(skyTexel(uSkyB, d, uSky.w), uSky.z);
  return mix(a, b, uSky.x);
}

// Reflections sample by LOD, not by derivative: they are taken inside a
// branch on the interpolated openness, where implicit derivatives are undefined.
vec3 skyColourLod (vec3 d, float lod) {
  vec3 a = skyRadiance(textureLod(uSkyA, equirectUv(d, uSky.w), lod).rgb, uSky.y);
  if (uSky.x <= 0.001)
    return a;
  return mix(a, skyRadiance(textureLod(uSkyB, equirectUv(d, uSky.w), lod).rgb, uSky.z), uSky.x);
}

vec3 skyLight (vec3 n) {
  vec3 a = skyIrradiance(uSkyA, n, uSky.w, uSky.y);
  if (uSky.x <= 0.001)
    return a;
  return mix(a, skyIrradiance(uSkyB, n, uSky.w, uSky.z), uSky.x);
}

// Single scattering from the nearest lamps along the view ray (Macklin).
vec3 inscatter (vec3 ro, vec3 rd, float d) {
  vec3 acc = vec3(0.0);
  for (int i = 0; i < ${MAX_SCATTER}; i++) {
    if (i >= uScatCount) break;
    vec3 q = ro - uScatPos[i].xyz;
    float b = dot(rd, q);
    float c = dot(q, q);
    float h = sqrt(max(c - b * b, 0.02));
    float l = (atan((d + b) / h) - atan(b / h)) / h;
    acc += uScatCol[i].rgb * uScatCol[i].a * l;
  }
  return acc * uScatter;
}

// Fog in two half-segments: the camera's air near, the surface's far.
vec3 applyMedium (vec3 col, float dist, vec4 far) {
  float h = dist * 0.5;
  float tc = exp(-uCamFog.w * h);
  float tf = exp(-far.w * h);
  return col * tc * tf + far.rgb * (1.0 - tf) * tc + uCamFog.rgb * (1.0 - tc);
}

// Point-light falloff: inverse square, softened at the source and windowed to
// zero at the range so a lamp cannot reach past its own room.
float lampFalloff (float d, float range) {
  float w = clamp(1.0 - pow(d / range, 4.0), 0.0, 1.0);
  return w * w / (d * d + 1.0);
}
`)

// --- sky ---------------------------------------------------------------------------

export const skyVert = program({
  dialect:   '300',
  stage:     'vertex',
  precision: 'highp',
  chunks:    [ chunk('loopLine/sky.vert', /* glsl */`
layout(location = 0) in vec2 aPos;
uniform mat4 uInvViewProj;
uniform vec3 uCamPos;
out vec3 vDir;
void main () {
  vec4 far = uInvViewProj * vec4(aPos, 1.0, 1.0);
  vDir = far.xyz / far.w - uCamPos;
  // At the far plane, exactly: the sky is drawn after the geometry and passes
  // the LEQUAL test only where nothing was drawn (the depth is cleared to 1).
  gl_Position = vec4(aPos, 1.0, 1.0);
}
`) ],
})

export const skyFrag = program({
  dialect:   '300',
  stage:     'fragment',
  precision: 'highp',
  chunks:    [ ...DELTA, POST_ENCODE, SKY_IN, FRAG_COMMON, chunk('loopLine/sky.frag', /* glsl */`
uniform float uSkyFog;      // effective distance the sky sits behind the air

void main () {
  vec3 rd = normalize(vDir);
  vec3 col = skyColour(rd);
  col = applyMedium(col, uSkyFog, uCamFog);
  col += inscatter(uCamPos, rd, 400.0);
  col += (hash12(gl_FragCoord.xy) - 0.5) * 0.002;
  if (uEncode > 0.5)
    col = postEncode(col);
  fragColor = vec4(col, 1.0);
}
`) ],
})

const VARIANT_DEFINES = {
  surface:  [],
  headwall: [[ 'HEADWALL' ]],
  water:    [[ 'WATER' ]],
} as const

export const loopLineFrag = (variant: 'surface' | 'headwall' | 'water'): string => program({
  dialect:   '300',
  stage:     'fragment',
  defines:   VARIANT_DEFINES[variant],
  precision: 'highp',
  chunks:    [ ...DELTA, POST_LUMA, POST_ENCODE, SURFACE_IN, FRAG_COMMON, chunk('loopLine/surface.frag', /* glsl */`

uniform vec4 uSurf;        // layer, mode, roughness, metalness
uniform vec3 uTint;
uniform vec3 uGlow;
uniform float uPom;
uniform float uMapping;    // 0 = shell uv, 1 = box-mapped from local position
uniform vec4 uRupture;

#ifdef HEADWALL
uniform vec2 uHoleA[${MAX_HOLE}];
uniform vec2 uHoleB[${MAX_HOLE}];
uniform ivec2 uHoleN;

// Signed distance to a polygon (iq's even-odd winding test): negative inside.
float sdPolygon (vec2 p, int which) {
  int n = which == 0 ? uHoleN.x : uHoleN.y;
  if (n < 3) return 1e5;
  vec2 v0 = which == 0 ? uHoleA[0] : uHoleB[0];
  float d = dot(p - v0, p - v0);
  float s = 1.0;
  for (int i = 0; i < ${MAX_HOLE}; i++) {
    if (i >= n) break;
    int j = i == 0 ? n - 1 : i - 1;
    vec2 vi = which == 0 ? uHoleA[i] : uHoleB[i];
    vec2 vj = which == 0 ? uHoleA[j] : uHoleB[j];
    vec2 e = vj - vi;
    vec2 w = p - vi;
    vec2 b = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
    d = min(d, dot(b, b));
    bvec3 c = bvec3(p.y >= vi.y, p.y < vj.y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s *= -1.0;
  }
  return s * sqrt(d);
}
#endif

#ifdef WATER
uniform vec4 uWater;       // murk, ripple speed, unused, unused
uniform vec4 uRefl;        // off 0, linear 1, encoded 2; uv scale x, y (the corner drawn); ripple displacement
uniform mat4 uReflViewProj;
uniform sampler2D uReflTex;
#endif

vec3 paletteColour (float k) {
  k = mod(floor(k), 8.0);
  if (k < 0.5) return vec3(0.75, 0.10, 0.08);
  if (k < 1.5) return vec3(0.05, 0.25, 0.60);
  if (k < 2.5) return vec3(0.85, 0.62, 0.10);
  if (k < 3.5) return vec3(0.08, 0.45, 0.30);
  if (k < 4.5) return vec3(0.82, 0.80, 0.74);
  if (k < 5.5) return vec3(0.45, 0.10, 0.45);
  if (k < 6.5) return vec3(0.95, 0.35, 0.12);
  return vec3(0.10, 0.10, 0.12);
}

// Smooth value noise, for the weather on a wall.
${valueNoise2('hash12')}
${CARRIAGE_GLSL}

${FACADE_GLSL}

void main () {
  float bakedAo = clamp(length(vNormal), 0.05, 1.0);
  vec3 Ng = normalize(vNormal);
  vec3 toCam = uCamPos - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / max(dist, 1e-4);
  vec3 rd = -V;

#ifdef HEADWALL
  // The opening is cut per fragment and antialiased through alpha-to-coverage:
  // the edge's alpha ramps over one pixel of the polygon's distance field.
  float hole = min(sdPolygon(vUv, 0), sdPolygon(vUv, 1));
  float px = fwidth(hole);
  float cover = clamp(hole / max(px, 1e-4) + 0.5, 0.0, 1.0);
  if (cover <= 0.0) discard;
#endif

  // Metric uv: the shell's own, or box-mapped from the prop's local position.
  vec2 uvm = vUv;
  if (uMapping > 0.5) {
    vec3 an = abs(vLocalN);
    uvm = an.x > an.y && an.x > an.z ? vLocal.zy
        : an.y > an.z ? vLocal.xz : vLocal.xy;
  }

  float mode = uSurf.y;
  Surface s;
  if (uSurf.x >= 0.0) {
    int steps = (uPom > 0.5 && dist < 16.0) ? int(mix(14.0, 5.0, dist / 16.0) * (0.5 + 0.5 * uHeavy)) : 0;
    s = sampleMaterial(uSurf.x, uvm, Ng, vWorld, V, steps);
    s.albedo *= uTint;
    s.rough = clamp(s.rough * uSurf.z, 0.04, 1.0);
    s.metal = max(s.metal, uSurf.w);
  }
  else {
    s.albedo = uTint;
    s.normal = Ng;
    s.rough = uSurf.z;
    s.ao = 1.0;
    s.metal = uSurf.w;
    s.height = 0.5;
  }

  vec3 emissive = vec3(0.0);
  float seed = vInst.x;
  float tint = vInst.y;

  // Lamp fittings share their lamp's roll, so the glass dies with the light.
  // A lamp near its turn flickers for a while first.
  float margin = seed - uDecay.y;
  float alive = step(0.0, margin);
  if (margin > 0.0 && margin < 0.05)
    alive *= step(0.25, fract(sin(floor(uTime * 14.0) * 12.9898 + seed * 78.233) * 43758.5453));

  if (mode > 1.5 && mode < 2.5) {
    // EMISSIVE fitting.
    emissive = uGlow * alive;
    s.albedo = mix(s.albedo, vec3(0.04), 1.0 - alive);
  }
  else if (mode > 2.5 && mode < 3.5) {
    // WINDOWS: a city block, its facade drawn from its size and seed
    // (facade.ts); tint 1 is brick. The city goes dark one window at a time,
    // and never comes back.
    float litFrac = 0.46 * (1.0 - uRupture.y * 0.9);
    emissive += facade(s, vLocal, vLocalN, vSize, seed, step(0.5, tint), litFrac);
  }
  else if (mode > 3.5 && mode < 4.5) {
    // RACK: a cabinet. Its face is a door over 45 U of equipment in 4 U
    // blocks, each block one of blanking plate, four servers, two drive
    // shelves or a switch, picked by the instance seed. A cabinet shares the
    // lamps' failure roll: when its turn comes it goes dark and its beacon
    // turns red.
    s.rough = clamp(s.rough * 0.7, 0.2, 1.0);
    s.metal = 0.75;
    if (vLocalN.x > 0.5) {
      float w = vLocal.z / 0.6 + 0.5;
      float u = (vLocal.y - 0.14) / 0.0445;
      // A pixel's footprint on the face, metres.
      float px = max(fwidth(vLocal.z), fwidth(vLocal.y));
      float far = smoothstep(0.012, 0.04, px);
      float bay = step(0.08, w) * step(w, 0.86) * step(0.0, u) * step(u, 45.0);

      float blk = floor(u * 0.25);
      float hb = hash12(vec2(blk, 7.0) + seed * 311.0);
      float blank = step(hb, 0.2);
      float server = step(0.2, hb) * step(hb, 0.6);
      float shelf = step(0.6, hb) * step(hb, 0.86);
      float nx = hb < 0.6 ? 20.0 : hb < 0.86 ? 12.0 : 24.0;
      float density = blank > 0.5 ? 0.0 : server > 0.5 ? 0.025 : shelf > 0.5 ? 0.3 : 0.2;

      vec2 g = vec2((w - 0.08) / 0.78 * nx, u);
      vec2 id = floor(g);
      vec2 q = fract(g);
      float h = hash12(id + seed * 113.0);
      float h2 = hash11(h * 57.0);
      float h3 = hash11(h * 91.0);
      // A server keeps its status lights at the left end of its bezel.
      float lit = step(h2, density + server * step(id.x, 1.5) * 0.6);

      // A lamp is 4 mm of light. Further off than that resolves, it is drawn
      // at the pixel's size and proportionally dimmer; further still, as the
      // block's mean. Either way it does not shimmer.
      vec2 cell = vec2(0.468 / nx, 0.0445);
      float r = length((q - 0.5) * cell);
      float rad = clamp(px * 0.8, 0.004, 0.011);
      float led = smoothstep(rad, rad * 0.35, r) * (0.004 * 0.004) / (rad * rad);
      float on = h3 < 0.55 ? 1.0 : step(0.4, fract(uTime * (0.5 + h * 6.0) + h2 * 9.0));
      vec3 lc = h < 0.7 ? vec3(0.12, 1.0, 0.3) : h < 0.88 ? vec3(1.0, 0.5, 0.05) : vec3(0.2, 0.45, 1.0);
      vec3 mean = vec3(0.4, 0.8, 0.42) * (density + server * 0.06) * 0.006;
      emissive += mix(lc * led * on * lit, mean, far) * 12.0 * bay * alive;

      // Bezels: a seam under every unit a block is made of, drive carriers
      // across a shelf, a paler plate where nothing is fitted.
      float uh = blank > 0.5 ? 4.0 : shelf > 0.5 ? 2.0 : 1.0;
      float fu = fract(u / uh);
      float seam = 1.0 - smoothstep(0.02, 0.05 + fwidth(u), min(fu, 1.0 - fu) * uh);
      float carrier = shelf * (1.0 - smoothstep(0.04, 0.1 + fwidth(g.x), min(q.x, 1.0 - q.x)));
      float shade = 0.55 + hash11(hb * 41.0 + floor(u / uh)) * 0.9 + blank * 0.7;
      vec3 face = s.albedo * shade * (1.0 - max(seam, carrier * 0.7) * 0.75 * (1.0 - far));
      // The frame round the bay, the plinth, the header, and a pull handle.
      vec3 frame = s.albedo * 1.7;
      float handle = step(0.885, w) * step(w, 0.915) * step(1.0, vLocal.y) * step(vLocal.y, 1.22);
      s.albedo = mix(frame, face, bay);
      s.albedo = mix(s.albedo, vec3(0.42), handle);
      s.rough = mix(s.rough, 0.22, handle);

      // The beacon in the header: blue while the cabinet runs, red once it
      // has stopped, and slow about it.
      vec2 bq = abs(vec2(w - 0.5, (vLocal.y - 2.17) / 0.6)) - vec2(0.09, 0.012);
      float beacon = 1.0 - smoothstep(0.0, 0.004 + px, max(bq.x, bq.y) * 0.6);
      float pulse = 0.35 + 0.65 * step(0.5, fract(uTime * 0.7 + seed * 5.0));
      emissive += mix(vec3(1.0, 0.04, 0.02) * pulse, vec3(0.16, 0.42, 1.0), alive) * beacon * 5.0;
    }
  }
  else if (mode > 4.5 && mode < 5.5) {
    // CARRIAGE: a parked car. Its sides carry the glazing, the door pairs,
    // a dark window surround and a red stripe, grimed from the bogies up;
    // the roof is weathered grey. A lit car shows its saloon through the
    // glass, interior-mapped; a dark one is black glass with the yard in it.
    vec3 an = abs(vLocalN);
    float px = max(fwidth(vLocal.z), fwidth(vLocal.y));
    float aa = max(px, 1e-3);
    float lit = step(0.35, tint) * (1.0 - step(tint, uRupture.y));
    float grime = vnoise(vec2(vLocal.z * 1.7, vLocal.y * 0.35) + seed * 40.0);
    if (an.x > 0.55) {
      float side = sign(vLocal.x);
      vec2 p = vec2(vLocal.z, vLocal.y);
      vec3 f = carSide(p);
      float glass = 1.0 - smoothstep(-aa, aa, f.x);
      float door = 1.0 - smoothstep(-aa, aa, f.y);
      // The door's outline and the meeting line of its two leaves.
      float meet = door > 0.5 ? abs(abs(vLocal.z) - 4.6) : 1.0;
      float seam = 1.0 - smoothstep(0.5 * aa, 0.01 + 1.5 * aa, min(abs(f.y), abs(meet)));
      float surround = step(1.62, p.y) * step(p.y, 2.76) * (1.0 - door);
      vec3 body = s.albedo;
      body = mix(body, vec3(0.03, 0.032, 0.035), surround);
      body = mix(body, vec3(0.46, 0.05, 0.04), step(1.34, p.y) * step(p.y, 1.47) * (1.0 - door));
      body = mix(body, vec3(0.5, 0.06, 0.04), door);
      body *= mix(0.45 + 0.25 * grime, 1.0, smoothstep(1.05, 2.0, p.y));
      body *= 1.0 - seam * 0.8 * (1.0 - smoothstep(0.02, 0.06, px));
      s.albedo = mix(body, vec3(0.012), glass);
      s.rough = mix(mix(s.rough, 0.22, surround), 0.05, glass);
      s.metal = mix(s.metal, 0.0, max(glass, surround));
      s.normal = mix(s.normal, Ng, glass);
      if (glass > 0.0 && lit > 0.5) {
        vec3 dir = normalize(vLocal - vCamL);
        vec3 room = carInterior(vLocal, dir, side);
        float fres = 0.04 + 0.96 * pow(1.0 - clamp(abs(dot(Ng, V)), 0.0, 1.0), 5.0);
        // A pane under a few centimetres a pixel is shown as its mean.
        room = mix(room, vec3(0.42, 0.4, 0.36), smoothstep(0.03, 0.09, px));
        emissive += room * 0.22 * glass * (1.0 - fres);
      }
    }
    else if (vLocalN.y > 0.4) {
      // The roof: grey, darker along the gutters, a rib every 0.6 m.
      float rib = 1.0 - smoothstep(0.0, 0.03 + px, abs(fract(vLocal.z / 0.6) - 0.5) - 0.46);
      s.albedo = vec3(0.17, 0.165, 0.155) * (0.7 + 0.5 * grime) * (1.0 - rib * 0.3);
      s.rough = 0.75;
      s.metal = 0.1;
    }
    else
      s.albedo *= 0.55 + 0.25 * grime;
  }
  else if (mode > 5.5 && mode < 6.5) {
    // SIGNAL lens: red, green or yellow by tint, dead once the lap kills it.
    vec3 c = tint < 0.5 ? vec3(8.0, 0.5, 0.3) : tint < 1.5 ? vec3(0.4, 6.0, 1.8) : vec3(6.0, 3.6, 0.3);
    emissive = c * alive * (uGlow.r > 1.5 ? uGlow / max(uGlow.r, 1e-3) : vec3(1.0));
    s.albedo = vec3(0.05);
  }
  else if (mode > 6.5 && mode < 7.5) {
    // POSTER / SIGN: a printed sheet — two blocks of colour and a band of text.
    vec2 p = vec2(vLocal.z, vLocal.y);
    vec3 a = paletteColour(tint);
    vec3 b = paletteColour(tint + 3.0);
    float split = step(0.15 + hash11(tint * 7.1 + seed) * 0.5, fract(p.y * 0.6 + 0.5));
    vec3 c = mix(a, b, split * 0.8);
    float text = step(0.5, hash12(floor(p * vec2(9.0, 14.0)) + tint)) *
      step(abs(p.y + 0.35), 0.12);
    c = mix(c, vec3(0.92), text * 0.7);
    s.albedo = c * 0.85;
    s.rough = 0.35;
    // Shop signs are lit from inside.
    emissive += c * uGlow * alive * 0.8;
  }
  else if (mode > 10.5) {
    // CLAD: the machine hall's gable in profiled sheet (facade.ts).
    emissive += cladding(s, uvm, alive);
  }
  else if (mode > 9.5) {
    // SHED GLASS: works glazing in steel bars, 0.52 by 0.4 m panes, each lit
    // a little differently, a few dark or gone; the bay goes out with the
    // yard's lamps. Past a few centimetres a pixel, the panes' mean.
    vec2 g = vec2(vLocal.z / 0.52, vLocal.y / 0.4);
    vec2 id = floor(g);
    vec2 q = abs(fract(g) - 0.5);
    float px = max(fwidth(g.x), fwidth(g.y));
    float bar = smoothstep(0.43 - px, 0.43, max(q.x, q.y));
    float h = hash12(id + seed * 97.0);
    float pane = step(0.12, h) * (0.55 + 0.6 * hash11(h * 41.0));
    float glowAmt = mix(pane * (1.0 - bar), 0.62 * 0.8, smoothstep(0.2, 0.6, px));
    emissive = uGlow * glowAmt * alive;
    s.albedo = mix(vec3(0.03), vec3(0.05, 0.05, 0.055), bar);
    s.rough = mix(0.15, 0.6, bar);
  }
  else if (mode > 8.5) {
    // STAINED: a retaining wall twenty years out in the weather. uvm is
    // (along, up) in metres on a shell, a headwall and a counterfort alike.
    // Run-off from the coping leaves dark streaks of differing length down
    // the face; every weep hole (2.2 m up, halfway along the 6.5 m grid) bleeds
    // a green-black fan below it; lime leaches out in pale patches, and the
    // foot is green and damp where the drain splashes it. Past a few
    // centimetres a pixel the streak field is replaced by its mean.
    float px = max(fwidth(uvm.x), fwidth(uvm.y));
    float far = smoothstep(0.08, 0.5, px);
    float y = uvm.y;
    float runLen = 2.5 + 6.5 * vnoise(vec2(uvm.x * 0.6, 7.3));
    float streak = smoothstep(0.42, 0.78, vnoise(vec2(uvm.x * 2.6, y * 0.12)));
    streak = mix(streak, 0.3, far) * smoothstep(10.1 - runLen, 10.0, y);
    float d = mod(uvm.x, 6.5) - 3.25;
    float fan = 0.06 + (2.2 - y) * 0.11;
    float weep = (1.0 - smoothstep(fan * 0.5, fan, abs(d))) * step(y, 2.17) *
      smoothstep(0.3, 1.2, y) * (0.55 + 0.45 * vnoise(vec2(uvm.x * 9.0, y * 3.0)));
    float foot = 1.0 - smoothstep(0.2, 1.1 + 0.9 * vnoise(vec2(uvm.x * 0.8, 2.0)), y);
    float lime = smoothstep(0.7, 0.88, vnoise(vec2(uvm.x * 0.9, y * 0.7) + 11.0)) *
      smoothstep(1.5, 3.0, y) * (1.0 - streak);
    s.albedo *= mix(vec3(1.0), vec3(0.42, 0.42, 0.4), streak * 0.75);
    s.albedo = mix(s.albedo, vec3(0.32, 0.31, 0.27), lime * 0.3);
    s.albedo = mix(s.albedo, vec3(0.05, 0.07, 0.035), weep * 0.85);
    s.albedo = mix(s.albedo, s.albedo * vec3(0.5, 0.62, 0.38), foot * 0.8);
    s.rough = mix(s.rough, 0.45, max(weep, foot) * 0.6);
  }
  else if (mode > 7.5) {
    // RAIL: the running surface is polished by the wheels; the rest is rust.
    if (vLocalN.y > 0.5 && vLocal.y > 0.12) {
      s.albedo = vec3(0.62, 0.62, 0.64);
      s.metal = 1.0;
      s.rough = 0.18 + uDecay.w * 0.3;
    }
  }

  // Rot: the materials stop being materials before the geometry stops being
  // geometry.
  float lum = postLuma(s.albedo);
  s.albedo = mix(s.albedo, vec3(lum), uDecay.z * 0.8);
  s.albedo *= 1.0 - uDecay.z * 0.3;
  s.rough = mix(s.rough, 1.0, uDecay.z * 0.4);

  // --- light ---------------------------------------------------------------
  vec3 col = vec3(0.0);

  // Ambient: the room's bounce, from above more than below, and where the bay
  // is open, the sky map itself.
  float hemi = 0.55 + 0.45 * s.normal.y;
  vec3 irr = vAmb.rgb * hemi;
  vec3 refl = vAmb.rgb;
  if (vAmb.a > 0.01) {
    irr += skyLight(s.normal) * vAmb.a;
    refl = mix(refl, skyColourLod(reflect(rd, s.normal), 2.0 + s.rough * 7.0), vAmb.a);
  }
  col += shadeAmbient(s, V, irr, refl, bakedAo);

  // The sun, where there is one, attenuated by the trench's own walls through
  // the baked occlusion — a crude shadow, and the right sign.
  if (uSun.w > 0.0 && vAmb.a > 0.01)
    col += shadeBrdf(s, V, uSun.xyz) * vec3(1.0, 0.95, 0.86) * uSun.w * vAmb.a *
      smoothstep(0.35, 0.85, bakedAo);

  for (int i = 0; i < ${MAX_LAMPS}; i++) {
    if (i >= uLampCount) break;
    vec3 L = uLampPos[i].xyz - vWorld;
    float d = length(L);
    float range = uLampPos[i].w;
    if (d > range) continue;
    L /= d;
    col += shadeBrdf(s, V, L) * uLampCol[i].rgb * uLampCol[i].a * lampFalloff(d, range);
  }

  // The headlight, mounted on the nose and aimed down the track.
  {
    vec3 L = uHeadPos - vWorld;
    float d = length(L);
    L /= max(d, 1e-4);
    float cone = smoothstep(0.86, 0.97, dot(-L, uHeadDir));
    col += shadeBrdf(s, V, L) * vec3(1.0, 0.94, 0.84) * 70.0 * cone * uHeadOn / (d * d + 2.0);
  }

  col += emissive;

  // Every surface but the flood's reflection is fogged along the eye's ray.
  bool fogged = false;

#ifdef WATER
  // The flood: a dark mirror. Ripples from crossed sine trains tilt its normal;
  // Fresnel decides how much of the room is in it and how much of the floor
  // shows through. The room in it is the room itself, drawn from under the
  // water (the reflection pass in scene.ts): the columns stand on their own
  // reflections, the tubes are strips in it, and the air between is the
  // reflected ray's whole length of air, so that part is fogged already.
  vec2 wp = vWorld.xz;
  float t = uTime * uWater.y;
  vec3 wn = normalize(vec3(
    sin(wp.x * 3.1 + t * 2.0) * 0.022 + sin(wp.y * 5.7 - t * 1.7 + wp.x) * 0.014 + sin(dot(wp, vec2(9.3, 7.1)) + t * 3.1) * 0.006,
    1.0,
    sin(wp.y * 2.7 + t * 1.6) * 0.022 + cos(wp.x * 6.3 + t * 2.3 - wp.y) * 0.014 + sin(dot(wp, vec2(-6.7, 10.1)) - t * 2.7) * 0.006));
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(wn, V), 0.0), 5.0);
  vec3 murk = vec3(0.004, 0.012, 0.010);
  if (uRefl.x > 0.5) {
    vec4 rc = uReflViewProj * vec4(vWorld, 1.0);
    // The ripple's displacement shrinks with distance, as a wave of a fixed
    // size covers fewer pixels further off.
    vec2 ruv = rc.xy / rc.w * 0.5 + 0.5 + wn.xz * uRefl.w / (1.0 + dist * 0.08);
    vec3 mirror = texture(uReflTex, clamp(ruv, 0.0, 1.0) * uRefl.yz).rgb;
    if (uRefl.x > 1.5)
      mirror = postDecode(mirror);
    // Still water is a darker mirror than glass: what it gives back is dimmed
    // by the silt on it.
    col = mix(applyMedium(murk, dist, vFog) + inscatter(uCamPos, rd, dist), mirror * 0.86, fres);
    fogged = true;
  }
  else {
    // Under the water there is no room to reflect: the lamps through it.
    vec3 R = reflect(rd, wn);
    vec3 mirror = vFog.rgb * 0.6 + vAmb.rgb * 0.5;
    for (int i = 0; i < ${MAX_LAMPS}; i++) {
      if (i >= uLampCount) break;
      vec3 L = uLampPos[i].xyz - vWorld;
      float d = length(L);
      L /= d;
      // A mirror shows a point light as a point: the sharp lobe is the lamp's
      // reflection, the faint broad one the ripples smearing it.
      float rl = max(dot(R, L), 0.0);
      float spec = pow(rl, 900.0) * 16.0 + pow(rl, 60.0) * 0.04;
      mirror += uLampCol[i].rgb * uLampCol[i].a * spec / (d * d * 0.1 + 1.0);
    }
    col = mix(murk, mirror, fres);
  }
  float alpha = mix(uWater.x, 1.0, fres);
#endif

  if (!fogged) {
    col = applyMedium(col, dist, vFog);
    col += inscatter(uCamPos, rd, dist);
  }

  // A shard in flight loses its shading: nothing lights its new face.
  col *= 1.0 - vInst.z * 0.4;

  // Dither, or the long dark halls band.
  col += (hash12(gl_FragCoord.xy) - 0.5) * 0.002;

  if (uEncode > 0.5)
    col = postEncode(col);

#ifdef HEADWALL
  fragColor = vec4(col, cover);
#elif defined(WATER)
  fragColor = vec4(col, alpha);
#else
  fragColor = vec4(col, 1.0);
#endif
}
`) ],
})
