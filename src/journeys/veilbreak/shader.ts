// The picture: one raymarched sphere, lit from one side. Assembled by program
// (docs/pipeline.md, "Assembling a program"): the uniform block, the scene chunk,
// then main. The program is ES 3.00; its chunk and main are written in ES 1.00
// and converted by program's es300.

import { chunk } from '𑁦/glsl/chunk'
import { program } from '𑁦/glsl/program'
import { VEILBREAK_UNIFORMS } from './uniforms'


const SCENE = chunk('veilbreak/scene', `
uniform vec2 iResolution;
uniform float iTime;

float map (vec3 p) {
  return length(p - vec3(0.0, 0.0, 4.0)) - 1.0;
}
`)

export const veilbreakFrag = program({
  dialect:   '300',
  stage:     'fragment',
  precision: 'highp',
  uniforms:  VEILBREAK_UNIFORMS,
  chunks:    [ SCENE ],
  main:      `
void main () {
  vec2 uv = (2.0 * gl_FragCoord.xy - iResolution) / iResolution.y;
  vec3 ro = vec3(0.0, 0.0, uProgress * 2.0);
  vec3 rd = normalize(vec3(uv, 1.6));

  float t = 0.0;
  bool hit = false;
  for (int i = 0; i < 64; i++) {
    float d = map(ro + rd * t);
    if (d < 0.002) { hit = true; break; }
    t += d;
    if (t > 16.0) break;
  }

  vec3 sky = mix(vec3(0.02, 0.03, 0.05), vec3(0.18, 0.24, 0.34), uv.y * 0.5 + 0.5);
  vec3 col = sky;
  if (hit) {
    vec3 p = ro + rd * t;
    vec2 e = vec2(0.001, 0.0);
    vec3 n = normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx)));
    float diff = max(dot(n, normalize(vec3(0.5, 0.8, -0.6))), 0.0);
    col = vec3(0.9, 0.55, 0.3) * (0.15 + diff) * (0.8 + 0.2 * uSection);
  }
  gl_FragColor = vec4(col, 1.0);
}
`,
})
