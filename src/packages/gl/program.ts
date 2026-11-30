// Compile, link, and a cached-uniform wrapper around the result.
//
// The one copy of this in the repo. There used to be four (shaderQuad,
// glProgram, crtPass, and liminal's page), each logging under its own prefix
// and each diagnosing a null info log differently.
//
// Uniform and attribute locations are resolved lazily and cached — negative
// misses included, so a shader that ignores a uniform costs one failed lookup
// rather than one per frame. A name that misses falls back to `name[0]`, the
// GLSL convention for array uniforms.

import type { CustomUniforms, ProgramFrame } from './uniforms'
import { uploadCustomUniforms } from './uniforms'


let lastFailure: string | null = null

/** The one member of KHR_parallel_shader_compile this file reads. */
interface ParallelCompile {
  COMPLETION_STATUS_KHR: number;
}

/**
 * A program handed to the driver and not yet asked about. `ready()` polls
 * without waiting (KHR_parallel_shader_compile's completion status; without the
 * extension a compile is only done when it is asked for, so it is ready at
 * once). `finish()` waits for it, which is cheap once `ready()` says so, and
 * returns the program or null with the failure noted. `cancel()` releases it.
 */
export interface GlProgramJob {
  ready(): boolean;
  finish(): GlProgram | null;
  cancel(): void;
}

/** One program to build: its stages, and the name it goes by in logs. */
export type ProgramSpec = readonly [ vertex: string, fragment: string, tag?: string ]

/** A program whose stages have been handed to the driver and not yet waited on. */
interface PendingProgram {
  program: WebGLProgram;
  vs:      WebGLShader;
  fs:      WebGLShader;
  tag:     string;
}

interface LinkedProgram {
  program: WebGLProgram;
  vs:      WebGLShader;
  fs:      WebGLShader;
}

export interface GlProgram {
  program: WebGLProgram;
  use(): void;

  /** Cached uniform location; null (and cached as such) when absent or optimised out. */
  loc(name: string): WebGLUniformLocation | null;
  uniform1f(name: string, x: number): void;
  uniform1i(name: string, x: number): void;
  uniform2f(name: string, x: number, y: number): void;
  uniform3f(name: string, x: number, y: number, z: number): void;
  uniform4f(name: string, x: number, y: number, z: number, w: number): void;
  uniform1fv(name: string, v: Float32Array): void;
  uniform4fv(name: string, v: Float32Array): void;
  uniformMatrix4fv(name: string, v: Float32Array): void;
  uniformMatrix3fv(name: string, v: Float32Array): void;

  /** Upload a whole uniform map; see CustomUniforms for the size dispatch. */
  uniforms(custom: CustomUniforms | undefined): void;

  /**
   * The frame inputs every full-screen journey shader reads: iResolution,
   * iTime, uPointer, uHeavy, uLod, then the custom map.
   */
  frame(frame: ProgramFrame, width: number, height: number): void;

  /** Cached getAttribLocation. */
  attrib(name: string): number;
  dispose(): void;
}

/**
 * The last compile or link failure since this was last called, and clear it.
 * The console has the full log; this is for putting the gist of it in front
 * of someone with no console — a phone, where a shader that its compiler
 * refuses is otherwise just a black screen.
 */
export function takeGlFailure (): string | null {
  const failure = lastFailure
  lastFailure   = null
  return failure
}

/**
 * Replace the pending failure with a fuller account, for a caller that tried
 * several programs and wants the screen to say what happened to all of them.
 */
export function noteGlFailure (detail: string): void {
  lastFailure = detail
}

/** The first line that says anything, trimmed for a status line. */
function gist (log: string): string {
  const line = log.split('\n').map(l => l.trim())
    .find(l => l.length > 0) ?? log
  return line.length > 180 ? `${line.slice(0, 177)}...` : line
}


/**
 * Hand both stages and the link to the driver without asking how it went.
 * Asking (COMPILE_STATUS, LINK_STATUS) makes the page wait for that one
 * program; not asking lets a driver with KHR_parallel_shader_compile (enabled
 * in ./context) work on every program of a renderer at once, and the first
 * question then waits for the first, while the rest carry on. `position` is
 * bound to attribute 0 before the link, so a GLSL ES 1.00 full-screen pass and
 * a 3.00 one with `layout(location = 0)` can share one quad and one vertex array.
 */
function beginProgram (gl: WebGL2RenderingContext, vertexSource: string, fragmentSource: string, tag: string): PendingProgram | null {
  const vs      = gl.createShader(gl.VERTEX_SHADER)
  const fs      = gl.createShader(gl.FRAGMENT_SHADER)
  const program = gl.createProgram()
  if (!vs || !fs || !program) {
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    gl.deleteProgram(program)
    return null
  }
  gl.shaderSource(vs, vertexSource)
  gl.shaderSource(fs, fragmentSource)
  gl.compileShader(vs)
  gl.compileShader(fs)
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.bindAttribLocation(program, 0, 'position')
  gl.linkProgram(program)
  return { program, vs, fs, tag }
}

/**
 * Why a stage failed. A failed compile with a null or empty info log almost
 * always means the context was lost (a reused canvas whose context had been
 * released), not a source error, and it is reported as such.
 */
function stageFailure (gl: WebGL2RenderingContext, shader: WebGLShader, stage: 'vertex' | 'fragment', tag: string): boolean {
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS))
    return false

  const log    = gl.getShaderInfoLog(shader)
  const reason = gl.isContextLost()
    ? 'context lost — cannot compile'
    : log || 'no info log (context likely lost or unavailable)'
  console.error(`[${tag}] compile error:`, reason)
  lastFailure = `${tag} ${stage} shader: ${gist(reason)}`
  return true
}

