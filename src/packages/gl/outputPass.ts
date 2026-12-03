// The output pass: the last thing between a journey and the canvas.
//
// It samples the pipeline's finished picture (the film's result, or the scene
// itself when nothing needed to run) directly, at the picture's own resolution,
// and draws to the canvas at display resolution. Three ways to do it:
//
//   copy    the picture and the canvas are the same size and nothing is asked
//           of the tube: texel for texel, bit for bit (`?t=` frames are this)
//   upscale the picture is smaller than the canvas: Catmull-Rom through five
//           bilinear taps, then an RCAS-style sharpen (the cross of FSR 1's
//           final pass, limited so it cannot ring)
//   tube    the CRT treatment: barrel curvature, chromatic offset, aperture
//           mask, vignette, the VHS scrub the transport plays over it, the
//           signal going (tearing, ghosts, snow, the caption) and the display
//           grade, on top of the same upscale
//
// There is no back-buffer read: nothing upstream draws to the default
// framebuffer, so the pass never needs to copy it.

import { CONFIG } from '𑁦/config/config'
import { createGlProgram } from './program'
import type { GlProgram } from './program'
import { QUAD_UV_VS_300, createFullscreenQuad } from './quad'


const OUTPUT_FS = `#version 300 es
  precision highp float;

  uniform sampler2D uTex;

  /** The picture's size in texels, and the canvas's in pixels. */
  uniform vec2  uSize;
  uniform vec2  uRes;

  /** 0: copy texel for texel (picture and canvas are the same size). 1: upscale. 2: the tube. */
  uniform int   uMode;

  /** RCAS strength, 0 off. */
  uniform float uSharp;
  uniform float uTime;
  uniform float uCurve;
  uniform float uAberration;
  uniform float uScanline;
  uniform float uVignette;

  /** -1 rewinding, +1 fast-forwarding, 0 idle. Signs the tape motion. */
  uniform float uScrub;

  /** 0..1 — how much of the scrub treatment is mixed in. */
  uniform float uScrubMix;

  /** The reception failing. x: 0..1 level, y: 1 when an overlay is bound. */
  uniform vec2 uSignal;

  /** The wearing tape (𑁦/journey/tape). x snow, y tracking wobble, z head-switch strip, w dropouts. */
  uniform vec4  uTape;

  /** The tape's chroma bleed, sideways. */
  uniform float uBleed;

  /** The seam between programmes (𑁦/journey/seam). x progress, 0 when none; y shape: 0 void, 1 doorway, 2 horizon, 3 water; z the cue's fog. */
  uniform vec3  uSeam;

  /** The seam's colour, in display space. */
  uniform vec3  uSeamColour;

  /** The signal-loss caption, drawn on the CPU (𑁦/journey/signalOverlay). Unit 1. */
  uniform sampler2D uOverlay;

  /** The part of the caption texture in use, from its origin: the texture is kept at the largest caption so far. */
  uniform vec2 uOverlayUv;

  /**
   * The display grade: x brightness, y contrast — CSS's brightness() then
   * contrast(), applied here so the canvas never needs a CSS filter (which
   * costs a full-screen compositing pass per frame, at device resolution).
   */
  uniform vec2 uGrade;

  in vec2 vUv;
  out vec4 fragColor;

  float hash (vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  /**
   * The clock, quantised and wrapped, for anything that hashes on time.
   *
   * hash() takes sin() of a dot product, and a journey here can run for an hour.
   * Feed that clock in unwrapped and the argument runs past what a highp float
   * can carry, at which point sin() stops varying with it: the "noise" freezes
   * into a constant. A constant offset does not read as noise — it reads as the
   * picture being subtracted, and at signal-loss amplitudes it subtracts all of
   * it. Wrapping every 512 ticks is far longer than anyone will notice a repeat
   * over and short enough that the hash stays honest.
   */
  float tickAt (float rate) {
    return floor(fract(uTime * rate / 512.0) * 512.0);
  }


  /** Catmull-Rom through five bilinear taps (the corners are left out and the weights renormalised). */
  vec3 bicubic (vec2 uv) {
    vec2 pos = uv * uSize;
    vec2 c   = floor(pos - 0.5) + 0.5;
    vec2 f   = pos - c;
    vec2 w0  = f * (-0.5 + f * (1.0 - 0.5 * f));
    vec2 w1  = 1.0 + f * f * (-2.5 + 1.5 * f);
    vec2 w2  = f * (0.5 + f * (2.0 - 1.5 * f));
    vec2 w3  = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = w1 + w2;
    vec2 t0  = (c - 1.0) / uSize;
    vec2 t3  = (c + 2.0) / uSize;
    vec2 t12 = (c + w2 / w12) / uSize;
    float k0 = w12.x * w0.y;
    float k1 = w0.x * w12.y;
    float k2 = w12.x * w12.y;
    float k3 = w3.x * w12.y;
    float k4 = w12.x * w3.y;
    vec3 r = texture(uTex, vec2(t12.x, t0.y)).rgb * k0
      + texture(uTex, vec2(t0.x, t12.y)).rgb * k1
      + texture(uTex, vec2(t12.x, t12.y)).rgb * k2
      + texture(uTex, vec2(t3.x, t12.y)).rgb * k3
      + texture(uTex, vec2(t12.x, t3.y)).rgb * k4;
    return max(r / (k0 + k1 + k2 + k3 + k4), 0.0);
  }

  /** What RCAS (FSR 1) adds to the centre tap e: the cross's sharpening, limited so it cannot ring. */
  vec3 rcasDelta (vec2 uv, vec3 e) {
    vec2 px = 1.0 / uSize;
    vec3 b  = texture(uTex, uv + vec2(0.0, -px.y)).rgb;
    vec3 d  = texture(uTex, uv + vec2(-px.x, 0.0)).rgb;
    vec3 f  = texture(uTex, uv + vec2(px.x, 0.0)).rgb;
    vec3 h  = texture(uTex, uv + vec2(0.0, px.y)).rgb;
    vec3 mn4 = min(min(b, d), min(f, h));
    vec3 mx4 = max(max(b, d), max(f, h));
    vec3 hitMin = min(mn4, e) / (4.0 * mx4 + 1e-5);
    vec3 hitMax = (1.0 - max(mx4, e)) / (4.0 * mn4 - 4.0);
    vec3 lobeRgb = max(-hitMin, hitMax);
    float lobe = max(-0.1875, min(max(lobeRgb.r, max(lobeRgb.g, lobeRgb.b)), 0.0)) * uSharp;
    return ((lobe * (b + d + f + h) + e) / (4.0 * lobe + 1.0)) - e;
  }

  /** The picture at uv, split by the lens: red and blue sampled at +dir and -dir, sharpened by lift. */
  vec3 pic (vec2 uv, vec2 dir, vec3 lift) {
    return vec3(bicubic(uv + dir).r, bicubic(uv).g, bicubic(uv - dir).b) + lift;
  }

  void main () {
    if (uMode == 0) {
      fragColor = vec4(texelFetch(uTex, ivec2(gl_FragCoord.xy), 0).rgb, 1.0);
      return;
    }
    if (uMode == 1) {
      vec3 e = bicubic(vUv);
      fragColor = vec4(clamp(e + (uSharp > 0.0 ? rcasDelta(vUv, e) : vec3(0.0)), 0.0, 1.0), 1.0);
      return;
    }

    vec2 c = vUv * 2.0 - 1.0;

    // Barrel distortion. Squaring the radius keeps the centre of the picture
    // untouched and pushes the corners outward, which is the shape a real tube
    // has — a linear term would bow the middle too.
    c *= 1.0 + dot(c, c) * uCurve;

    float mix_ = uScrubMix;

    // --- tape transport ---------------------------------------------------
    // Everything below is inert at mix_ = 0, so the idle path pays for a few
    // multiplies rather than a branch.
    float roll = 0.0;
    float tear = 0.0;
    if (mix_ > 0.001) {
      // The head-switching band: one bright, torn strip crawling up or down
      // the frame depending on which way the tape is moving.
      float bandPos = fract(uTime * 0.9 * -uScrub);
      float band    = smoothstep(0.10, 0.0, abs(vUv.y - bandPos));

      // Per-scanline horizontal displacement, hash-gated so only some lines
      // tear — a uniform shift reads as a pan, not as damage.
      float line = floor(vUv.y * 120.0 + tickAt(90.0) * uScrub);
      float gate = step(0.62, hash(vec2(line, 3.0)));
      tear  = (hash(vec2(line, 11.0)) - 0.5) * gate * 0.09 * mix_;
      tear += band * (hash(vec2(line, 27.0)) - 0.5) * 0.16 * mix_;

      // Vertical roll — the picture never quite locks while it is moving.
      roll = (sin(uTime * 5.3) * 0.008 + band * 0.05) * mix_;
    }

    // --- the signal going -------------------------------------------------
    // Deliberately a different vocabulary from the tape above. That is a
    // transport *action* — something is being done to the picture on purpose,
    // and it travels in the direction of the shuttle. This is reception: nothing
    // is moving, there is simply less and less arriving.
    float sig = uSignal.x;
    if (sig > 0.001) {
      // Sync tearing. Finer lines than the tape's and hash-gated per frame
      // rather than per position, so lines drop out at random instead of
      // crawling — a weak signal loses individual lines, it does not shuttle.
      float sline = floor(vUv.y * 190.0);
      float sgate = step(0.90 - sig * 0.44, hash(vec2(sline, tickAt(24.0))));
      tear += (hash(vec2(sline, 61.0)) - 0.5) * sgate * (0.02 + sig * 0.11);

      // Vertical hold: a slow slip, and every so often it lets go of a whole
      // frame. The occasional total loss of lock is what says "weak" rather
      // than "noisy" — a picture that only ever wobbles reads as an effect.
      float slipT = tickAt(2.0);
      float slip  = step(0.88 - sig * 0.30, hash(vec2(slipT, 5.0)));
      roll += sig * 0.010 * sin(uTime * 1.7)
        + slip * sig * hash(vec2(slipT, 9.0)) * 0.7;
    }

    // --- the wearing tape: tracking and the foot of the frame ---------------
    float line240 = floor(vUv.y * 240.0);
    float strip   = 0.0;
    if (uTape.y > 0.001) {
      tear += (sin(vUv.y * 7.0 + uTime * 1.1) + 0.5 * sin(vUv.y * 23.0 - uTime * 2.3)) * 0.004 * uTape.y;
      tear += (hash(vec2(line240, tickAt(20.0))) - 0.5) * (1.0 - smoothstep(0.0, 0.10, vUv.y)) * 0.03 * uTape.y;
      roll += sin(uTime * 0.7) * 0.0015 * uTape.y;
    }
    if (uTape.z > 0.001) {
      strip = 1.0 - smoothstep(0.0, 0.012 + 0.05 * uTape.z, vUv.y);
      tear += (hash(vec2(line240, tickAt(30.0) + 3.0)) - 0.5) * strip * 0.14 * uTape.z;
    }

    // --- the seam ----------------------------------------------------------
    // The way out of a programme. A tear (horizon: from the top down; water:
    // from the bottom up) is a band rolling through the picture with the cue's
    // fog and snow behind it. A channel flip (void, doorway) rolls the picture,
    // blanks it, and bursts into snow; a doorway first collapses to a slit.
    float sp      = uSeam.x;
    float shape   = uSeam.y;
    float gone    = 0.0;
    float seamBand = 0.0;
    float blank   = 0.0;
    float burst   = 0.0;
    float flip    = 0.0;
    float squeeze = 1.0;
    if (sp > 0.0) {
      float sl  = floor(vUv.y * 140.0);
      float jit = hash(vec2(sl, tickAt(30.0)));
      if (shape > 1.5) {
        float up     = shape > 2.5 ? 1.0 : -1.0;
        float front  = up > 0.0 ? sp * 1.3 - 0.15 : 1.15 - sp * 1.3;
        float behind = up * (front - vUv.y);
        gone     = smoothstep(0.0, 0.04, behind);
        seamBand = smoothstep(0.16, 0.0, abs(behind));
        tear += (jit - 0.5) * 0.30 * seamBand + sin(behind * 60.0 + uTime * 9.0) * 0.025 * seamBand;
        roll += seamBand * 0.02 * sin(uTime * 13.0);
      }
      else {
        flip   = smoothstep(0.0, 0.5, sp);
        blank  = smoothstep(0.42, 0.55, sp) * (1.0 - smoothstep(0.72, 0.84, sp));
        burst  = smoothstep(0.66, 0.80, sp);
        roll  += flip * flip * 1.4;
        tear  += (jit - 0.5) * 0.08 * flip + smoothstep(0.8, 1.0, vUv.y) * flip * 0.12;
        if (shape > 0.5)
          squeeze = 1.0 - smoothstep(0.28, 0.52, sp) * 0.97;
      }
    }

    vec2 uv = c * 0.5 + 0.5;
    uv.x    = (uv.x - 0.5) / squeeze + 0.5;
    uv.x   += tear;
    uv.y    = fract(uv.y + roll);

    // Out-of-bounds after curvature is the bezel, not clamped edge pixels.
    vec2 edge = step(vec2(0.0), uv) * step(uv, vec2(1.0));
    float inside = edge.x * edge.y;

    // --- chromatic offset -------------------------------------------------
    // Radial rather than fixed: a lens separates wavelengths more the further
    // from the axis you look, so the fringe belongs in the corners.
    float ab = uAberration * (1.0 + mix_ * 3.0 + flip * 6.0 + seamBand * 4.0);
    vec2  dir = c * (dot(c, c) + 0.05) * ab + vec2(uBleed * 0.006, 0.0);

    vec3 e    = bicubic(uv);
    vec3 lift = uSharp > 0.0 ? rcasDelta(uv, e) : vec3(0.0);
    vec3 col  = pic(uv, dir, lift);

    if (sig > 0.001) {
      // Multipath: a second, later, weaker copy of the picture offset to the
      // right. Taken as a max rather than a sum so the ghost sits *behind* the
      // image instead of doubling its brightness.
      vec2 gh = vec2(0.006 + sig * 0.022, 0.0);
      vec3 ghost = pic(uv + gh, dir, lift);
      col = mix(col, max(col, ghost * 0.82), sig * 0.55);

      // Chroma first, then level. The colour burst is the first thing a weak
      // signal loses, which is why a failing picture goes grey before it goes
      // dark rather than the other way round.
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(luma), sig * 0.78);
      col *= 1.0 - sig * 0.46;
    }

    // The caption, sampled at the same warped uv and through the same chromatic
    // offset as the picture — that is the whole reason it is composited here and
    // not in DOM. It goes in *after* the level collapse above, because a warning
    // is generated at the receiver rather than transmitted: the tube distorts it,
    // the failing signal does not dim it, and it stays readable at the floor.
    if (uSignal.y > 0.5) {
      // Curved and fringed exactly like the picture, but taking only a third of
      // the tearing and none of the lost lock. At full amplitude the words stop
      // being words, which loses the one thing an overlay is for — and a warning
      // caption is generated at the receiver, so it has no reason to carry the
      // transmission's every fault.
      vec2 ouv = c * 0.5 + 0.5;
      ouv.x += tear * 0.22;
      ouv.y  = fract(ouv.y + roll * 0.30);

      vec4 og = texture(uOverlay, ouv * uOverlayUv);
      vec3 oc = vec3(
        texture(uOverlay, (ouv + dir) * uOverlayUv).r,
        og.g,
        texture(uOverlay, (ouv - dir) * uOverlayUv).b
      );
      col = mix(col, oc, og.a);
    }

    // --- tape damage ------------------------------------------------------
    if (mix_ > 0.001) {
      float bandPos = fract(uTime * 0.9 * -uScrub);
      float band    = smoothstep(0.10, 0.0, abs(uv.y - bandPos));

      // Luminance crush toward monochrome: a VHS in shuttle has no colour
      // burst to lock onto, so the chroma is the first thing to go.
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(luma), mix_ * 0.55);
      col = mix(col, vec3(luma * 1.35 + 0.06), band * mix_);

      // Dropout speckle, dense inside the head-switching band.
      float snow = hash(vUv * uRes * 0.5 + tickAt(60.0));
      col += (snow - 0.5) * (0.10 + band * 0.55) * mix_;
    }

    // --- the wearing tape: what the head loses ------------------------------
    if (uTape.w > 0.001) {
      // Dropouts: a short white dash lost from a line.
      float gate = step(1.0 - 0.02 * uTape.w, hash(vec2(line240, tickAt(15.0))));
      float x0   = hash(vec2(line240, 77.0));
      float len  = 0.03 + 0.12 * hash(vec2(line240, 91.0));
      col = mix(col, vec3(0.85), gate * step(x0, vUv.x) * step(vUv.x, x0 + len) * 0.8);
    }
    if (uTape.x > 0.001) {
      float lum  = dot(col, vec3(0.299, 0.587, 0.114));
      float snow = hash(vUv * uRes * 0.6 + tickAt(30.0) * 5.0);
      col += (snow - 0.5) * uTape.x * (0.03 + lum * 0.5);
    }
    if (strip > 0.0)
      col += (hash(vUv * uRes * 0.5 + tickAt(60.0)) - 0.25) * strip * 0.5 * uTape.z;

    // --- the seam: colour, fog and snow --------------------------------------
    if (sp > 0.0) {
      float n    = hash(vUv * uRes * 0.7 + tickAt(30.0) * 7.0);
      float lum  = dot(col, vec3(0.299, 0.587, 0.114));
      vec3  fogc = uSeamColour * (0.35 + 0.65 * uSeam.z);
      if (shape > 1.5) {
        col  = mix(col, vec3(lum), seamBand * 0.5);
        col  = mix(col, fogc, gone * (0.4 + 0.6 * uSeam.z));
        col += (n - 0.5) * (seamBand * 0.5 + gone * 0.45) + seamBand * 0.12 * uSeamColour;
      }
      else {
        col  = mix(col, vec3(lum), flip * 0.6);
        col  = mix(col, shape > 0.5 ? vec3(0.0) : fogc, blank);
        col += (n - 0.5) * (flip * 0.12 + burst * 0.6);
        col *= 1.0 - burst * 0.25 * (0.5 + 0.5 * sin(vUv.y * 14.0 + uTime * 30.0));
      }
      // The swap is covered: by the end there is only snow in the cue's fog.
      col = mix(col, fogc * 0.45 + vec3(n) * 0.5, smoothstep(0.86, 1.0, sp));
    }

    if (sig > 0.001) {
      // Snow. Last, so it lands on the caption too — it is in front of the
      // picture, not behind it.
      //
      // Scaled by local brightness rather than added flat. Several of these
      // journeys end somewhere very dark, and a flat offset on a picture whose
      // mean is a few percent does not sit *on* the image, it replaces it: the
      // switchback's shaft went to pure static with the journey still running
      // underneath. A small floor keeps the black areas from being clean.
      float lum  = dot(col, vec3(0.299, 0.587, 0.114));
      float snow = hash(vUv * uRes * 0.7 + tickAt(30.0) * 13.0);
      col += (snow - 0.5) * sig * (0.045 + lum * 0.85);
    }

    // --- tube treatment ---------------------------------------------------
    float scan = 1.0 - uScanline * (0.5 + 0.5 * sin(uv.y * uRes.y * 3.14159));
    col *= scan;

    // Aperture grille: a soft three-phase stripe across x. Kept shallow —
    // at full strength it eats a third of the brightness.
    float slot = 0.94 + 0.06 * sin(vUv.x * uRes.x * 2.0943951);
    col *= mix(1.0, slot, uScanline * 3.0);

    float v = 1.0 - dot(c, c) * uVignette;
    col *= clamp(v, 0.0, 1.0);

    // The doorway's slit of light, which the picture collapsed into.
    vec3 glow = vec3(0.0);
    if (sp > 0.0 && shape > 0.5 && shape < 1.5)
      glow = uSeamColour * 1.4 * exp(-abs(c.x) * 45.0) * smoothstep(0.28, 0.5, sp) * (1.0 - smoothstep(0.62, 0.74, sp)) * (1.0 - smoothstep(0.7, 1.0, abs(c.y)));

    col  = ((col * inside + glow) * uGrade.x - 0.5) * uGrade.y + 0.5;
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`

