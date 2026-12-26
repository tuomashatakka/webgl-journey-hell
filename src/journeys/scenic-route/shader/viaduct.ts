import { brdfChunk, lightingChunk, noiseChunk, shadowChunk, skyLookupChunk } from './chunks'
import { MATERIAL_GLSL, SAMPLE_TRIPLANAR } from '𐕣/delta/glsl'
import { chunk } from '𐕣/glsl/chunk'
import { program } from '𐕣/glsl/program'
import { DECK_PART, LAMP_EVERY, LAMP_IN } from '../viaduct'


/** How far the evening has come: what is lit downtown reads this. */
export const duskChunk = chunk('scenic/duskChunk', /* glsl */`
float duskAt () { return 1.0 - smoothstep(2.0, 11.0, degrees(asin(clamp(uSunDir.y, -1.0, 1.0)))); }
`, [ lightingChunk ])

/**
 * The viaduct's lamps, as light: a pool under each lens. The lamps are counted
 * from s = 0 like the posts (viaduct.ts), so one modulo finds the nearest, and
 * its neighbours are too far off to matter. (r, u) in the road's frame.
 */
export const streetLightChunk = chunk('scenic/streetLightChunk', /* glsl */`
const vec3 SODIUM = vec3(1.0, 0.56, 0.2);
vec3 streetLight (float s, float r, float u, float roadHalf) {
  float ds = mod(s + ${(LAMP_EVERY / 2).toFixed(1)}, ${LAMP_EVERY.toFixed(1)}) - ${(LAMP_EVERY / 2).toFixed(1)};
  vec3 d = vec3(ds, r - roadHalf + ${LAMP_IN.toFixed(1)}, 7.8 - u);
  float d2 = dot(d, d);
  float cosDown = max(d.z, 0.0) * inversesqrt(d2);
  return SODIUM * 26.0 * cosDown * cosDown / d2 * duskAt();
}
`, [ duskChunk ])

/**
 * The viaduct: cast concrete by the segment, with what the traffic and the rain
 * have done to it, a galvanised rail, and the lamps. Everything that repeats
 * along the road is filtered by its footprint on screen.
 */
