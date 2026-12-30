// THE VEILBREAK: one raymarch of a city that is being taken.
//
// A single pass on 𐕣/gl/shaderQuad, driven by createVeilbreakSimulation
// (kinematics.ts). Written as GLSL ES 1.00 and converted to 3.00 by es300:
// constant loop bounds, no switch, no dynamic indexing.
//
// The shader owns geometry and light. Where the walk is, which lap, how far the
// rot, the tide and the collapse have got, the air's colour and the camera all
// arrive as uniforms (uniforms.ts), so there is no table here to keep in step
// with the simulation.
//
//   glsl/foundation  the frame, the lap and its bands, noise, the light through the veil
//   glsl/goo         the black: where it has taken a surface, how thick, and how it is drawn
//   glsl/twitch      when the picture twitches: the scene's and the glitch pass's one formula
//   glsl/eye         how long the lens is: the scene's and the wet pass's one formula
//   glsl/cliff       where the ground let go: the wall, the shelf and its fall, the gap, what comes up
//   glsl/breach      the floor a bolt breaks: the hole, and the piece that went
//   glsl/chute       the way down into the brood hall: the heap, the berm, the chute through it
//   glsl/graves      the garden's stones: what they are cut to, and what is cut in them
//   glsl/city        six chapters of architecture and the gates between them
//   glsl/vermin      what crawls the brood hall, and its skin
//   glsl/threads     what hangs and what has grown: drips, and the fungus that was webs
//   glsl/creature    what the brood is made of: a stalk, a limb, a coil, a slug, a watcher, one of the standing
//   glsl/brood       what has come through, chapter by chapter
//   glsl/dispatch    the map: one chapter per sample, and the normal, occlusion and shadow
//   glsl/sky         the air, the veil, the black tide
//   glsl/storm       the arcs: what is charged goes to ground
//   glsl/surface     how a surface gives light back: the lobe, the relief, the room behind a window
//   glsl/stone       laid stone, and what has cracked
//   glsl/light       the strips, a surface
//   glsl/air         the shafts, the haze, the ash
//   glsl/grubs       what is on the tide at the end
//   glsl/far         the far city, the sea's own
//   glsl/whale       what swims over the city, and is not there
//   glsl/rip         the sky over the white city, and its tearing, and what comes through
//   glsl/utopia      the static the city goes to, and the white city on its needle (finale.ts)
//
// What costs: the march (RM_STEPS, cut by the quality ladder; near a surface
// the black has taken, the swollen distance closes on it more slowly), seven
// map taps to shade a hit, and the shadow toward the tears (heavy only, and
// only where a tear lights the point). The shafts are closed forms, a cell of the veil at
// a time along the ray (SHAFT_CELLS), and no map at all.

import { cameraRay } from '𐕣/glsl/camera'
import { chunk } from '𐕣/glsl/chunk'
import { WJH_EVALS } from '𐕣/glsl/evals'
import { march } from '𐕣/glsl/march'
import { builds } from '𐕣/glsl/program'
import { breachGlsl } from './glsl/breach'
import { airGlsl } from './glsl/air'
import { broodGlsl } from './glsl/brood'
import { chuteGlsl } from './glsl/chute'
import { cityGlsl } from './glsl/city'
import { cliffGlsl } from './glsl/cliff'
import { creatureGlsl } from './glsl/creature'
import { eyeGlsl } from './glsl/eye'
import { dispatchGlsl } from './glsl/dispatch'
import { farGlsl } from './glsl/far'
import { foundationGlsl } from './glsl/foundation'
import { gooGlsl } from './glsl/goo'
import { gravesGlsl } from './glsl/graves'
import { grubsGlsl } from './glsl/grubs'
import { lightGlsl } from './glsl/light'
import { ripGlsl } from './glsl/rip'
import { skyGlsl } from './glsl/sky'
import { stoneGlsl } from './glsl/stone'
import { stormGlsl } from './glsl/storm'
import { surfaceGlsl } from './glsl/surface'
import { threadsGlsl } from './glsl/threads'
import { twitchGlsl } from './glsl/twitch'
import { utopiaGlsl } from './glsl/utopia'
import { verminGlsl } from './glsl/vermin'
import { whaleGlsl } from './glsl/whale'
import { VEILBREAK_UNIFORMS } from './uniforms'


