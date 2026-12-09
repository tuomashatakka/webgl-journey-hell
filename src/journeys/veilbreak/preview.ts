// The index's channel for this journey: GLSL ES 1.00, self-driving from iTime
// alone (the index attaches no simulation).

export const veilbreakPreview = /* glsl */`
  precision highp float;
  uniform vec2 iResolution;
  uniform float iTime;

  void main() {
    vec2 uv = (gl_FragCoord.xy * 2.0 - iResolution) / iResolution.y;
    float r = length(uv - vec2(sin(iTime * 0.5) * 0.3, 0.0));
    vec3 col = mix(vec3(0.9, 0.55, 0.3), vec3(0.02, 0.03, 0.05), smoothstep(0.3, 0.5, r));
    gl_FragColor = vec4(col, 1.0);
  }
`