const NO_TAPE: TapeLook = { noise: 0, wobble: 0, bleed: 0, headSwitch: 0, dropouts: 0 }
const NO_SEAM: SeamDraw = { progress: 0, shape: 0, colour: [ 0, 0, 0 ], fog: 0 }

export interface CrtDrawOptions {
  time:       number;
  curve:      number;
  aberration: number;
  scanline:   number;
  vignette:   number;

  /** -1 rewind, 0 idle, +1 fast-forward. */
  scrub:    number;
  scrubMix: number;

  /** 0..1 how far the reception has failed. See 𑁦/journey/signalLoss. */
  signal: number;

  /** Display brightness and contrast, CSS filter semantics. Default 1, 1. */
  brightness?: number;
  contrast?:   number;

  /** The wearing tape's parameters (the broadcast's; absent: a fresh tape). */
  tape?: TapeLook;

  /** The seam between two programmes, while there is one. */
  seam?: SeamDraw | null;
}

/** The CRT's idle tape parameters, fresh at 0 (𑁦/journey/tape). */
export interface TapeLook {
  noise:      number;
  wobble:     number;
  bleed:      number;
  headSwitch: number;
  dropouts:   number;
}

/** A seam in progress: how far, which shape (0 void, 1 doorway, 2 horizon, 3 water), the colour in display space, the fog. */
export interface SeamDraw {
  progress: number;
  shape:    number;
  colour:   readonly [ number, number, number ];
  fog:      number;
}


