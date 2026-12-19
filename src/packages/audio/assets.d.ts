// A recording imported as a file: the bundler emits it and the import is its
// URL (turbopack `type: 'asset'` in next.config.ts; `--loader=.mp3:file` for
// the bare harness). The same shape as the image imports.

declare module '*.mp3' {
  const url: string | { src: string }

  export default url
}
