// The overlay's colours: the `--graph-*` custom properties (base.css), read once.

/** The overlay's colours, read once from the `--graph-*` custom properties (base.css). */
export interface GraphColours {
  strip:    string;
  bandA:    string;
  bandB:    string;
  env:      string;
  live:     string;
  jump:     string;
  lap:      string;
  signal:   string;
  playhead: string;
  mismatch: string;
  text:     string;
  dim:      string;
}

export function readColours (read: (name: string) => string): GraphColours {
  const token = (name: string) => read(`--graph-${name}`).trim()
  return {
    strip:    token('strip'),
    bandA:    token('band-a'),
    bandB:    token('band-b'),
    env:      token('env'),
    live:     token('live'),
    jump:     token('jump'),
    lap:      token('lap'),
    signal:   token('signal'),
    playhead: token('playhead'),
    mismatch: token('mismatch'),
    text:     token('text'),
    dim:      token('dim'),
  }
}