const SCENE = chunk('veilbreak/scene', /* glsl */`
  // What is past the march along a ray: the tide out to the horizon, the veil
  // over it, each already in its own air.
  // What the tide gives back is seen through the same air and behind the same far things (gWet).
  vec3 beyond (vec3 ro, vec3 rd, float tSea) {
    gFar = 1e5;
    gWet = 0.0;
    vec3 col = tSea < 1e4 ? mix(airAt(rd), seaAt(ro, rd, tSea), exp(-tSea * uAir.a)) : veilSeen(ro, rd);
    gWet    *= exp(-tSea * uAir.a);
    vec4 f   = farSide(ro, rd, 260.0, 1.0);
    col      = mix(col, f.rgb, f.a);
    gWet    *= 1.0 - f.a;
    f        = farSide(ro, rd, 150.0, 2.0);
    col      = mix(col, f.rgb, f.a);
    gWet    *= 1.0 - f.a;
    f        = serpents(ro, rd);
    gWet    *= 1.0 - f.a;
    return mix(col, f.rgb, f.a);
  }

  void main () {
    gT = mod(iTime, 3600.0);
    // The lens' own picture: the ash is drawn in it, whatever becomes of the view.
    vec2 uv0 = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
    vec2 uv  = uv0;

    // Whether the picture twitches this frame, and how hard: what moves by it asks gJump.
    gJump = twitchAt(gT, uLost);

    // The picture loses its way (uLost), and at the end comes apart (uEnd.x).
    // On some of the twitches it is the wrong way round, and late on the wrong
    // way up, or lit in another place's colours (gSwap); it swims, more every
    // lap; the lens will not hold its length; and once the walk has stopped,
    // the picture is cut across into bands that each look their own way.
    float lost = uLost * uLost;
    float undo = uEnd.x * uEnd.x;
    gSwap = 0.0;
    if (gJump > 0.0) {
      if (fract(gTwitch * 17.3) < 0.55 * uLost - 0.08) uv.x = -uv.x;
      if (fract(gTwitch * 23.9) < 0.45 * uLost - 0.22) uv.y = -uv.y;
      if (fract(gTwitch * 31.7) < 0.2 + 0.5 * uLost) gSwap = 2.0;
    }

    // The white city (utopia.ts): its own place, its own camera on the terrace,
    // and a clean picture, but for the twitches that come back with the mosh.
    if (uFinale.z > UTOPIA_AT) {
      gPx = 1.0 / (0.9 * iResolution.y);
      float uyaw = uLook.x + uPointer.x * 0.5;
      float upit = uLook.y + uPointer.y * 0.3;
      ${cameraRay({ yaw: 'uyaw', pitch: 'upit', roll: 'uLook.z', focal: '0.9', fwd: 'uf', rgt: 'ur', up: 'uu', rd: 'urd', indent: 6 })}
      vec3 white = utopia(vec3(uEye.x, TERRACE + uEye.y, TERRACE_R - BACK), urd);
      if (uEncode > 0.5) white = postEncode(white);
      gl_FragColor = vec4(white, 1.0);
      return;
    }

    // It swims in spells, a few seconds of it now and then, and never much: a
    // picture that wavers all the time is a picture that shakes.
    float spell = smoothstep(0.35, 0.95, 0.5 + 0.5 * sin(gT * 0.13 + 1.3));
    float swim  = 0.012 * lost * spell + 0.11 * undo;
    uv += swim * vec2(sin(uv.y * 3.1 + gT * 0.43) + 0.5 * sin(uv.y * 7.3 - gT * 0.71), sin(uv.x * 2.7 - gT * 0.37) + 0.5 * sin(uv.x * 6.1 + gT * 0.59));
    float focal = lensFocal(lost, undo);
    gPx = 1.0 / (focal * iResolution.y);
    float band  = floor((uv0.y + 0.5 + 0.08 * sin(gT * 0.31)) * (5.0 + 9.0 * uEnd.x));
    float askew = undo * (hash11(band * 3.7 + 11.0 * floor(gT * 0.8)) - 0.5);

    // The eye. Which lap it is on is the laps walked less the way round this
    // one: a whole number, however the two were rounded.
    float lap = floor(uTrack.w - uTrack.x / LAP + 0.5);
    vec3  ro  = vec3(uEye.x, uEye.y, lap * LAP + uTrack.x);
    gRo       = ro;
    gCamZ     = lapZ(uTrack.x);

    float yaw   = uLook.x + uPointer.x * 0.5 + 0.9 * askew;
    float pitch = uLook.y + uPointer.y * 0.3 + 0.25 * askew;
    float roll  = uLook.z;
    ${cameraRay({ yaw: 'yaw', pitch: 'pitch', roll: 'roll', focal: 'focal', indent: 4 })}
    // What has woken hides from the camera through the second lap, and by the end of the third does not.
    gFwd = fwd;
    gShy = 1.0 - smoothstep(0.62, 0.84, uRot.x);
    arcsNow();
    // What a pool gives back of the city is the wet pass's (wet.ts), which
    // finds it in the picture: not on a frame that is the wrong way round or
    // cut into bands, nor without heavy effects or a float picture to find it in.
    gSsr   = uHeavy > 0.5 && uEncode < 0.5 && gJump <= 0.0 && uEnd.x <= 0.0 ? 1.0 : 0.0;
    gWet   = 0.0;
    gPlane = 0.0;

    // The tide is a plane, and not in the map: a ray that reaches it stops there.
    float tide = uRot.y;
    float tSea = rd.y < -1e-4 && ro.y > tide ? (tide - ro.y) / rd.y : 1e5;
    float tFar = min(T_MAX, tSea);

    float t   = 0.05;
    float d   = 0.0;
    bool  hit = false;
    ${march({ map: 'mapScene', steps: 'RM_STEPS', lod: 'lodSteps(float(RM_STEPS))', p: 'p', field: { declared: true }, eps: '0.0014 * t + 0.0012', hit: 'hit = true;', step: 'd * 0.92', tMax: 'tFar', indent: 4 })}
    // Out of steps and close to something: it was crawling along it, and that is what is seen.
    if (!hit && t < tFar && d < 0.02 * t + 0.05) hit = true;

    vec3  col;
    float reach;
    if (hit) {
      vec3  p   = ro + rd * t;
      float mat = gMat;
      vec2  tag = gTag;
      float liv = gLive;
      vec4  cut = gCut;
      vec3  n   = calcNormal(p, t);
      // A ray out of steps can stop where the field is flat, and a flat field has no normal: it faces the eye.
      if (!(dot(n, n) > 0.5)) n = -rd;
      col   = shade(p, rd, n, t, mat, tag, liv, cut);
      // What reaches up into the veil goes into it, as what stands far off does (far.ts): no line where it ends.
      if (p.y > VEIL_Y - 30.0) col = mix(veilSeen(ro, rd), col, veilMelt(vec2(p.x + p.z, p.y)));
      col   = mix(airAt(rd), col, exp(-t * uAir.a));
      // The last of the march's reach gives way to what is past it: nothing arrives at the far plane.
      float gone = smoothstep(0.7 * T_MAX, T_MAX, t);
      float wet  = gWet;
      if (gone > 0.0) col = mix(col, beyond(ro, rd, tSea), gone);
      reach  = t;
      gWet   = wet * exp(-t * uAir.a) * (1.0 - gone);
      gPlane = 0.0;
    }
    else {
      col   = beyond(ro, rd, tSea);
      reach = min(tSea, gFar);
    }
    // What swims over the city, in front of whatever is further off than it is.
    col = whales(col, ro, rd, reach);
    col += arcs(ro, rd, reach);
    float seen = reach;
    col = attendant(col, ro, rd, reach);
    if (reach < seen - 0.01) gWet = 0.0;

    // The air between, as far as the nearest thing seen: the shafts, the strips' haze, the ash.
    col += shafts(ro, rd, min(reach, SHAFT_REACH));
    reach = min(reach, T_MAX);
    col  += stripHaze(ro, rd, reach) + clutchHaze(ro, rd, reach);
    // The dust of what has just broken, in front of all of it.
    col   = dustOver(col, ro, rd, reach);
    col += ash(uv0);

    // At the end the static comes up out of the tide over all of it, and goes white.
    col = snowOver(col, ro, rd, reach);

    if (uEncode > 0.5) col = postEncode(col);
    // For the wet pass: how much still water gives back, halved, and a half
    // more for the tide (less than nought for a pool under the concourse's
    // roof, where it lies calmer), or else one more than how far off what is
    // seen is.
    float wet = sign(gWet) * (0.5 * min(abs(gWet), 0.99) + 0.5 * gPlane);
    gl_FragColor = vec4(col, abs(gWet) > 1e-3 ? wet : 1.0 + min(reach, 4000.0));
  }
`)

