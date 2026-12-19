// The index's channel for this journey: GLSL ES 1.00, self-driving from iTime
// alone (the index attaches no simulation). Kept apart from the journey's own
// shader so the index never has to load that.

import { HASH_SIN } from '𐕣/glsl/hash'
import { POST_VIGNETTE } from '𐕣/glsl/post'


export const scenicRoutePreviewFrag = `
  precision highp float;
  uniform vec2 iResolution;
  uniform float iTime;
  uniform vec2 uPointer;

  ${HASH_SIN}
  ${POST_VIGNETTE}

  void main () {
    vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
    uv += uPointer * 0.06;

    // The world rolls: the helix, slowly.
    float roll = sin(iTime * 0.35) * 0.35;
    float cr = cos(roll), sr = sin(roll);
    vec2 w = vec2(uv.x * cr - uv.y * sr, uv.x * sr + uv.y * cr);

    // Sky: warm at the horizon, blue up.
    float horizon = 0.02;
    vec3 sky = mix(vec3(0.98, 0.62, 0.32), vec3(0.28, 0.42, 0.68), smoothstep(horizon, 0.6, w.y));
    float sun = smoothstep(0.08, 0.0, length(w - vec2(-0.32, 0.09)));
    sky += vec3(1.0, 0.85, 0.6) * sun * 0.9;

    // Ground with a road converging on the vanishing point.
    float depth = max(0.01, horizon - w.y);
    float persp = 0.06 / depth;
    float lane = abs(w.x) * persp;
    vec3 grass = vec3(0.16, 0.22, 0.09) * (0.7 + 0.3 * hash(floor(vec2(w.x * persp * 6.0, persp * 2.0 + iTime * 6.0))));
    vec3 road = vec3(0.09, 0.09, 0.10);
    float onRoad = smoothstep(0.36, 0.30, lane);
    float dash = step(0.5, fract(persp * 0.8 + iTime * 4.0)) * smoothstep(0.03, 0.0, lane);
    road += dash * 0.5;
    vec3 ground = mix(grass, road, onRoad);
    ground *= smoothstep(0.0, 0.12, depth) * 0.9 + 0.1;
    vec3 col = mix(ground, sky, step(horizon, w.y));
    col = mix(col, sky, smoothstep(0.0, 0.25, depth) * (1.0 - step(horizon, w.y)) * 0.55);

    // Dashboard: a dark hood and a dial with a needle.
    float hood = smoothstep(-0.34, -0.36, uv.y + uv.x * uv.x * 0.35);
    col = mix(col, vec3(0.02, 0.02, 0.025), hood);
    vec2 dc = uv - vec2(0.0, -0.52);
    float dial = smoothstep(0.17, 0.165, length(dc)) * hood;
    col = mix(col, vec3(0.05, 0.045, 0.04), dial);
    float ang = -2.4 + 3.6 * (0.55 + 0.45 * sin(iTime * 0.6));
    vec2 nd = vec2(cos(ang), sin(ang));
    float needle = smoothstep(0.006, 0.0, abs(dot(dc, vec2(-nd.y, nd.x)))) * step(0.0, dot(dc, nd)) * step(dot(dc, nd), 0.14) * hood;
    col = mix(col, vec3(1.0, 0.45, 0.15), needle);
    float ring = smoothstep(0.012, 0.0, abs(length(dc) - 0.15)) * hood;
    col += vec3(1.0, 0.66, 0.3) * ring * 0.35;

    col *= postVignette(uv, 0.42, 1.12, 1.0);
    col -= sin(gl_FragCoord.y * 1.5 + iTime * 10.0) * 0.03;
    gl_FragColor = vec4(col, 1.0);
  }
`
