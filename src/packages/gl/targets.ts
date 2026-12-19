// Off-screen targets: colour formats, textures, framebuffers and MSAA.
//
// Every renderer here used to allocate these by hand, each with its own idea of
// the fallback when half-float targets are missing. The policy lives here now:
// RGBA16F where EXT_color_buffer_float exists, RGBA8 everywhere else, and MSAA
// clamped to what the device reports for the chosen format.


export interface ColorFormat {
  internal: number;
  format:   number;
  type:     number;

  /** True when this is a half-float format (values above 1 survive). */
  hdr: boolean;
}

interface TextureOptions {
  filter?: number;
  wrap?:   number;

  /** Allocate the full mip chain (texStorage2D) so generateMipmap can fill it. */
  mips?: boolean;
}

export interface RenderTarget {
  readonly fbo: WebGLFramebuffer;
  readonly tex: WebGLTexture;

  /** The depth attachment as a texture, when asked for with `depthTexture`. */
  readonly depthTex: WebGLTexture | null;
  readonly width:    number;
  readonly height:   number;

  /** Bind for drawing and set the viewport to its corner `w` × `h` (all of it by default). */
  bind(w?: number, h?: number): void;
  dispose(): void;
}

export interface RenderTargetOptions extends TextureOptions {

  /** Attach a 24-bit depth renderbuffer (WebGL 2) / 16-bit (WebGL 1). */
  depth?: boolean;

  /** Attach the depth as a sampleable DEPTH_COMPONENT24 texture instead of a renderbuffer. */
  depthTexture?: boolean;
}

export interface MsaaTarget {
  readonly fbo:     WebGLFramebuffer;
  readonly samples: number;
  readonly width:   number;
  readonly height:  number;
  bind(w?: number, h?: number): void;

  /** Resolve the corner `w` × `h` (all of it by default) into the same corner of `target` by blit. */
  resolveTo(target: RenderTarget, w?: number, h?: number): void;
  dispose(): void;
}

/** Plain 8-bit RGBA: renderable and filterable everywhere. */
export function rgba8 (gl: WebGL2RenderingContext): ColorFormat {
  return {
    internal: gl.RGBA8,
    format:   gl.RGBA,
    type:     gl.UNSIGNED_BYTE,
    hdr:      false,
  }
}

/**
 * The best colour format a scene can render into: RGBA16F where the context
 * can render to it, RGBA8 otherwise. Callers check `hdr` to decide whether to
 * encode (Reinhard) values above one into the 8-bit fallback.
 */
export function sceneFormat (gl: WebGL2RenderingContext, preferHdr = true): ColorFormat {
  if (preferHdr && gl.getExtension('EXT_color_buffer_float')) {
    gl.getExtension('OES_texture_float_linear')
    return { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT, hdr: true }
  }
  return rgba8(gl)
}

/** How many mip levels a w × h texture has. */
function mipLevels (w: number, h: number): number {
  return Math.floor(Math.log2(Math.max(w, h))) + 1
}

/** An empty 2D texture of `fmt`, with sampling state set. */
function createTexture (gl: WebGL2RenderingContext, w: number, h: number, fmt: ColorFormat, opts: TextureOptions = {}): WebGLTexture {
  const tex    = gl.createTexture()!
  const filter = opts.filter ?? gl.LINEAR
  const wrap   = opts.wrap ?? gl.CLAMP_TO_EDGE
  gl.bindTexture(gl.TEXTURE_2D, tex)
  if (opts.mips) {
    gl.texStorage2D(gl.TEXTURE_2D, mipLevels(w, h), fmt.internal, w, h)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  }
  else {
    gl.texImage2D(gl.TEXTURE_2D, 0, fmt.internal, w, h, 0, fmt.format, fmt.type, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
  return tex
}

/** A texture-backed framebuffer of `fmt`. */
export function createRenderTarget (
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  fmt: ColorFormat,
  opts: RenderTargetOptions = {},
): RenderTarget {
  const tex = createTexture(gl, width, height, fmt, opts)
  const fbo = gl.createFramebuffer()!
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)

  let depth: WebGLRenderbuffer | null = null
  let depthTex: WebGLTexture | null   = null
  if (opts.depthTexture) {
    depthTex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, depthTex)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, width, height)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0)
  }
  else if (opts.depth) {
    depth = gl.createRenderbuffer()
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth)
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth)
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)

  return {
    fbo,
    tex,
    depthTex,
    width,
    height,
    bind (w = width, h = height) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
      gl.viewport(0, 0, w, h)
    },
    dispose () {
      gl.deleteFramebuffer(fbo)
      gl.deleteTexture(tex)
      if (depthTex)
        gl.deleteTexture(depthTex)
      if (depth)
        gl.deleteRenderbuffer(depth)
    },
  }
}

/** The most MSAA samples `fmt` supports as a renderbuffer on this device. */
export function maxSamples (gl: WebGL2RenderingContext, fmt: ColorFormat): number {
  if (fmt.hdr) {
    const s = gl.getInternalformatParameter(gl.RENDERBUFFER, fmt.internal, gl.SAMPLES) as Int32Array | null
    return s && s.length ? Math.max(0, ...Array.from(s)) : 0
  }
  return gl.getParameter(gl.MAX_SAMPLES) as number
}

/** A multisampled colour (+ depth) renderbuffer target. */
export function createMsaaTarget (
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  fmt: ColorFormat,
  samples: number,
  depth = true,
): MsaaTarget {
  const color = gl.createRenderbuffer()
  gl.bindRenderbuffer(gl.RENDERBUFFER, color)
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt.internal, width, height)

  let depthRb: WebGLRenderbuffer | null = null
  if (depth) {
    depthRb = gl.createRenderbuffer()
    gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb)
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, width, height)
  }

  const fbo = gl.createFramebuffer()!
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color)
  if (depthRb)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)

  return {
    fbo,
    samples,
    width,
    height,
    bind (w = width, h = height) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
      gl.viewport(0, 0, w, h)
    },
    resolveTo (target, w = width, h = height) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, target.fbo)

      // An 8-bit surface is resolved whole: the implementation resolves a whole
      // 8-bit surface and a corner of one by different routes, which round
      // differently (up to 20 levels, scattered), so a picture in the corner of
      // a larger target was not the one a target of its own size draws. A
      // float surface resolves the same either way, and only the corner.
      const cw = fmt.hdr ? w : width
      const ch = fmt.hdr ? h : height
      gl.blitFramebuffer(0, 0, cw, ch, 0, 0, cw, ch, gl.COLOR_BUFFER_BIT, gl.NEAREST)
      if (target.depthTex)
        gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST)
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
    },
    dispose () {
      gl.deleteFramebuffer(fbo)
      gl.deleteRenderbuffer(color)
      if (depthRb)
        gl.deleteRenderbuffer(depthRb)
    },
  }
}
