// The one `bun build` every harness page is bundled with: a browser ESM, its
// images copied beside it with a content hash, the variables the app reads
// defined. The bare harness (serve.mjs), the dev harness (dev/server.ts) and the
// perf lab (perf/server.ts) all come through here, so a page means the same
// thing in each.

import { execFile } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'


const run = promisify(execFile)

/** The repository root: tools/harness sits two levels below it. */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

/** Bundle `entry` into `outdir`, its assets' URLs under `publicPath`. Rejects with bun's stderr on a build error. */
export async function bundle (entry: string, outdir: string, publicPath: string): Promise<void> {
  await run('bun', [
    'build', entry, '--target=browser', '--format=esm', `--outdir=${outdir}`,
    `--public-path=${publicPath}`, '--loader=.jpg:file', '--loader=.png:file',
    '--loader=.ktx2:file', '--loader=.wasm:file', '--loader=.txt:file',
    '--define', 'process.env.NEXT_PUBLIC_BASE_PATH=""',
    '--define', 'process.env.NODE_ENV="development"',
  ], { cwd: ROOT, maxBuffer: 1 << 24 })
}

/** A build error's text: bun's stderr where it has one. */
export function errorText (err: unknown): string {
  const e = err as { stderr?: string; message?: string }
  return String(e?.stderr || e?.message || err)
}