const CHUNKS = [
  WJH_EVALS,
  chunk('veilbreak/foundation', foundationGlsl),
  chunk('veilbreak/twitch', twitchGlsl),
  chunk('veilbreak/eye', eyeGlsl),
  chunk('veilbreak/goo', gooGlsl),
  chunk('veilbreak/cliff', cliffGlsl),
  chunk('veilbreak/breach', breachGlsl),
  chunk('veilbreak/chute', chuteGlsl),
  chunk('veilbreak/graves', gravesGlsl),
  chunk('veilbreak/city', cityGlsl),
  chunk('veilbreak/vermin', verminGlsl),
  chunk('veilbreak/threads', threadsGlsl),
  chunk('veilbreak/creature', creatureGlsl),
  chunk('veilbreak/brood', broodGlsl),
  chunk('veilbreak/dispatch', dispatchGlsl),
  chunk('veilbreak/sky', skyGlsl),
  chunk('veilbreak/storm', stormGlsl),
  chunk('veilbreak/surface', surfaceGlsl),
  chunk('veilbreak/stone', stoneGlsl),
  chunk('veilbreak/light', lightGlsl),
  chunk('veilbreak/air', airGlsl),
  chunk('veilbreak/grubs', grubsGlsl),
  chunk('veilbreak/far', farGlsl),
  chunk('veilbreak/whale', whaleGlsl),
  chunk('veilbreak/rip', ripGlsl),
  chunk('veilbreak/utopia', utopiaGlsl),
  SCENE,
]

