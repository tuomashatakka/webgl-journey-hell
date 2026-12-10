// The lift's conveyor for the flume's fragment shader: a troughed rubber belt
// with chevron cleats, its skirt seals and the galvanised skirt boards over
// them. Needs the stillwater LIGHT chunk (noise2, uLap) and the Δ material
// sampler ahead of it.

import { chunk } from '𐕣/glsl/chunk'
import { FLUME } from './route'


const RADIUS = FLUME.radius.toFixed(4)
const PITCH  = FLUME.flange.toFixed(4)

/** Cleat pitch along the belt, metres. */
const CLEAT  = '0.55'

export const BELT = chunk('stillwater/belt', /* glsl */`
/** How far the lift's belt has run, metres: it moves with the rider while it carries them. */
uniform float uBeltRun;

/**
 * The cleats' relief in metres at (across, along the belt): chevrons two
 * and a half centimetres proud, their point leading up the lift, stopping
 * short of the belt's edges.
 */
float cleats (vec2 at) {
  float f = fract((at.y + abs(at.x) * 0.8) / ${CLEAT}) * ${CLEAT};
  float rib = smoothstep(0.0, 0.012, f) * smoothstep(0.055, 0.04, f);
  return 0.025 * rib * smoothstep(0.4, 0.36, abs(at.x));
}

/**
 * The lift at (angle round the trough, distance along the route): the belt
 * carries the rider, so it is still under them.
 */
Surface belt (vec3 N, vec3 p, vec3 V, float angle, float s) {
  Surface m;
  m.normal = N;
  m.ao = 1.0;
  m.metal = 0.0;
  m.height = 0.0;
  float across = angle * ${RADIUS};
  vec2 at = vec2(across, s - uBeltRun);
  float lod = clamp(fwidth(at.y) * 14.0, 0.0, 1.0);
  if (abs(angle) < 0.75) {
    // The cleats are drawn while a pitch spans a few pixels, then averaged.
    float far = smoothstep(0.03, 0.12, fwidth(at.y));
    // Where the sight line meets the cleats: a short march down through
    // their height, so from the rider's low, grazing view a cleat's face
    // hides the belt in its lee, as a raised rib does.
    mat3 tbn = cotangentFrame(N, p, vec2(across, s));
    vec3 v = vec3(dot(V, tbn[0]), dot(V, tbn[1]), dot(V, N));
    vec2 shift = v.xy / max(v.z, 0.12) * 0.025 * (1.0 - far);
    vec2 hit = at;
    for (int i = 0; i <= 8; i++) {
      float depth = 1.0 - float(i) / 8.0;
      hit = at + shift * depth;
      if (cleats(hit) >= depth * 0.025)
        break;
    }
    float e = 0.004;
    float h0 = cleats(hit);
    vec2 slope = vec2(cleats(hit + vec2(e, 0.0)) - h0, cleats(hit + vec2(0.0, e)) - h0) / e * (1.0 - far);
    m.normal = normalize(tbn * vec3(-slope, 1.0));
    float rib = h0 / 0.025;
    // Rubber worn into long streaks by the load, chalked grey where it dried,
    // and the water riders bring off the flume held behind each cleat.
    float f = fract((hit.y + abs(hit.x) * 0.8) / ${CLEAT}) * ${CLEAT};
    float streak = noise2(vec2(across * 46.0, at.y * 0.5)) * 0.6 + noise2(vec2(across * 130.0, at.y * 2.0)) * 0.4;
    float bloom = smoothstep(0.45, 0.85, noise2(at * vec2(3.0, 0.9) + 11.0)) * (1.0 - lod * 0.5);
    float held = smoothstep(0.2, 0.05, f) * step(0.04, f) * smoothstep(0.36, 0.2, abs(across));
    float wet = clamp(held * (0.55 + 0.2 * uLap) + smoothstep(0.55, 0.8, noise2(at * vec2(2.0, 0.7) + 3.0)) * 0.6, 0.0, 1.0);
    // A finger splice where the belt was joined: a slant of staples.
    float splice = 1.0 - smoothstep(0.0, 0.03 + fwidth(at.y), abs(fract((at.y + across * 0.3) / 17.0 - 0.5) - 0.5) * 17.0);
    float staple = splice * step(0.5, fract(across * 22.0)) * (1.0 - lod);
    float edge = smoothstep(0.38, 0.46, abs(across));
    m.albedo = vec3(0.042, 0.043, 0.045) * (0.75 + 0.5 * streak);
    m.albedo = mix(m.albedo, vec3(0.13, 0.13, 0.125), bloom * (1.0 - wet) * 0.6 + edge * 0.35);
    // The cleats' tops are scuffed grey; the belt in their lee is in their shadow.
    float lee = smoothstep(0.12, 0.055, f) * step(0.05, f) * smoothstep(0.4, 0.36, abs(across));
    m.albedo = mix(m.albedo, vec3(0.15, 0.15, 0.14), rib * rib * (1.0 - far) * 0.85);
    m.albedo = mix(m.albedo, vec3(0.09), far * 0.15);
    m.ao = 1.0 - lee * 0.6 * (1.0 - far);
    m.albedo = mix(m.albedo, vec3(0.34, 0.33, 0.3), staple);
    m.albedo *= 1.0 - wet * 0.35;
    m.rough = mix(0.72 - streak * 0.12 + bloom * 0.15, 0.1, wet);
    m.rough = mix(m.rough, 0.45, staple);
    m.metal = staple;
  }
  else if (abs(angle) < 0.86) {
    // The rubber skirt seal riding on the belt's edge.
    float lip = smoothstep(0.75, 0.86, abs(angle));
    m.normal = normalize(N + cotangentFrame(N, p, vec2(across, s))[0] * sign(angle) * (0.5 - lip) * 0.6);
    m.albedo = vec3(0.03, 0.03, 0.032) * (0.85 + 0.3 * noise2(vec2(s * 4.0, angle * 40.0)));
    m.rough = 0.62 - (1.0 - lip) * 0.3;
  }
  else {
    // Galvanised skirt boards, a plate to each flange, bolted along the top,
    // rust run down from the bolts and a dull tide where the spray reaches.
    m = sampleMaterial(MAT_STEEL, vec2(across, s), N, p, V, 0);
    vec3 dn = fwidth(m.normal);
    m.rough = sqrt(min(0.2 + dot(dn, dn) * 1.5, 1.0));
    float seam = (0.5 - abs(fract(s / ${PITCH}) - 0.5)) * ${PITCH};
    float bolt = smoothstep(0.022, 0.014, length(vec2((fract(s / 0.3) - 0.5) * 0.3, (abs(angle) - 1.45) * ${RADIUS})));
    float down = smoothstep(1.47, 1.0, abs(angle)) * smoothstep(0.9, 1.4, abs(angle));
    float run = smoothstep(0.012, 0.0, abs((fract(s / 0.3) - 0.5) * 0.3 + 0.006 * noise2(vec2(angle * 25.0, s)))) *
      down * smoothstep(0.55, 0.8, noise2(vec2(floor(s / 0.3), 5.0)));
    float tide = smoothstep(1.15, 0.9, abs(angle)) * (0.5 + 0.5 * noise2(vec2(s * 1.5, angle * 6.0)));
    m.albedo = vec3(0.52, 0.55, 0.56) * (0.45 + 1.1 * smoothstep(0.05, 0.6, dot(m.albedo, vec3(0.333)))) * (1.0 - smoothstep(0.012, 0.004, seam) * 0.6) * (1.0 - bolt * 0.5);
    m.albedo = mix(m.albedo, vec3(0.26, 0.15, 0.08), run * 0.4 * (1.0 - lod));
    m.albedo = mix(m.albedo, m.albedo * vec3(0.75, 0.78, 0.76), tide);
    m.rough = clamp(m.rough + run * 0.2 - tide * 0.1, 0.1, 1.0);
    // Galvanising is a dull zinc grey: it scatters the overcast, it does not mirror it.
    m.metal = min(m.metal, 0.25);
  }
  return m;
}
`)
