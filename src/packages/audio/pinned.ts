// A recording pinned to a journey's clock.
//
// Everything else a soundtrack plays is synthesised; this is the one thing
// that is fetched: a file, decoded once the graph is built, optionally put
// through a treatment (a pure function of its samples), and then held to the
// journey's time. It is heard from `at` seconds of journey time for as long as
// it lasts, from wherever in it the journey is: a soundtrack unmuted four
// seconds late comes in four seconds into it, and a seek re-pins it.

/** How far the recording may run from the journey's clock before it is started again where the clock is, seconds. */
const DRIFT = 0.3

/** What is done to a recording's samples before it is played: mono in, mono out, any length. */
export type Treatment = (samples: Float32Array, rate: number) => Float32Array

export class PinnedSample {
  private buffer: AudioBuffer | null = null
  private source: AudioBufferSourceNode | null = null

  /** The context time at which the recording's first sample falls, for the source that is playing. */
  private origin = 0

  constructor (private readonly url: string, private readonly at: number, private readonly treat?: Treatment) {}

  /** Fetch, decode and treat. Does nothing where a context cannot decode, and says so where the file cannot be had. */
  async load (ctx: AudioContext): Promise<void> {
    if (typeof ctx.decodeAudioData !== 'function')
      return
    try {
      const file    = await fetch(this.url)
      const decoded = await ctx.decodeAudioData(await file.arrayBuffer())
      const samples = decoded.getChannelData(0)
      const treated = this.treat ? this.treat(samples, decoded.sampleRate) : samples
      const buffer  = ctx.createBuffer(1, treated.length, decoded.sampleRate)
      buffer.getChannelData(0).set(treated)
      this.buffer = buffer
    }
    catch (e) {
      console.error(`recording ${this.url} failed to load:`, e)
    }
  }

  /** Once a frame: keep the recording where the journey's `time` says it is, playing into `to`. */
  sync (ctx: AudioContext, time: number, to: AudioNode): void {
    const buffer = this.buffer
    if (!buffer)
      return

    const offset = time - this.at
    if (this.source) {
      if (offset >= 0 && offset < buffer.duration && Math.abs(ctx.currentTime - this.origin - offset) < DRIFT)
        return
      this.stop()
    }
    // Not for a tail shorter than the drift: one that ran out a little early is not started again.
    if (offset < 0 || offset >= buffer.duration - DRIFT)
      return

    const source   = ctx.createBufferSource()
    source.buffer  = buffer
    source.onended = () => {
      if (this.source === source)
        this.source = null
    }
    source.connect(to)
    source.start(0, offset)
    this.source = source
    this.origin = ctx.currentTime - offset
  }

  stop (): void {
    const source = this.source
    this.source  = null
    if (!source)
      return
    source.onended = null
    source.stop()
    source.disconnect()
  }
}