export const deckFrag = program({
  dialect:   '300',
  stage:     'fragment',
  precision: 'highp',
  chunks:    [
    chunk('scenic/deckFrag:0', /* glsl */`in vec3 vWorld;
in vec3 vNormal;
in vec4 vAux;
in float vSection;
uniform float uRoadHalf;
out vec4 fragColor;
`),
    brdfChunk,
    noiseChunk,
    skyLookupChunk,
    shadowChunk,
    lightingChunk,
    streetLightChunk,
    MATERIAL_GLSL,
    SAMPLE_TRIPLANAR,
    chunk('scenic/deckFrag:1', /* glsl */`
// A joint every *every* metres, *half* wide each side, faded out where a pixel is wider than it.
float jointAt (float s, float every, float halfWidth, float px) {
  float d = abs(fract(s / every + 0.5) - 0.5) * every;
  return (1.0 - smoothstep(halfWidth, halfWidth + px + 0.004, d)) * clamp(2.0 * halfWidth / px, 0.0, 1.0);
}
void main () {
  float s = vAux.x;
  float r = vAux.y;
  float u = vAux.z;
  float px = max(fwidth(s), 1e-4);
  bool concrete = vSection < ${DECK_PART.CONCRETE + 0.5};
  vec3 facet = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  vec3 n = vSection > ${DECK_PART.TUBE + 0.5} ? facet : normalize(vNormal);
  if (dot(n, uCamPos - vWorld) < 0.0) n = -n;
  // The scan before any branch, so its derivatives hold.
  Surface scan = sampleTriplanar(MAT_CONCRETE, vWorld, n, 4.0);

  // Hot-dip galvanised steel, dull.
  vec3 albedo = vec3(0.25, 0.26, 0.27) * (0.85 + 0.3 * vnoise(vec2(s * 7.0, u * 9.0)));
  float rough = 0.68;
  float metal = 0.3;
  float ao = 1.0;
  if (concrete) {
    metal = 0.0;
    rough = 0.86;
    // Which face: the inside of a parapet, or the outside and underneath.
    float inner = step(-0.21, u) * step(abs(r), uRoadHalf + 0.71);
    float under = smoothstep(-0.5, -0.8, u);
    float broad = fbm(vec2(s * 0.11, u * 0.8 + sign(r) * 9.0));
    albedo = mix(vec3(0.34, 0.335, 0.32), scan.albedo, 0.6) * (0.72 + 0.5 * broad);
    n = normalize(mix(n, scan.normal, 0.35));

    // Rain: streaks from the top of the parapet down both its faces, long ones
    // down the fascia, and what a joint lets through onto the girder's web.
    float run = vnoise(vec2(s * 3.1 + sign(r) * 40.0, u * 0.35));
    float streak = smoothstep(0.45, 0.9, run) * (1.0 - smoothstep(0.12, 0.5, px));
    albedo *= 1.0 - 0.42 * streak * (1.0 - 0.5 * under);
    // Joints: the parapet is cast in four-metre lengths, the girder in three.
    float seg = mix(jointAt(s, 4.0, 0.012, px), jointAt(s, 3.0, 0.01, px), under);
    float leak = exp(-abs(fract(s / 3.0 + 0.5) - 0.5) * 3.0 * 5.0) * under * vnoise(vec2(s * 5.0, u));
    albedo *= (1.0 - 0.7 * seg) * (1.0 - 0.35 * leak);
    // The inside is spattered grey by the road to half its height and carries
    // the black of every tyre that has leaned on it.
    float spray = inner * (1.0 - smoothstep(0.1, 0.65, u));
    float scuff = inner * smoothstep(0.52, 0.72, fbm(vec2(s * 0.35, u * 5.0) + 3.0)) * smoothstep(0.04, 0.14, u) * (1.0 - smoothstep(0.36, 0.55, u));
    albedo = mix(albedo, vec3(0.13, 0.125, 0.115), 0.55 * spray);
    albedo = mix(albedo, vec3(0.045), 0.7 * scuff);
    ao = mix(1.0, 0.55, inner * (1.0 - smoothstep(-0.2, 0.3, u))) * mix(1.0, 0.75, under);

    // A reflector on the parapet every eight metres: amber to the right, white to the left.
    vec2 rq = vec2((fract(s / 8.0) - 0.5) * 8.0, u - 0.72);
    float refl = inner * step(abs(rq.x), 0.05) * step(abs(rq.y), 0.05);
    albedo = mix(albedo, r > 0.0 ? vec3(0.9, 0.4, 0.04) : vec3(0.8), refl);
    rough = mix(rough, 0.3, refl);
    // Rain on it from the second lap.
    float wet = rainAt() * (0.4 + 0.6 * broad);
    albedo *= 1.0 - 0.35 * wet;
    rough = mix(rough, 0.45, wet);
  }

  vec3 col = lightSurface(vWorld, n, albedo, rough, metal, ao, shadowAt(vWorld, n, uSunDir));
  // The lamps light the inside of the parapets; the girder is in its own shade.
  col += albedo * streetLight(s, r, u, uRoadHalf) * smoothstep(-0.3, 0.0, u) * (0.35 + 0.65 * max(n.y, 0.0));
  if (concrete) {
    // From the second lap it splits, and it is lit from inside like the road.
    float worse = clamp(uLapF - 0.8, 0.0, 2.2);
    float vein = 1.0 - smoothstep(0.0, 0.012 + 0.014 * worse, abs(fbm(vec2(s * 0.42, (u + abs(r)) * 0.9) + 71.0) - 0.5));
    col = mix(col, col * 0.4, vein * min(worse * 2.0, 1.0));
    col += vec3(6.0, 0.1, 0.02) * vein * min(worse, 1.0) * smoothstep(0.45, 0.75, vnoise(vec2(s * 0.09, 5.0))) * (0.75 + 0.25 * sin(uTime * 3.0 + s * 0.2));
  }
  if (vSection > ${DECK_PART.LENS - 0.5}) col = mix(vec3(0.35), SODIUM * 14.0, duskAt());
  fragColor = vec4(applyFog(col, vWorld), 1.0);
}
`),
  ],
})
