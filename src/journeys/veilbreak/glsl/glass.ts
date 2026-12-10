// What is on the glass: between the picture and whoever is looking at it, in
// screen space, drawn over the finished picture.

export const glassGlsl = /* glsl */`
  float sdSeg2 (vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
  }

  // Something small on the glass, between the picture and whoever is looking
  // at it. It walks in four darts, stops, and then it is not there. uGlitch.y
  // is how far through its time it is; uSpot is where it starts (xy, in
  // heights of the picture from its middle), its heading (z) and how far it
  // goes (w). A body in three parts and six legs, a hundredth of the picture
  // long: it is on the glass, so it is sharp, black, and has a little of its
  // own shadow.
  vec3 crawler (vec3 col, vec2 uv) {
    float k    = min(uGlitch.y * 1.25, 1.0) * 4.0;
    float go   = (floor(k) + smoothstep(0.0, 0.45, fract(k))) * 0.25;
    float busy = step(0.02, fract(k)) * step(fract(k), 0.45) * step(k, 3.99);
    vec2  dir  = vec2(cos(uSpot.z), sin(uSpot.z));
    vec2  at   = uSpot.xy + dir * go * uSpot.w + vec2(-dir.y, dir.x) * 0.012 * sin(go * 11.0);
    vec2  q    = uv - at;
    q = vec2(dot(q, dir), dir.x * q.y - dir.y * q.x) / 0.0105;
    if (dot(q, q) > 9.0) return col;
    float d = length((q - vec2(-0.3, 0.0)) * vec2(1.0, 1.8)) - 0.72;
    d = min(d, length(q - vec2(0.55, 0.0)) - 0.3);
    d = min(d, length(q - vec2(0.93, 0.0)) - 0.2);
    vec2 m = vec2(q.x, abs(q.y));
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float x0 = 0.6 - 0.42 * fi;
      float sw = 0.2 * busy * sin(gT * 55.0 + fi * PI + (q.y < 0.0 ? PI : 0.0));
      vec2  kn = vec2(x0 + 0.3 * (1.0 - fi) + 0.5 * sw, 0.72);
      vec2  ft = vec2(kn.x + 0.16 * (1.0 - fi) + sw, 1.3);
      d = min(d, min(sdSeg2(m, vec2(x0, 0.2), kn) - 0.055, sdSeg2(m, kn, ft) - 0.035));
    }
    col *= 1.0 - 0.3 * exp(-max(d, 0.0) * 2.2);
    return mix(col, vec3(0.0015), 1.0 - smoothstep(-0.09, 0.09, d));
  }

  // Grubs that climb the lens, on the same glass as the crawler: pale, fat,
  // segmented, a twentieth of the picture long, each one sharp over the
  // picture with a small shadow on it. Fourteen slots, each with a period of
  // nine to seventeen seconds. In every cycle a slot rolls whether it has a
  // grub (against the density the picture had when the cycle began, so none
  // starts in the middle of the picture), where it comes in along the bottom,
  // which way it leans and how big it is. It climbs from outside the bottom
  // edge by peristalsis: in pulses, stretching as the head reaches and
  // bunching as the tail comes up, on a path that wanders and a body that
  // follows it. After its climb it lets go: it drops fast, turning, or slides
  // down the glass, and is out of the bottom before the cycle ends.
  vec3 lensGrubs (vec3 col, vec2 uv) {
    // None in the first lap; a single one now and then from the second lap's
    // end; several at once on the tide; nearly every slot at the ending.
    float dens = max(0.03 * step(0.4, uRot.x), max(0.3 * step(0.905, uRot.x), 0.95 * step(0.001, uEnd.x)));
    if (dens <= 0.0) return col;
    float aa = 1.0 / iResolution.y;
    for (int i = 0; i < 14; i++) {
      float fi  = float(i);
      float per = 9.0 + 8.0 * hash11(fi * 3.7 + 1.0);
      float ts  = gT + per * hash11(fi * 5.3 + 2.0);
      float cyc = floor(ts / per);
      float tc  = ts - cyc * per;
      float sd  = fi * 61.0 + cyc * 7.0;
      // The density the cycle began under: the walk and the ending are slow.
      float rs  = uRot.x - tc * 0.0025;
      float es  = max(uEnd.x - tc / 15.0, 0.0);
      float ds  = mix(mix(0.03 * smoothstep(0.4, 0.42, rs), 0.3, smoothstep(0.905, 0.925, rs)), 0.95, smoothstep(0.0, 0.3, es));
      if (hash11(sd + 0.5) >= ds) continue;

      float len  = 0.04 + 0.025 * hash11(sd + 1.5);
      float far  = 0.33 + 0.34 * hash11(sd + 2.5);
      float hd   = (hash11(sd + 4.5) - 0.5) * 0.5;
      float ph0  = 6.2832 * hash11(sd + 5.5);
      float tclm = per - 3.0;
      float np   = floor(tclm / 1.3);
      float pul  = min(tc / tclm, 1.0) * np;
      float adv  = (floor(pul) + smoothstep(0.05, 0.7, fract(pul))) / np;
      float trav = adv * (far + 0.8 * len);
      float wave = 22.0 * trav + ph0;
      vec2  cen  = vec2((hash11(sd + 3.5) - 0.5) * 1.8 + sin(hd) * trav + 0.014 * sin(wave), -0.5 - 0.8 * len + cos(hd) * trav);
      vec2  dir  = normalize(vec2(sin(hd) + 0.014 * 22.0 * cos(wave), cos(hd)));
      // Out of the picture, one way or the other.
      float tf   = max(tc - tclm, 0.0);
      float fast = step(hash11(sd + 6.5), 0.65);
      cen.y -= 0.5 * mix(0.3, 8.0, fast) * tf * tf;
      float spin = (hash11(sd + 7.5) - 0.5) * 6.0 * fast * tf;
      dir = vec2(cos(spin) * dir.x - sin(spin) * dir.y, sin(spin) * dir.x + cos(spin) * dir.y);
      vec2 rel = uv - cen;
      if (dot(rel, rel) > (len * 1.3 + 0.03) * (len * 1.3 + 0.03)) continue;

      float stretch = 0.15 * sin(6.2832 * fract(pul));
      float hl   = 0.5 * len * (1.0 + stretch);
      float r0   = 0.17 * len;
      float kb   = 0.5 * 0.014 * 484.0 * sin(wave) + 3.0 * sin(gT * 1.1 + ph0);
      vec2  prp  = vec2(-dir.y, dir.x);
      float lu   = dot(rel, dir);
      float lv   = dot(rel, prp) - kb * lu * lu;
      float ln   = clamp(lu / hl, -1.0, 1.0);
      float nseg = floor(8.0 + 4.0 * hash11(sd + 8.5));
      float seg  = (0.5 * ln + 0.5) * nseg;
      float rr   = r0 * (1.0 + 0.14 * cos(6.2832 * seg)) * (1.0 - 0.25 * smoothstep(0.3, 1.0, ln));
      float d    = length(vec2(max(abs(lu) - (hl - r0), 0.0), lv)) - rr;
      // The shadow falls a little below it.
      vec2  rs2  = rel + vec2(0.0, 0.004);
      float ds2  = length(vec2(max(abs(dot(rs2, dir)) - (hl - r0), 0.0), dot(rs2, prp))) - r0;
      col *= 1.0 - 0.3 * exp(-max(ds2, 0.0) / (r0 * 1.2));

      float a    = (1.0 - smoothstep(-aa, aa, d));
      if (a <= 0.0) continue;
      float w    = clamp(lv / max(rr, 1e-4), -1.0, 1.0);
      float dome = sqrt(1.0 - w * w);
      float lit  = 0.22 + 0.78 * clamp(0.75 * dome + 0.65 * prp.y * w, 0.0, 1.0);
      float sf   = fract(seg);
      float band = 0.62 + 0.38 * smoothstep(0.0, 0.25, sf) * smoothstep(1.0, 0.75, sf);
      float head = smoothstep(0.55, 0.95, ln);
      vec3  skin = vec3(0.6, 0.53, 0.5) * (0.6 + 0.15 * hash11(sd + 9.5)) * lit * band * (1.0 - 0.5 * head);
      skin = mix(skin, skin * (0.5 + 1.2 * min(col, vec3(1.0))), 0.6);
      col  = mix(col, skin, a * (1.0 - 0.3 * w * w * w * w));
    }
    return col;
  }
`

// perf: once a pixel and only during the slip: a rejection by a square, then
// three ellipses and six segments. No map.
// The grubs on the lens cost nothing in the first lap (an early-out on the
// density), and after it a hash and a square rejection for each of fourteen
// slots, a slot without a grub or far from this pixel stopping there; the
// pixels near one pay a capsule, a shadow capsule and a handful of mixes. No
// map.
