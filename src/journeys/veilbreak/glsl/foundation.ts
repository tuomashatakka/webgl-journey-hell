// The ground floor of the veilbreak shader: the frame's uniforms, the lap and
// its gates, noise, primitives, and the light that comes through the veil.
//
// One frame, and it is straight: the route is the +z axis, the floor is y = 0,
// and the world repeats every LAP metres, so a point is looked up at
// `lapZ(p.z)` and nothing else knows which lap it is. What tells one lap from
// the next arrives as uniforms (uRot: the rot, the tide, the seepage, the
// collapse), each a rising function of the distance walked.
//
// The chapters are bands of z. The timeline (timeline.ts) changes its heading
// GATE metres before the walk reaches a band: the name comes up as the place
// does. Each band's own geometry keeps EDGE metres clear of the band's ends,
// and what stands on a boundary (a gate: `sdGate`, city.ts) is evaluated from both
// sides, which is what lets the map evaluate one chapter per sample and hand
// back the distance to the boundary for the rest (dispatch.ts).

import { HASH11, HASH21 } from '𐕣/glsl/hash'
import { LOD } from '𐕣/glsl/lod'
import { valueNoise2 } from '𐕣/glsl/noise'
import { POST_ENCODE } from '𐕣/glsl/post'
import { ROT, SD_BOX, SD_BOX2, SMIN } from '𐕣/glsl/sdf'
import { BERM_FACE, BERM_LEAN, CHUTE_AT, CHUTE_R, MOUND } from '../chute'
import { VEILBREAK_CHAPTERS, VEILBREAK_LAP } from '../timeline'


/** Where each chapter ends, metres past the first gate. */
const ENDS = VEILBREAK_CHAPTERS.map((_, i) => VEILBREAK_CHAPTERS.slice(0, i + 1).reduce((t, c) => t + c.length, 0))

/** A length as GLSL spells a float. */
const f = (n: number): string => n.toFixed(1)

/** A length or a lean to the centimetre, as GLSL spells a float. */
const cm = (n: number): string => n.toFixed(2)