/** The picture the pass puts on the canvas. */
interface OutputInput {
  tex:    WebGLTexture;
  width:  number;
  height: number;
}

export interface OutputPass {

  /**
   * Upload the signal-loss caption, or clear it with null. The overlay only
   * redraws a few times a second (𑁦/journey/signalOverlay), so callers should
   * only call this when it reports that it changed.
   */
  setOverlay(source: HTMLCanvasElement | null): void;

  /** Draw `input` to the canvas: with the tube's treatment, or without (null). */
  draw(input: OutputInput, options: CrtDrawOptions | null): void;
  dispose(): void;
}

/** The wearing tape and the seam, which only the broadcast sets: a fresh tape and no seam otherwise. */
function setBroadcastUniforms (prog: GlProgram, o: CrtDrawOptions): void {
  const tape = o.tape ?? NO_TAPE
  const seam = o.seam ?? NO_SEAM
  prog.uniform4f('uTape', tape.noise, tape.wobble, tape.headSwitch, tape.dropouts)
  prog.uniform1f('uBleed', tape.bleed)
  prog.uniform3f('uSeam', seam.progress, seam.shape, seam.fog)
  prog.uniform3f('uSeamColour', seam.colour[0], seam.colour[1], seam.colour[2])
}

function overlayTexture (gl: WebGL2RenderingContext): WebGLTexture {
  const tex = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return tex
}

