import { brdfChunk, lightingChunk, noiseChunk, shadowChunk, skyLookupChunk } from './chunks'
import { treeShareChunk } from '../trees/detail'
import { LEAF_CUT } from '../trees/leafAtlas'
import { chunk } from '𐕣/glsl/chunk'
import { program } from '𐕣/glsl/program'


/**
 * A tree, wood or leaves (trees/species.ts). The shard slot is the point a part
 * shrinks to and its rank; the instance is (pos, yaw), (scale, seed, lean, -).
 * The detail is measured from uEye, the rider, in every pass, so a shadow is the
 * shadow of the tree that is seen.
 */
export const treeVert = program({
  dialect:   '300',
  stage:     'vertex',
  precision: 'highp',
  chunks:    [
    chunk('scenic/treeVert:0', /* glsl */`layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aPart;     // what the part shrinks to, its rank
layout(location = 4) in vec4 iXform;
layout(location = 5) in vec4 iParams;
uniform mat4  uViewProj;
uniform float uTime;
uniform float uLapF;
uniform vec3  uEye;
uniform float uDetail;
uniform float uReach;
uniform bool  uLeaf;
uniform vec3  uCrown;     // its middle above the ground, radius across, half height
out vec3 vWorld;
out vec3 vNormal;         // wood: the bark's; leaves: the spray's own
out vec3 vRound;          // out of the crown
out vec3 vSide;           // the spray's u axis
out vec2 vUv;
out vec3 vPart;           // seed of the tree, seed of the spray, how far out in the crown
`),
    treeShareChunk,
    chunk('scenic/treeVert:1', /* glsl */`void main () {
  float rank  = aPart.w;
  float dist  = length(iXform.xyz - uEye);
  float share = treeShare(dist, uDetail);
  float own   = fract(rank * 977.13 + iParams.y * 3.7);
  float size  = partScale(rank, share);
  vec3  part  = aPos - aPart.xyz;
  if (uLeaf) {
    // What is left of the leaves is drawn larger, so the crown stays as full.
    size *= min(inversesqrt(min(share, 1.0)), 2.4);
    size *= 1.0 - smoothstep(uReach * 0.7, uReach, dist);
    // A quarter fall in autumn; the third lap (lapF 2) has only a few rags left.
    float bare = 0.25 * clamp((uLapF - 0.7) * 1.6, 0.0, 1.0) + 0.67 * clamp((uLapF - 1.7) * 3.4, 0.0, 1.0);
    size *= step(bare, own);
  }
  vec3 p = aPart.xyz + part * size;
  vec3 round_ = (aPart.xyz - vec3(0.0, uCrown.x, 0.0)) / uCrown.yzy;
  vec3 n = aNormal;
  // The quad's u axis, out of a corner and the normal.
  vec2 corner = aUv * 2.0 - 1.0;
  vec3 side = corner.x * part - corner.y * cross(n, part);

  mat2 Y = mat2(cos(iXform.w), -sin(iXform.w), sin(iXform.w), cos(iXform.w));
  p.xz = Y * p.xz;
  n.xz = Y * n.xz;
  side.xz = Y * side.xz;
  vec3 turned = round_;
  turned.xz = Y * turned.xz;
  p *= iParams.x;

  // Bent inland by the wind off the sea, swayed by it, and every spray shivers.
  float lift = max(p.y - 1.0, 0.0);
  p.x -= iParams.z * lift * lift * 0.035;
  p.x += sin(uTime * 1.1 + iParams.y * 9.0) * lift * 0.012;
  p.z += cos(uTime * 0.8 + iParams.y * 5.0) * lift * 0.009;
  if (uLeaf) p += vec3(sin(uTime * 2.3 + own * 40.0), sin(uTime * 3.1 + own * 70.0), cos(uTime * 2.7 + own * 55.0)) * 0.025;

  vWorld  = iXform.xyz + p;
  vNormal = n;
  vRound  = turned;
  vSide   = side;
  vUv     = aUv;
  // Each spray is one of the atlas's four.
  if (uLeaf) {
    float tile = floor(own * 4.0);
    vUv = (vec2(mod(tile, 2.0), floor(tile * 0.5)) + aUv) * 0.5;
  }
  vPart = vec3(iParams.y, own, length(round_));
  gl_Position = uViewProj * vec4(vWorld, 1.0);
}
`),
  ],
})

const treeIn = chunk('scenic/treeIn', /* glsl */`in vec3 vWorld;
in vec3 vNormal;
in vec3 vRound;
in vec3 vSide;
in vec2 vUv;
in vec3 vPart;
out vec4 fragColor;
`)

const LEAF_CUTOFF = LEAF_CUT.toFixed(2)

/**
 * The leaves. They are lit on the crown's roundness more than on their own
 * quad's, darker the deeper in they hang, and through: against the sun a leaf is
 * brighter and yellower than with it. The alpha is the cut one texel soft, for
 * alpha to coverage where the target is multisampled.
 */
