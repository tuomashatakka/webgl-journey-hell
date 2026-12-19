// The map: one chapter per sample, the gate on the nearer boundary, and what
// the march needs around it (the normal, the occlusion, the shadow toward the
// tears).

import { normalLoop, normalTetra, occlusion, softShadow } from '𐕣/glsl/march'


export const dispatchGlsl = /* glsl */`
  // The scene. A sample asks the chapter whose band it is in, and the gate on
  // the nearer of the band's two ends, which both its chapters ask alike. What
  // the other chapters hold is at least EDGE past that end, so the distance to
  // the end plus EDGE stands in for all of it; the far end's gate is at least
  // the distance to that end less its half-thickness away.
  float mapScene (vec3 p) {
    EVAL_TICK
    float zw = lapZ(p.z);
    float ch = chapterAt(zw);
    float a  = 0.0, b = Z1;
    float d;
    gTag  = vec2(0.0);
    gLive = 1.0;
    if (ch < 0.5)      { d = sdConcourse(p, zw); }
    else if (ch < 1.5) { a = Z1; b = Z2;  d = sdRingRoad(p, zw - a); }
    else if (ch < 2.5) { a = Z2; b = Z3;  d = sdQuay(p, zw - a); }
    else if (ch < 3.5) { a = Z3; b = Z4;  d = sdBroodHall(p, zw - a); }
    else if (ch < 4.5) { a = Z4; b = Z5;  d = sdLongSpan(p, zw - a); }
    else               { a = Z5; b = LAP; d = sdMourning(p, zw - a); }
    // What the city is built of swells with the black, once there is any (goo.ts).
#ifndef LITE
    if (uRot.x > GOO_FROM) d = gooSwell(p, d);
#endif
    d = sdBrood(p, ch, zw - a, d);

    float toA = zw - a, toB = b - zw;
    d = max(d, EDGE - min(toA, toB));
    float g = toA < toB ? sdGate(p, toA, ch) : sdGate(p, -toB, mod(ch + 1.0, 6.0));
#ifndef LITE
    if (uRot.x > GOO_FROM) g = gooSwell(p, g);
#endif
    if (g < d) { d = g; gMat = gGate; gTag = vec2(gGateTag, 0.0); }
    return min(d, min(min(toA, toB) + EDGE, max(toA, toB) - 1.5));
  }

  // The light build takes the normal in a loop: one inlined map where four would be.
#ifdef LITE
  ${normalLoop({ name: 'calcNormal', map: 'mapScene', eps: '(0.0012 + 0.0011 * t)' })}
#else
  ${normalTetra({ map: 'mapScene', eps: '(0.0012 + 0.0011 * t)' })}
#endif

  ${occlusion({ map: 'mapScene', taps: 'AO_TAPS', first: '0.04', spacing: '0.22', falloff: '0.7', gain: '1.25' })}

  // What stands between a point and the tear its light comes through.
#if SHADOW_STEPS > 0
  ${softShadow({ map: 'mapScene', t0: '0.12', steps: 'SHADOW_STEPS', k: '9.0', hmin: '0.18', hmax: '3.5', hard: 'h < 0.004', after: 'res < 0.02 || t > 40.0' })}
#endif
`

// perf: what a hit costs over the march: four map taps for the normal (one
// inlined map in a loop on the light build), AO_TAPS for the occlusion (3,
// light 2) and SHADOW_STEPS toward the tears (12, light none), which is taken
// only under heavy effects and only where a tear lights the point.