/** Wait for a pending program: linked, or null with the failure noted (takeGlFailure). */
function finishProgram (gl: WebGL2RenderingContext, pending: PendingProgram): LinkedProgram | null {
  const { program, vs, fs, tag } = pending
  if (gl.getProgramParameter(program, gl.LINK_STATUS))
    return { program, vs, fs }

  // A stage that did not compile is the story; a link error only if both did.
  const failedStage = stageFailure(gl, vs, 'vertex', tag) || stageFailure(gl, fs, 'fragment', tag)
  if (!failedStage) {
    const log = gl.getProgramInfoLog(program) || 'no info log'
    console.error(`[${tag}] link error:`, log)
    lastFailure = `${tag} link: ${gist(log)}`
  }
  gl.deleteProgram(program)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  return null
}

export function startGlProgram (
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
  tag = 'glProgram',
): GlProgramJob | null {
  const pending = beginProgram(gl, vertexSource, fragmentSource, tag)
  if (!pending)
    return null

  const parallel = gl.getExtension('KHR_parallel_shader_compile') as ParallelCompile | null
  let settled    = false
  return {
    ready: () => settled || !parallel || gl.getProgramParameter(pending.program, parallel.COMPLETION_STATUS_KHR) === true,
    finish () {
      settled = true

      const linked = finishProgram(gl, pending)
      return linked && wrapProgram(gl, linked)
    },
    cancel () {
      gl.deleteProgram(pending.program)
      gl.deleteShader(pending.vs)
      gl.deleteShader(pending.fs)
    },
  }
}

export function createGlProgram (
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
  tag = 'glProgram',
): GlProgram | null {
  return startGlProgram(gl, vertexSource, fragmentSource, tag)?.finish() ?? null
}

/**
 * Every program a renderer draws with, or null with every one of them released
 * if any failed — never half a set, and never a leak. All are handed to the
 * driver before any is waited on, so a driver that compiles in parallel builds
 * them side by side (see beginProgram).
 */
export function createProgramSet<K extends string> (gl: WebGL2RenderingContext, specs: Readonly<Record<K, ProgramSpec>>): Record<K, GlProgram> | null {
  const keys    = Object.keys(specs) as K[]
  const pending = keys.map(k => beginProgram(gl, specs[k][0], specs[k][1], specs[k][2] ?? k))
  const linked  = pending.map(p => p && finishProgram(gl, p))
  if (linked.some(l => !l)) {
    for (const l of linked)
      if (l) {
        gl.deleteProgram(l.program)
        gl.deleteShader(l.vs)
        gl.deleteShader(l.fs)
      }
    return null
  }
  return Object.fromEntries(keys.map((k, i) => [ k, wrapProgram(gl, linked[i]!) ])) as Record<K, GlProgram>
}

/** The cached-location wrapper every caller uses. */
function wrapProgram (gl: WebGL2RenderingContext, linked: LinkedProgram): GlProgram {
  const { program, vs, fs } = linked

  const uniformLocs = new Map<string, WebGLUniformLocation | null>()
  const attribLocs  = new Map<string, number>()
  const scratch     = new Map<number, Float32Array>()

  const loc = (name: string): WebGLUniformLocation | null => {
    if (uniformLocs.has(name))
      return uniformLocs.get(name) ?? null

    const l = gl.getUniformLocation(program, name) ?? gl.getUniformLocation(program, `${name}[0]`)
    uniformLocs.set(name, l)
    return l
  }

  const self: GlProgram = {
    program,
    use: () => gl.useProgram(program),
    loc,
    uniform1f (name, x) {
      const l = loc(name)
      if (l)
        gl.uniform1f(l, x)
    },
    uniform1i (name, x) {
      const l = loc(name)
      if (l)
        gl.uniform1i(l, x)
    },
    uniform2f (name, x, y) {
      const l = loc(name)
      if (l)
        gl.uniform2f(l, x, y)
    },
    uniform3f (name, x, y, z) {
      const l = loc(name)
      if (l)
        gl.uniform3f(l, x, y, z)
    },
    uniform4f (name, x, y, z, w) {
      const l = loc(name)
      if (l)
        gl.uniform4f(l, x, y, z, w)
    },
    uniform1fv (name, v) {
      const l = loc(name)
      if (l)
        gl.uniform1fv(l, v)
    },
    uniform4fv (name, v) {
      const l = loc(name)
      if (l)
        gl.uniform4fv(l, v)
    },
    uniformMatrix4fv (name, v) {
      const l = loc(name)
      if (l)
        gl.uniformMatrix4fv(l, false, v)
    },
    uniformMatrix3fv (name, v) {
      const l = loc(name)
      if (l)
        gl.uniformMatrix3fv(l, false, v)
    },
    uniforms (custom) {
      uploadCustomUniforms(gl, loc, custom, scratch)
    },
    frame (f, width, height) {
      self.uniform2f('iResolution', width, height)
      self.uniform1f('iTime', f.time)
      self.uniform2f('uPointer', f.pointer.x, f.pointer.y)
      self.uniform1f('uHeavy', f.heavy)
      self.uniform1f('uLod', f.lod)
      uploadCustomUniforms(gl, loc, f.custom, scratch)
    },
    attrib (name) {
      let a = attribLocs.get(name)
      if (a === undefined) {
        a = gl.getAttribLocation(program, name)
        attribLocs.set(name, a)
      }
      return a
    },
    dispose () {
      gl.deleteProgram(program)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
    },
  }
  return self
}