export const leafFrag = program({
  dialect:   '300',
  stage:     'fragment',
  precision: 'highp',
  chunks:    [
    treeIn,
    chunk('scenic/leafFrag:0', /* glsl */`uniform sampler2D uLeaves;
uniform vec3 uDark;
uniform vec3 uLit;
`),
    brdfChunk,
    noiseChunk,
    skyLookupChunk,
    shadowChunk,
    lightingChunk,
    chunk('scenic/leafFrag:1', /* glsl */`void main () {
  vec4 leaf = texture(uLeaves, vUv);
  float alpha = clamp((leaf.a - ${LEAF_CUTOFF}) / max(fwidth(leaf.a), 1e-3) + 0.5, 0.0, 1.0);
  if (alpha < 0.3) discard;
  vec3 v = normalize(uCamPos - vWorld);
  vec3 card = normalize(vNormal);
  vec3 side = normalize(vSide);
  vec2 fold = leaf.yz * 2.0 - 1.0;
  if (dot(card, v) < 0.0) card = -card;
  vec3 n = normalize(normalize(vRound + vec3(0.0, 0.15, 0.0)) + card * 0.55 + side * fold.x * 0.8 + cross(card, side) * fold.y * 0.8);

  float deep = smoothstep(0.35, 1.0, vPart.z);
  vec3 albedo = mix(uDark, uLit, clamp(leaf.r * 0.75 + vPart.y * 0.35 - 0.1, 0.0, 1.0));
  albedo *= 0.85 + 0.3 * vPart.x;
  // Autumn turns each tree its own way, rust, red or gold, and not all of it at once.
  float hue = fract(vPart.x * 7.31);
  vec3 turned = hue < 0.4 ? vec3(0.25, 0.085, 0.016) : hue < 0.7 ? vec3(0.2, 0.03, 0.014) : vec3(0.32, 0.21, 0.024);
  albedo = mix(albedo, turned * (0.45 + 0.8 * leaf.r), autumnAt() * smoothstep(0.0, 0.35, 0.95 - fract(vPart.y * 5.7)));
  albedo = mix(albedo, vec3(0.04, 0.03, 0.022) * (0.6 + 0.8 * leaf.r), deadAt());

  float ao = mix(0.3, 1.0, deep) * (0.7 + 0.3 * clamp(vRound.y + 0.6, 0.0, 1.0));
  float sh = shadowAt(vWorld, n, uSunDir);
  vec3 col = lightSurface(vWorld, n, albedo, 0.95, 0.0, ao, sh);
  // Through the leaf: what falls on its far side comes out green-gold.
  float behind = clamp(0.35 - dot(n, uSunDir) * 0.65, 0.0, 1.0);
  float toward = pow(max(dot(-v, uSunDir), 0.0), 6.0);
  vec3 through = albedo * vec3(1.35, 1.25, 0.45) * (1.0 - deadAt());
  col += through * sunRadiance() * (0.085 * behind + 0.07 * toward) * mix(0.15, 1.0, sh) * ao * uEnv.y;
  fragColor = vec4(applyFog(col, vWorld), alpha);
}
`),
  ],
})

/** The bark: plates between fissures that run up the limb, moss on the weather side of a trunk, char on the dead lap. */
export const barkFrag = program({
  dialect:   '300',
  stage:     'fragment',
  precision: 'highp',
  chunks:    [
    treeIn,
    brdfChunk,
    noiseChunk,
    skyLookupChunk,
    shadowChunk,
    lightingChunk,
    chunk('scenic/barkFrag', /* glsl */`void main () {
  vec3 n = normalize(vNormal);
  // Round the limb by its angle, so the pattern closes on itself.
  float a = vUv.x * 6.2831853;
  vec3 q = vec3(cos(a) * 2.6, vUv.y * 1.7, sin(a) * 2.6) + vPart.x * 31.0;
  float near = 1.0 - smoothstep(12.0, 60.0, length(vWorld - uCamPos));
  float plate = mix(0.5, vnoise3(q * vec3(2.4, 1.0, 2.4)) * 0.65 + vnoise3(q * vec3(6.0, 3.4, 6.0)) * 0.35, near);
  float crack = 1.0 - smoothstep(0.0, 0.16, abs(plate - 0.46));
  vec3 albedo = mix(vec3(0.085, 0.066, 0.048), vec3(0.17, 0.145, 0.115), plate) * (1.0 - 0.7 * crack * near);
  float moss = smoothstep(0.1, 0.8, n.x * 0.8 + 0.3) * smoothstep(4.0, 0.5, vUv.y) * smoothstep(0.35, 0.6, vnoise3(q * 0.8));
  albedo = mix(albedo, vec3(0.05, 0.075, 0.02), moss * 0.7);
  albedo = mix(albedo, vec3(0.02, 0.018, 0.016) * (0.6 + 0.8 * plate), deadAt());
  float sh = shadowAt(vWorld, n, uSunDir);
  // Under the crown there is less sky.
  float ao = mix(0.45, 1.0, clamp(1.6 - vPart.z, 0.0, 1.0) * 0.4 + 0.6 * deadAt());
  vec3 col = lightSurface(vWorld, n, albedo, 0.93, 0.0, ao, sh);
  fragColor = vec4(applyFog(col, vWorld), 1.0);
}
`),
  ],
})

/** The leaves' depth, for the sun: the same cut. */
export const leafDepthFrag = program({
  dialect:   '300',
  stage:     'fragment',
  precision: 'highp',
  chunks:    [
    chunk('scenic/leafDepthFrag', /* glsl */`in vec2 vUv;
uniform sampler2D uLeaves;
void main () {
  if (texture(uLeaves, vUv).a < ${LEAF_CUTOFF}) discard;
}
`),
  ],
})
