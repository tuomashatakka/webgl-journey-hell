import { brdfChunk, lightingChunk, noiseChunk, shadowChunk, skyLookupChunk } from './chunks'
import { streetLightChunk } from './viaduct'
import { MATERIAL_GLSL, SAMPLE_TRIPLANAR } from '𐕣/delta/glsl'
import { chunk } from '𐕣/glsl/chunk'
import { program } from '𐕣/glsl/program'


/** The running surface: asphalt with lane paint, gravel shoulders, wear by lap. */
export const roadFrag = program({
  dialect:   '300',
  stage:     'fragment',
  precision: 'highp',
  chunks:    [
    chunk('scenic/roadFrag:0', /* glsl */`in vec3 vWorld;
in vec3 vNormal;
in vec4 vAux;
in float vSection;
uniform vec4 uRide;        // (speed, lapF, bank, section)
uniform vec2 uDeck;        // where the viaduct starts and ends
uniform float uRoadHalf;   // camera's section half width — only for the paint's edge fade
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
    chunk('scenic/roadFrag:1', /* glsl */`void main () {
  float s = vAux.x;
  float r = vAux.y;
  vec3 n = normalize(vNormal);
  // Two-sided: the corkscrew shows its underside from across the helix, and
  // from below it is a concrete deck, not asphalt.
  float under = step(dot(n, uCamPos - vWorld), 0.0);
  n = mix(n, -n, under);
  float lapF = uRide.y;

  // Aggregate: two scales of noise, tyre-polished toward the wheel tracks.
  vec2 uv = vec2(r, s);
  float agg = vnoise(uv * 18.0) * 0.5 + vnoise(uv * 61.0) * 0.5;
  float track = (abs(r) - 1.55) * 2.2;
  float polish = exp(-track * track) * 0.35;
  vec3 asphalt = vec3(0.055, 0.056, 0.058) * (0.7 + agg * 0.6) + polish * 0.02;
  // The aggregate under the binder, and the ballast on the shoulder, are Δ scans:
  // worn asphalt for the carriageway itself.
  Surface sRoad = sampleTriplanar(MAT_ASPHALT, vWorld, n, 4.0);
  Surface sBal = sampleTriplanar(MAT_BALLAST, vWorld, n, 4.0);
  asphalt *= 0.55 + 0.9 * dot(sRoad.albedo, vec3(0.333));
  n = normalize(mix(n, sRoad.normal, 0.45));
  float rough = 0.86 - polish * 0.35 - agg * 0.08;

  // Wet patches and cracks arriving with the laps.
  float wet = smoothstep(0.55, 0.8, fbm(uv * 0.35 + 7.0)) * clamp(lapF * 0.5, 0.0, 1.0);
  rough = mix(rough, 0.25, wet);
  asphalt *= 1.0 - wet * 0.45;
  // From the second lap the cracks open wider every lap, and what is under them glows.
  float worse = clamp(lapF - 1.0, 0.0, 2.0);
  float crack = smoothstep(0.62 - 0.05 * worse, 0.66, fbm(uv * vec2(3.0, 0.8) + 31.0)) * clamp(lapF - 0.5, 0.0, 1.0);
  asphalt *= 1.0 - crack * 0.6;
  // Potholes from the second lap: dark, rough, with a lip that catches the light.
  float potN = fbm(uv * vec2(0.9, 0.35) + 57.0);
  float pot = smoothstep(0.58, 0.68, potN) * clamp(lapF - 0.8, 0.0, 1.0) * step(abs(r), uRoadHalf);
  float lip = smoothstep(0.52, 0.58, potN) * (1.0 - smoothstep(0.58, 0.64, potN)) * clamp(lapF - 0.8, 0.0, 1.0);
  asphalt = mix(asphalt, vec3(0.028, 0.026, 0.024), pot * 0.85) * (1.0 + lip * 0.5);
  rough = mix(rough, 0.95, pot);

  // Lane paint: a dashed centre line, solid edge lines, in metres.
  float dash = step(0.5, fract(s / 12.0));
  float centre = smoothstep(0.09, 0.06, abs(r)) * dash;
  float edge = smoothstep(0.10, 0.07, abs(abs(r) - (uRoadHalf - 0.28)));
  float paint = max(centre, edge) * step(abs(r), uRoadHalf) * (0.85 - crack * 0.5);
  vec3 paintCol = mix(vec3(0.62, 0.60, 0.55), vec3(0.75, 0.62, 0.22), centre * 0.0);
  vec3 albedo = mix(asphalt, paintCol, paint * (0.6 + 0.4 * agg));
  rough = mix(rough, 0.55, paint);

  // Shoulder: gravel, then verge.
  // On the viaduct there is neither, only the asphalt run on to the parapet,
  // a gutter of grit along its foot, and a steel joint across the lanes.
  float deck = smoothstep(uDeck.x - 2.0, uDeck.x, s) * (1.0 - smoothstep(uDeck.y, uDeck.y + 2.0, s));
  float grit = deck * smoothstep(uRoadHalf + 0.1, uRoadHalf + 0.5, abs(r)) * (0.5 + 0.5 * vnoise(uv * vec2(9.0, 1.3)));
  albedo = mix(albedo, vec3(0.13, 0.12, 0.1), 0.7 * grit);
  float js = abs(fract((s - uDeck.x) / 42.0 + 0.5) - 0.5) * 42.0;
  float joint = deck * (1.0 - smoothstep(0.16, 0.17 + fwidth(s), js));
  albedo = mix(albedo, vec3(0.2, 0.2, 0.21) * (0.4 + 0.6 * step(0.05, js)), 0.8 * joint);
  float shoulder = smoothstep(uRoadHalf - 0.05, uRoadHalf + 0.25, abs(r)) * (1.0 - deck);
  vec3 gravel = mix(vec3(0.22, 0.20, 0.17) * (0.6 + vnoise(uv * 40.0) * 0.8), sBal.albedo * 0.85, 0.75);
  albedo = mix(albedo, gravel, shoulder);
  rough = mix(rough, 0.95, shoulder);

  albedo = mix(albedo, sRoad.albedo * (0.8 + 0.4 * fbm3(vWorld * 0.3)), under);
  rough  = mix(rough, 0.85, under);
  float sh = shadowAt(vWorld, n, uSunDir);
  vec3 col = lightSurface(vWorld, n, albedo, rough, 0.0, 1.0, sh);
  col += albedo * streetLight(s, r, 0.0, uRoadHalf) * deck * (1.0 - under);
  // Red under the road: the cracks and the potholes leak it from the second
  // lap, more every lap after. Bright enough in red alone to clear the bloom
  // threshold, so the post pass can carry it into the air as shafts.
  float hell = smoothstep(0.8, 1.3, lapF) * (1.0 + 1.5 * worse);
  col += vec3(12.0, 0.18, 0.04) * (crack * 0.8 + pot * 0.6) * hell * (1.0 - under) * (0.75 + 0.25 * sin(uTime * 3.0 + s * 0.2));
  col = applyFog(col, vWorld);
  fragColor = vec4(col, 1.0);
}
`),
  ],
})