/**
 * Build the output pass for a context. Null if it cannot compile: with nothing
 * to present the image, the journey cannot run.
 */
export function createOutputPass (gl: WebGL2RenderingContext): OutputPass | null {
  const prog = createGlProgram(gl, QUAD_UV_VS_300, OUTPUT_FS, 'outputPass')
  if (!prog)
    return null

  const quad = createFullscreenQuad(gl)

  // The caption's texture, uploaded from a 2D canvas: RGBA, because the alpha
  // is what says where the caption is not. It is allocated at the largest
  // caption seen and only ever grows (the canvas follows the output's size, so
  // the bound is the output's largest, not a fixed number); every other update
  // is a texSubImage2D into it, and the shader reads the part in use.
  const overlayTex = overlayTexture(gl)
  let hasOverlay = false
  let capacity   = [ 0, 0 ]
  const overlayUv  = [ 0, 0 ]

  return {
    setOverlay (source) {
      if (!source || source.width <= 0 || source.height <= 0) {
        hasOverlay = false
        return
      }

      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, overlayTex)

      if (source.width > capacity[0] || source.height > capacity[1]) {
        capacity = [ Math.max(capacity[0], source.width), Math.max(capacity[1], source.height) ]
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, capacity[0], capacity[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      }
      // A canvas is top-down and a GL texture is bottom-up.
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      gl.activeTexture(gl.TEXTURE0)
      overlayUv[0] = source.width / capacity[0]
      overlayUv[1] = source.height / capacity[1]
      hasOverlay   = true
    },

    draw (input, o) {
      const canvas = gl.canvas as HTMLCanvasElement
      const w      = canvas.width
      const h      = canvas.height
      if (w <= 0 || h <= 0)
        return

      const same = input.width === w && input.height === h

      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, w, h)
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.BLEND)
      gl.disable(gl.CULL_FACE)
      gl.colorMask(true, true, true, true)

      prog.use()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, input.tex)
      prog.uniform1i('uTex', 0)
      prog.uniform2f('uSize', input.width, input.height)
      prog.uniform2f('uRes', w, h)
      prog.uniform1i('uMode', o ? 2 : same ? 0 : 1)
      prog.uniform1f('uSharp', same ? 0 : 2 ** -CONFIG.pipeline.sharpenStops)

      if (o) {
        prog.uniform1f('uTime', o.time)
        prog.uniform1f('uCurve', o.curve)
        prog.uniform1f('uAberration', o.aberration)
        prog.uniform1f('uScanline', o.scanline)
        prog.uniform1f('uVignette', o.vignette)
        prog.uniform1f('uScrub', o.scrub)
        prog.uniform1f('uScrubMix', o.scrubMix)
        prog.uniform2f('uGrade', o.brightness ?? 1, o.contrast ?? 1)

        setBroadcastUniforms(prog, o)

        const showOverlay = hasOverlay && o.signal > 0.001
        prog.uniform2f('uSignal', o.signal, showOverlay ? 1 : 0)
        prog.uniform1i('uOverlay', 1)
        prog.uniform2f('uOverlayUv', overlayUv[0], overlayUv[1])
        if (showOverlay) {
          gl.activeTexture(gl.TEXTURE1)
          gl.bindTexture(gl.TEXTURE_2D, overlayTex)
          gl.activeTexture(gl.TEXTURE0)
        }
      }

      quad.draw()
    },

    dispose () {
      quad.dispose()
      gl.deleteTexture(overlayTex)
      prog.dispose()
    },
  }
}
