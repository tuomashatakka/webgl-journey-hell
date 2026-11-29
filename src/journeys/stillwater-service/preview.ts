// The index uses WebGL 1 with no journey state. The same print as the ride:
// down the throat of the flume, the water running ahead, and either side of
// the lips a sea that fades into the haze with no line where it stops, tiled
// pillars standing up out of it.
export const stillwaterPreview = /* glsl */`
  precision highp float;
  uniform vec2 iResolution;
  uniform float iTime;

  void main() {
    vec2 uv = (gl_FragCoord.xy * 2.0 - iResolution) / iResolution.y;
    float sway = sin(iTime * 0.4) * 0.12;
    uv.x += sway * (0.4 - uv.y);
    vec3 haze = mix(vec3(0.5, 0.54, 0.52), vec3(0.33, 0.37, 0.37), smoothstep(-0.05, 0.9, uv.y));
    haze += vec3(0.05, 0.06, 0.06) * exp(-length(uv - vec2(0.15, 0.05)) * 3.0);
    vec3 c = haze;

    // The sea under the haze: darker toward the viewer, gone at the horizon.
    if (uv.y < 0.0) {
      float d = 0.35 / max(-uv.y, 0.001);
      float swell = sin(uv.x * d * 2.0 + d * 0.8 - iTime * 1.3) * 0.5 + 0.5;
      vec3 sea = mix(vec3(0.06, 0.09, 0.09), vec3(0.2, 0.24, 0.24), swell * 0.4);
      c = mix(sea, haze, smoothstep(2.0, 18.0, d));
    }

    // Tiled pillars standing in the sea, half lost in the haze.
    float ux = uv.x + sway * uv.y;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float px = -0.86 + fi * 0.74;
      float w = 0.06 + 0.03 * fi;
      float top = 0.6 - fi * 0.2;
      if (abs(ux - px) < w && uv.y > -0.02 && uv.y < top) {
        vec2 g = abs(fract(vec2(ux - px, uv.y) * 40.0) - 0.5);
        float grout = smoothstep(0.4, 0.47, max(g.x, g.y));
        vec3 tile = vec3(0.66, 0.72, 0.74) * (1.0 - grout * 0.3) * (0.72 + 0.28 * step(px, ux));
        tile = mix(tile, vec3(0.08, 0.11, 0.12), smoothstep(0.08, -0.02, uv.y));
        c = mix(tile, haze, 0.3 + fi * 0.18);
      }
    }

    // The trough: a U opening up toward the camera.
    float r = length(vec2(uv.x * 0.9, uv.y + 0.95));
    float ang = atan(uv.x * 0.9, -(uv.y + 0.95));
    if (r < 0.95 && abs(ang) < 1.62 && uv.y < -0.02) {
      float z = 0.9 / max(0.95 - r, 0.02);
      float joint = smoothstep(0.46, 0.5, abs(fract(z * 0.4 - iTime * 1.1) - 0.5));
      vec3 shell = mix(vec3(0.24, 0.36, 0.36), vec3(0.5, 0.58, 0.57), 0.5 + 0.5 * cos(ang * 1.4));
      shell *= 1.0 - joint * 0.35;
      float water = smoothstep(0.35, 0.18, abs(ang)) * (0.6 + 0.4 * sin(z * 3.0 - iTime * 6.0 + ang * 9.0));
      shell = mix(shell, vec3(0.6, 0.68, 0.66), water * 0.35);
      c = mix(shell, haze, smoothstep(6.0, 40.0, z));
    }
    c *= 1.0 - 0.24 * dot(uv, uv);
    gl_FragColor = vec4(pow(c, vec3(0.95)), 1.0);
  }
`