// Heaviest first: the full build, then the light one a phone or a tier 0 GPU
// starts at. The light build marches 64 steps for 96, takes the normal in a
// loop and two occlusion taps for three, has no shadow toward the tears, two
// octaves of noise, and shafts out to 260 m for 420.
const FULL = [
  [ 'RM_STEPS', 96 ],
  [ 'AO_TAPS', 3 ],
  [ 'FBM_OCTAVES', 3 ],
  [ 'SHADOW_STEPS', 12 ],
  [ 'SHAFT_CELLS', 9 ],
  [ 'SHAFT_REACH', '420.0' ],
  [ 'ASH_LAYERS', 6 ],
  [ 'U_STEPS', 110 ],
  [ 'U_SHADOW', 18 ],
] as const

const LITE = [
  [ 'RM_STEPS', 64 ],
  [ 'AO_TAPS', 2 ],
  [ 'FBM_OCTAVES', 2 ],
  [ 'SHADOW_STEPS', 0 ],
  [ 'SHAFT_CELLS', 6 ],
  [ 'SHAFT_REACH', '260.0' ],
  [ 'ASH_LAYERS', 3 ],
  [ 'U_STEPS', 72 ],
  [ 'U_SHADOW', 0 ],
  [ 'LITE' ],
] as const

export const VEILBREAK_BUILDS = builds({ dialect: '300', stage: 'fragment', precision: 'highp', uniforms: VEILBREAK_UNIFORMS, chunks: CHUNKS }, [ FULL, LITE ])

// perf: one draw a frame (the full-screen quad into the scene target), no
// texture, no buffer but the quad's; nineteen uniforms from the simulation and
// the engine's six. The fragment cost is the march: 21 to 50 map evaluations a
// pixel in the mean over the whole walk (41 over all of it; p95 26 to 95; at
// most 115, which is 96 + 4 + 3 + 12), and 17 to 42 on the light build (at
// most 70), which does not swell the city with the black. The white city at
// the end is a march of its own in place of all of it: 51 to 52 in the mean,
// at most 135 (110 + 4 + 3 + 18; 78 on the light build). Everything past the
// march is a closed form. `wjh probe veilbreak --evals` counts it.
