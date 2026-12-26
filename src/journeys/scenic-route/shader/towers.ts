import { brdfChunk, lightingChunk, noiseChunk, shadowChunk, skyLookupChunk } from './chunks'
import { facadeChunk } from './facade'
import { MATERIAL_GLSL, SAMPLE_TRIPLANAR } from '𐕣/delta/glsl'
import { chunk } from '𐕣/glsl/chunk'
import { program } from '𐕣/glsl/program'


/**
 * Downtown's towers. One massing mesh per instance (city.ts): every vertex
 * names a level and an inset, resolved here in metres from iSize and iMass,
 * then bent live: lean grows with the square of height along iBend.xy, twist
 * grows linearly, both scaled by the lap gain. Facade coordinates come out in
 * metres so the window grid is real.
 */
export const towerVert = program({
  dialect:   '300',
  stage:     'vertex',
  precision: 'highp',
  chunks:    [
    chunk('scenic/towerVert', /* glsl */`layout(location = 0) in vec3 aPos;     // x sign, level, z sign
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aShard;   // inset, part
layout(location = 4) in vec4 iXform;   // pos.xyz, yaw
layout(location = 5) in vec4 iSize;    // w, h, d, seed
layout(location = 6) in vec4 iBend;    // dir.x, dir.z, K, twist
layout(location = 7) in vec4 iMass;    // podium h, setback h, crown inset, mast + plant / 10
uniform mat4  uViewProj;
uniform float uBendGain;
out vec3 vWorld;
out vec3 vNormal;
out vec2 vFacade;
flat out float vSeed;   // per instance: interpolated, its hash flickered per pixel
flat out float vPart;
flat out vec2  vMass;   // street-level height, roof height
flat out float vLen;    // the length of the face
out float vRoof;
out float vTip;         // 1 at the mast's top, 0 at its foot
// Between two levels a fraction is a height between them: the walls are cut so
// that they bend.
float levelY (float l, float H) {
  float mast  = floor(iMass.w);
  float plant = fract(iMass.w) * 10.0;
  float top   = plant > 0.5 ? H + plant : H - 0.5;
  if (l < 1.0) return iMass.x * l;
  if (l < 2.0) return mix(iMass.x, iMass.y, l - 1.0);
  if (l < 3.0) return mix(iMass.y, H, l - 2.0);
  if (l < 4.5) return H + 1.1 * (l - 3.0);
  if (l < 5.5) return top;
  return mast > 0.5 ? top + mast : top - 0.5;
}
float insetOf (float id, float W) {
  float podium = iMass.x > 0.0 ? min(1.6, 0.08 * min(iSize.x, iSize.z)) : 0.0;
  if (id < 0.5) return 0.0;
  if (id < 1.5) return podium;
  if (id < 2.5) return iMass.z;
  if (id < 3.5) return iMass.z + 0.35;
  if (id < 4.5) return mix(iMass.z, 0.5 * W, 0.45);
  return 0.5 * W - 0.35;
}
void main () {
  float H  = iSize.y;
  float ix = insetOf(aShard.x, iSize.x);
  float iz = insetOf(aShard.x, iSize.z);
  vec3 lp  = vec3(aPos.x * (iSize.x - 2.0 * ix), levelY(aPos.y, H), aPos.z * (iSize.z - 2.0 * iz));
  float h  = lp.y;
  float ang = iXform.w + iBend.w * (h / H) * uBendGain;
  mat2 R = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
  vec3 n = aNormal;
  lp.xz = R * lp.xz;
  n.xz  = R * n.xz;
  float lean  = min(iBend.z * h * h * uBendGain, 0.36 * H);
  float slope = 2.0 * iBend.z * h * uBendGain;
  vec2 dir = vec2(iBend.x, iBend.y);
  vec3 w = iXform.xyz + lp;
  w.xz += dir * lean;
  // A leaning wall's normal tips back against the lean.
  n.y -= dot(n.xz, dir) * slope;
  n = normalize(n);
  float faceW = abs(aNormal.x) > 0.5 ? iSize.z - 2.0 * iz : iSize.x - 2.0 * ix;
  vFacade = vec2(aUv.x * faceW, h);
  vLen    = faceW;
  vRoof   = step(0.5, aNormal.y);
  vSeed   = iSize.w;
  vPart   = aShard.y;
  vMass   = vec2(iMass.x > 0.0 ? iMass.x : 5.0, H);
  vTip    = step(5.5, aPos.y);
  vWorld  = w;
  vNormal = n;
  gl_Position = uViewProj * vec4(w, 1.0);
}
`),
  ],
})