export const foundationGlsl = /* glsl */`
  uniform vec2  iResolution;
  uniform float iTime;
  uniform vec2  uPointer;
  uniform float uHeavy;     // 1.0 = heavy effects: the shadow toward the tears, the dust in the shafts
  uniform float uEncode;    // 1.0 when the scene is the encoded 8-bit fallback (postEncode)
${LOD}

  const float PI  = 3.14159265;
  const float TAU = 6.28318531;

  // The four colours anything here is lit in: the strips, an eye, the rot, a clutch.
  const vec3 RED    = vec3(1.0, 0.055, 0.045);
  const vec3 TEAL   = vec3(0.1, 0.85, 0.78);
  const vec3 VIOLET = vec3(0.5, 0.2, 1.0);
  const vec3 GEL    = vec3(0.2, 0.95, 0.5);

  // The lap, the pitch everything repeated divides, and the chapters' ends past the first gate.
  const float LAP  = ${f(VEILBREAK_LAP)};
  const float CELL = 24.0;
  const float GATE = 26.0;
  const float Z1   = ${f(ENDS[0])};
  const float Z2   = ${f(ENDS[1])};
  const float Z3   = ${f(ENDS[2])};
  const float Z4   = ${f(ENDS[3])};
  const float Z5   = ${f(ENDS[4])};

  // A chapter's own geometry stays this far inside its band, and the map hands
  // back at least this much at a boundary.
  const float EDGE = 1.0;

  // How far the march goes: the air has closed over everything by then.
  const float T_MAX = 150.0;

  // Toward the light: above, ahead and a little to the left, so a shaft leans
  // back at the camera and is lit from behind itself.
  const vec3 SUN = vec3(-0.3522, 0.7547, 0.5535);

  // The veil: the height of the skin the tears are in.
  const float VEIL_Y = 110.0;

  // The roofs the thing on the ring road lies along: three towers on the left,
  // pressed level. Where it lies, metres into the ring road and off the
  // route's own line, and how high: it hangs over the road's edge.
  const float COLOSSUS_Z = 132.0;
  const float COLOSSUS_X = -17.0;
  const float COLOSSUS_Y = 24.0;

  // Materials. gMat is written by the map at the nearest surface and saved off
  // before the normal's and the occlusion's taps overwrite it.
  const float M_STONE  = 0.0;   // concrete, wet
  const float M_GOO    = 1.0;   // what everything is turning into: black, glossy
  const float M_SLUG   = 2.0;   // mottled, wet, alive
  const float M_BONE   = 3.0;   // pale: plates, masks, teeth, the spire
  const float M_GEL    = 4.0;   // a clutch: lit from inside
  const float M_TOWER  = 5.0;   // a facade with windows
  const float M_COIL   = 6.0;   // a stalk, a coil: black, ribbed, plated down its back
  const float M_EYE    = 7.0;   // what looks back
  const float M_LARVA  = 8.0;   // what crawls the brood hall: pale, wet, and seen into
  float gMat;
  // What the nearest of a gate is made of: its concrete, or its teeth; and
  // what its tag says of it (MASON where it is laid stone).
  float gGate;
  float gGateTag;
  // The x of the tag of stone that is dressed and laid, block by block: a
  // portal, a pylon, an arcade (shade's ashlar). Rock is 1 there, concrete 0.
  const float MASON = 0.3;
  // The same for a stone of the garden, dressed and cut (graves.ts); its y is the stone's own number.
  const float CARVED = 0.1;
  // What the surface carries besides: x a per-thing random, y how far along or up it the point is.
  vec2  gTag;

  // The eye, published by main() for the far field and the level of detail.
  vec3  gRo;
  // The camera's own place in the lap, past the first gate.
  float gCamZ;
  // The clock, wrapped: a hash of an hour-old float is noise of the wrong kind.
  float gT;
  // How wide a pixel is a metre off, in metres (main() sets it from the lens):
  // what is finer than a pixel where it is seen goes to its mean, or it crawls
  // as the walk moves, and more so in a picture the governor has made smaller.
  float gPx;
  // How far the nearest thing has woken, 0..1: at 0 it is the post, the pipe,
  // the column or the marker it stood as, and at 1 it is what it was all along.
  float gLive;
  // The way the camera looks, and how much of what has woken still hides from
  // it: all of it through the second lap, none of it by the end.
  vec3  gFwd;
  float gShy;
  // How hard the picture twitches this frame, 0 between twitches (twitch.ts): what jumps, jumps by it.
  float gJump;
  // How many places on the strips' colours are read, on a twitch that swaps them: 0 but then.
  float gSwap;
  // Whether still water may leave its reflection of the city to the wet pass
  // (wet.ts; main() says), and how much the water a pixel sees gives back if
  // it does: a pool on the floor (gPlane 0; signed, less than nought under the
  // concourse's roof) or the tide (gPlane 1).
  float gSsr;
  float gWet;
  float gPlane;

  ${HASH11}
  ${HASH21}
  ${POST_ENCODE}
  ${valueNoise2('hash21')}

  float vnoise3 (vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n = i.x + i.y * 57.0 + i.z * 113.0;
    float a = mix(hash11(n),         hash11(n + 1.0),   f.x);
    float b = mix(hash11(n + 57.0),  hash11(n + 58.0),  f.x);
    float c = mix(hash11(n + 113.0), hash11(n + 114.0), f.x);
    float d = mix(hash11(n + 170.0), hash11(n + 171.0), f.x);
    return mix(mix(a, b, f.y), mix(c, d, f.y), f.z);
  }

  // Two or three octaves, by the build. Shading only: nothing in the map is displaced.
  float fbm3 (vec3 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < FBM_OCTAVES; i++) {
      s += a * vnoise3(p);
      p = p * 2.03 + 7.1;
      a *= 0.5;
    }
    return s;
  }

  float fbm2 (vec2 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < FBM_OCTAVES; i++) {
      s += a * vnoise(p);
      p = p * 2.07 + 13.3;
      a *= 0.5;
    }
    return s;
  }

  ${ROT}
  ${SMIN}
  ${SD_BOX}
  ${SD_BOX2}

  float sat (float x) { return clamp(x, 0.0, 1.0); }

  // Signed repetition that behaves for negative coordinates.
  float repS (float x, float s) { return mod(x + 0.5 * s, s) - 0.5 * s; }

  float sdCapsule (vec3 p, vec3 a, vec3 b, float r) {
    vec3 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    return length(pa - ba * h) - r;
  }

  float sdEllipsoid (vec3 p, vec3 r) {
    float k0 = length(p / r);
    float k1 = length(p / (r * r));
    return k0 * (k0 - 1.0) / k1;
  }

  // The nearer of two surfaces, with its material.
  void pick (inout float d, float dn, float m) {
    if (dn < d) { d = dn; gMat = m; }
  }

  // --- what wakes --------------------------------------------------------------

  // How far a thing has woken, 0..1. h is its own number: none of them in the
  // first lap, no two together, and all of them by the end.
  float wakeOf (float h) {
    return smoothstep(0.3 + 0.3 * h, 0.66 + 0.3 * h, uRot.x);
  }

  // Waking is two things, one after the other. First it is only where a thing
  // stands and how: it leans, it bows, it is out of line, and it is still a
  // post. Then it is what it is made of: it thickens, tapers, ribs, goes dark
  // and wet. This is the second, 0..1 of a thing that has woken 'live'.
  float fleshOf (float live) {
    return smoothstep(0.45, 1.0, live);
  }

  // 1 where a thing may move: at the edge of what the camera sees. While it
  // still hides, what is looked at stands still.
  float unseen (vec3 at) {
    if (gShy <= 0.0) return 1.0;
    return 1.0 - gShy * smoothstep(0.8, 0.94, dot(gFwd, normalize(at - gRo)));
  }

  // --- the lap -----------------------------------------------------------------

  // Metres past the first gate, for a world z.
  float lapZ (float z) { return mod(z - GATE, LAP); }

  // Metres from one place in the lap to another, the short way round.
  float lapDz (float za, float zb) { return mod(za - zb + 0.5 * LAP, LAP) - 0.5 * LAP; }

  // A slip (uGlitch): 1 while the one of this kind is on.
  float slip (float kind) {
    return step(abs(uGlitch.x - kind), 0.5) * step(0.5, uGlitch.y);
  }

  // The chapter a place is in, 0..5.
  float chapterAt (float zw) {
    return step(Z1, zw) + step(Z2, zw) + step(Z3, zw) + step(Z4, zw) + step(Z5, zw);
  }

  // A chapter's band: where it begins and where it ends, metres past the first gate.
  vec2 bandOf (float ch) {
    return ch < 0.5 ? vec2(0.0, Z1) : ch < 1.5 ? vec2(Z1, Z2) : ch < 2.5 ? vec2(Z2, Z3)
         : ch < 3.5 ? vec2(Z3, Z4) : ch < 4.5 ? vec2(Z4, Z5) : vec2(Z5, LAP);
  }

  // --- the light through the veil ------------------------------------------------

  // The tears are fractures in the veil. Where one has opened it is a slash,
  // one to a cell at most and kept inside it so no neighbour need be asked for
  // its light: three cells in ten have one at the start and eight in ten by
  // the end. The cells divide the lap. A fracture is longer than its opening:
  // a hairline runs on from both ends of it and forks (sky.ts draws that), and
  // is there before the veil has opened along it at all.
  const float TEAR   = 129.0;
  const float TEAR_N = 8.0;
  // It does not open smoothly: it rips. How far past its threshold a cell is
  // (it rises with the rot, so with the distance walked) is taken in steps of
  // RIP, each torn in about a second and then held: one rip to a fracture
  // every half minute of walking.
  const float RIP = 0.03;
  // How hard what comes through them is: on what it lands on (light.ts),
  // and in the air it comes down through (air.ts).
  const float LEAK_LIT = 1.9;
  const float LEAK     = 2.6;

  // How the last cell asked has got on (tearOf leaves it): x how far its
  // hairline has run, 0..1; y the rip, 1 at the instant it tears on and gone
  // within two seconds; z the cell's own number.
  vec3 gTear;

  // The tear a cell has: how far open it is, 0..1 (0 is none), where in its
  // cell, the way it runs, and its half-length and half-width. It breathes: a
  // tear is a wound, and it works; and as it rips on, more comes through it
  // for a moment.
  float tearOf (vec2 id, out vec2 c, out vec2 dir, out vec2 size) {
    id.y      = mod(id.y, TEAR_N);
    float h   = hash21(id + 3.7);
    float k   = (h - 0.7 + 0.5 * uRot.x) / RIP;
    float f   = fract(k);
    float on  = 1.0 - sat(f / 0.035);
    float e   = (floor(k) + 1.0 - on * on * on) * RIP;
    float a   = sat(e * 6.0);
    float rip = smoothstep(0.0, 0.004, f) * exp(-f * 42.0) * step(-0.12, e);
    float ang = hash21(id + 41.9) * PI;
    c     = (0.5 + (vec2(hash21(id + 11.1), hash21(id + 27.3)) - 0.5) * 0.2) * TEAR;
    dir   = vec2(cos(ang), sin(ang));
    size  = vec2(40.0 * (0.45 + 0.55 * a), (1.2 + 3.2 * a) * (0.86 + 0.14 * sin(gT * 0.23 + h * 40.0)));
    gTear = vec3(sat((e + 0.12) / 0.34), rip, h);
    return a * (1.0 + 0.6 * rip);
  }

  // The light a tear lets down, 0..1 (and over, for the moment of a rip): q is
  // where the light through a point lands on the floor. gHalo is left holding
  // how near the tear is, for the veil's own skin round it.
  float gHalo;
  float tears (vec2 q) {
    vec2 id = floor(q / TEAR);
    vec2 c, dir, size;
    float a = tearOf(id, c, dir, size);
    gHalo   = 0.0;
    if (a <= 0.0) return 0.0;
    vec2  d   = q - id * TEAR - c;
    d         = vec2(dot(d, dir), dir.x * d.y - dir.y * d.x);
    float off = length(vec2(max(abs(d.x) - 0.8 * size.x, 0.0), d.y));
    float hl  = 1.0 - smoothstep(0.0, 9.0, off);
    gHalo     = a * hl * hl;
    return (1.0 - smoothstep(0.35, 1.0, length(d / size))) * a;
  }

  // The joists across a skylight, as the light between them: dark under each
  // (the city has them SLOT metres apart), and no two slots of one as bright.
  const float SLOT   = 2.74;
  const float SLOT_K = TAU / SLOT;
  float hallSlots (float x, float cell) {
    return 0.5 - 0.4 * cos(x * SLOT_K) + 0.1 * cos(x * 0.882 + cell * 1.7);
  }

  // The concourse's roof from below, at a world place on it: 1 where a skylight is open.
  float hallSky (vec2 r) {
    float zr = lapZ(r.y);
    float cz = mod(zr, CELL) - 0.5 * CELL;
    return (1.0 - smoothstep(6.3, 7.4, abs(r.x))) * (1.0 - smoothstep(2.1, 2.9, abs(cz))) * step(EDGE, zr) * step(zr, Z1 - EDGE)
         * hallSlots(r.x, floor(zr / CELL));
  }

  // The brood hall's crown: 1 where it is torn through, in every other cell.
  float broodSky (vec2 r) {
    float zr   = lapZ(r.y) - Z3;
    float lane = floor(zr / (2.0 * CELL));
    float cz   = zr - (lane + 0.5) * 2.0 * CELL;
    return (1.0 - smoothstep(0.9, 1.9, abs(r.x - 1.2 * sin(lane * 2.4)))) * (1.0 - smoothstep(1.6, 2.8, abs(cz))) * step(EDGE, zr) * step(zr, Z4 - Z3 - EDGE);
  }

  // 1 under a roof: the concourse, between its gates, and the brood hall from
  // where the chute down into it goes under the berm (chute.ts) to its far gate.
  float covered (float zw) {
    return step(zw, Z1) + step(Z2 + ${cm(BERM_FACE)}, zw) * step(zw, Z4);
  }

  // The light that reaches a surface, 0..1: through a tear in the open, and
  // under a roof only through what the roof has had cut or torn in it, and by
  // the mouth the route leaves by (the light leans back toward the camera, so
  // it comes in at a far mouth and never at a near one).
  float leak (vec3 p) {
    float zw = lapZ(p.z);
    float k  = 1.0 / SUN.y;
    float m  = tears(p.xz - SUN.xz * (p.y * k));

    if (zw < Z1) {
      // THE RED CONCOURSE. Each skylight has its own share of sky: most of them a dim one.
      vec2  r     = p.xz + SUN.xz * ((9.8 - p.y) * k);
      float share = 0.2 + 0.8 * hash11(floor(lapZ(r.y) / CELL) + 5.0);
      vec3  g     = p + SUN * ((Z1 - zw) / SUN.z);
      float door  = (1.0 - smoothstep(5.2, 6.2, abs(g.x))) * (1.0 - smoothstep(6.8, 7.8, g.y));
      return p.y > 9.8 ? m : hallSky(r) * (share * share + m) + m * door;
    }
    if (zw > Z2 + ${cm(CHUTE_AT - 2)} && zw < Z3 && abs(p.x) < ${cm(CHUTE_R + 0.5)}) {
      // THE CHUTE (chute.ts): lit at its mouth, and dark down it, under the terrace and behind the berm's face.
      float under = max(${cm(MOUND - 0.3)} - p.y, zw - Z2 - ${cm(BERM_FACE)} - ${cm(BERM_LEAN)} * (p.y - ${cm(MOUND)}));
      return m * (1.0 - smoothstep(0.0, 2.0, under));
    }
    if (zw >= Z3 && zw < Z4) {
      // THE BROOD HALL.
      vec2  r    = p.xz + SUN.xz * ((8.6 - p.y) * k);
      vec3  g    = p + SUN * ((Z4 - zw) / SUN.z);
      float door = 1.0 - smoothstep(4.6, 6.0, length(vec2(g.x, g.y - 1.6)));
      return p.y > 8.6 ? m : broodSky(r) * (0.35 + m) + m * door;
    }
    return m;
  }
`

// perf: no draw of its own. What a pixel pays for here is `leak`: one tear's
// cell (four hashes, an exponential) and, under a roof, two box tests and a hash more. fbm3 is
// eight hashes an octave, three octaves (two on the light build), and it is
// asked only while shading, never by the map.
