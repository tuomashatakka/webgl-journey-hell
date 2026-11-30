// Static imports of the files the bundler emits as URLs (turbopack `type: 'asset'`
// in next.config.ts; `--loader=.wasm:file` and `.ktx2:file` for the bare harness).
// The same shape as the image imports: a URL, or a StaticImageData under Next.

declare module '*.wasm' {
  const url: string | { src: string }

  export default url
}

declare module '*.ktx2' {
  const url: string | { src: string }

  export default url
}

declare module '*.js.txt' {
  const url: string | { src: string }

  export default url
}