/**
 * Facades. The wall, its openings and the rooms are facade.ts; this is what
 * they are made of, the roofs, the plant and the masts, and the light on them.
 */
export const towerFrag = program({
  dialect:   '300',
  stage:     'fragment',
  precision: 'highp',
  chunks:    [
    chunk('scenic/towerFrag:0', /* glsl */`in vec3 vWorld;
in vec3 vNormal;
in vec2 vFacade;
flat in float vSeed;
flat in float vPart;
flat in vec2  vMass;
flat in float vLen;
in float vTip;
in float vRoof;
out vec4 fragColor;
`),
    brdfChunk,
    noiseChunk,
    skyLookupChunk,
    shadowChunk,
    lightingChunk,
    facadeChunk,
    MATERIAL_GLSL,
    SAMPLE_TRIPLANAR,
    chunk('scenic/towerFrag:1', /* glsl */`void main () {
  vec3 p = vWorld;
  vec3 n = normalize(vNormal);
  vec3 view = normalize(p - uCamPos);
  // The masonry is a Δ scan, sampled before any branch so its derivatives hold.
  float lay = hash12(vec2(vSeed, 4.0)) < 0.45 ? MAT_PANEL : hash12(vec2(vSeed, 5.0)) < 0.6 ? MAT_CONCRETE : MAT_BRICK;
  Surface scan = sampleTriplanar(lay, p, n, 4.0);
  vec2 px = fwidth(vFacade);
  float far = smoothstep(0.1, 0.34, max(px.x, px.y) / 3.0);
  float dusk = duskAt();

  vec3 albedo;
  float rough;
  float metal = 0.0;
  float ao = 1.0;
  float sun = 1.0;
  float pane = 0.0;             // how much of this is glass
  vec3 glow = vec3(0.0);

  if (vPart > 1.5) {
    // Plant room in grey cladding with louvre bands; the mast in steel, a red
    // obstruction lamp on its top, slow-blinking from dusk.
    float band = 0.5 + 0.5 * sin(vFacade.y * 6.2831 / 0.4);
    albedo = vPart < 2.5 ? vec3(0.32, 0.33, 0.34) * (0.75 + 0.35 * band * (1.0 - far)) : vec3(0.3, 0.3, 0.31);
    rough  = 0.5;
    metal  = 0.7;
    float lamp = step(2.5, vPart) * smoothstep(0.85, 1.0, vTip);
    glow = vec3(1.0, 0.05, 0.02) * 8.0 * dusk * lamp * smoothstep(-0.2, 0.2, sin(uTime * 2.4 + vSeed));
  } else if (vRoof > 0.5 && vPart < 0.5) {
    // Roofs and terraces: gravel ballast over the membrane, walkway slabs, damp.
    float damp = smoothstep(0.45, 0.7, vnoise(p.xz * 0.23 + vSeed));
    albedo = vec3(0.17, 0.165, 0.15) * (0.75 + 0.5 * vnoise(p.xz * 0.8)) * (1.0 - 0.35 * damp);
    rough  = 0.9 - 0.3 * damp;
  } else {
    Bay bay = bayFor(vSeed);
    // A city of real stone, not whitewash: limestone, brick, grey concrete or
    // granite by seed, each a little off its neighbour, darkened in rain
    // streaks under every sill and toward the foot.
    float pick = hash12(vec2(vSeed, 9.0));
    vec3 tint = pick < 0.3 ? vec3(0.36, 0.33, 0.28) : pick < 0.55 ? vec3(0.3, 0.15, 0.1) : pick < 0.85 ? vec3(0.26, 0.26, 0.25) : vec3(0.13, 0.13, 0.14);
    tint *= 0.88 + 0.24 * hash12(vec2(vSeed, 10.0));
    float streak = fbm(vec2(vFacade.x * 0.9, vFacade.y * 0.06 + vSeed)) * (1.0 - far);
    tint *= (0.82 + 0.25 * streak) * mix(0.75, 1.0, smoothstep(0.0, 6.0, vFacade.y));
    // The scan only up close: far off it aliases, so it gives way to the tint.
    float scanW = (1.0 - smoothstep(10.0, 45.0, length(p - uCamPos))) * (1.0 - bay.curtain);
    vec3 wall = mix(tint, scan.albedo * 0.62, 0.7 * scanW);
    // The curtain wall's fins and frames are anodised.
    wall  = mix(wall, vec3(0.2, 0.205, 0.215), bay.curtain);
    rough = mix(0.82, 0.42, bay.curtain);
    metal = 0.6 * bay.curtain;

    if (vPart > 0.5) {
      // Parapet: the wall's own material, a coping a shade lighter on top.
      albedo = wall * (1.0 + 0.25 * vRoof);
    } else {
      vec3 N = n;
      vec3 T = normalize(vec3(N.z, 0.0, -N.x));
      vec3 B = cross(N, T);
      Opening o = openingAt(bay, vFacade, vLen, vMass.x, vMass.y, T, B, N, view);
      bool shop = vFacade.y < vMass.x;
      // The top floor of some towers is plant behind louvres, not offices.
      float plant  = step(0.5, hash12(vec2(vSeed, 21.0))) * step(vMass.y - o.size.y, vFacade.y) * o.mask;
      float louvre = 0.5 + 0.5 * (1.0 - far) * sin(vFacade.y * 6.2831 / 0.3);

      // Some blinds are down, each to its own height; gone while a window is
      // still a few pixels wide, or they are salt and pepper.
      float drop  = hash12(o.id * 1.3 + vSeed * 3.0);
      float blind = step(0.7, drop) * step(1.0 - (drop - 0.7) * 2.6, o.at.y) * (1.0 - smoothstep(0.04, 0.12, max(px.x, px.y) / 3.0)) * (shop ? 0.0 : 1.0);
      float slat = 0.75 + 0.25 * sin(o.at.y * o.size.y * 6.2831 / 0.08) * (1.0 - smoothstep(0.01, 0.04, px.y));
      pane = o.mask * o.glass * (1.0 - plant);
      vec3 panelCol = mix(tint * 0.45, vec3(0.05, 0.07, 0.085) * (0.8 + 0.6 * hash12(vec2(vSeed, 12.0))), bay.curtain);
      vec3 inside = mix(wall, vec3(0.07, 0.072, 0.075), o.frame * (1.0 - bay.curtain));
      inside = mix(inside, panelCol, o.panel);
      inside = mix(inside, mix(vec3(0.012, 0.016, 0.018), vec3(0.115, 0.105, 0.088) * slat, blind), o.glass);
      inside = mix(inside, vec3(0.2, 0.21, 0.22) * (0.45 + 0.7 * louvre), plant);
      albedo = mix(wall, inside, o.mask);
      rough  = mix(rough, mix(mix(rough, 0.3, o.panel), 0.06, o.glass), o.mask * (1.0 - plant));
      metal *= 1.0 - max(pane, o.mask * o.panel);
      ao     = mix(1.0, o.ao, o.mask);
      sun    = mix(1.0, o.sun, o.mask);

      // Each pane sits a little its own way, so the sky breaks up pane by pane.
      vec2 tilt = (vec2(hash12(o.id + vSeed), hash12(o.id + vSeed + 5.0)) - 0.5) * 0.035 * (1.0 - far) * pane;
      n = normalize(mix(n, o.n, o.mask) + T * tilt.x + B * tilt.y);
      n = normalize(mix(n, scan.normal, 0.6 * (1.0 - o.mask) * scanW));

      // Lights come on with dusk, more of them every lap; by day, only the
      // shops. Far off, the lit share of the windows as a glow, not dots.
      float share = shop ? 0.85 : 0.4 * dusk;
      float on = mix(step(1.0 - share, hash12(o.id + vSeed * 13.0)), share, far) * (shop ? 0.25 + 0.25 * dusk : 0.4);
      if (pane > 0.01) {
        vec3 day  = skyLookup(N) * uEnv.y;
        vec3 mean = day * 0.03 + vec3(0.6, 0.45, 0.3) * 0.6 * on;
        vec3 room = far < 0.99 ? mix(roomAt(o, T, B, N, view, vSeed, day, on), mean, far) : mean;
        glow = room * pane * (1.0 - 0.85 * blind);
      }
    }
  }

  float sh = shadowAt(p, normalize(vNormal), uSunDir) * sun;
  vec3 col = lightSurface(p, n, albedo, rough, metal, ao, sh);
  if (pane > 0.01) {
    // The city across the street stands in front of the sky the pane reflects.
    vec3 r = reflect(view, n);
    vec3 F = F_Schlick(max(dot(n, -view), 0.0), vec3(0.04));
    vec3 across = skyLookup(normalize(vec3(-n.x, 0.25, -n.z))) * 0.16;
    col += (across - skyLookup(r)) * F * (1.0 - rough) * ao * pane * skylineAt(p, r) * uEnv.y;
  }
  col = applyFog(max(col, 0.0) + glow, p);
  fragColor = vec4(col, 1.0);
}
`),
  ],
})
