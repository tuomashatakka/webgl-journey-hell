// Serve the bare harness (tools/harness/entry.ts) for the wjh commands.
//
//   bun tools/harness/serve.mjs [--port=N]   # standalone, for a browser
//   bun run wjh shot <journey> …             # started in-process (the default, --bare)
//
// The bundle is rebuilt on every request for it, which takes a few tens of
// milliseconds and means an edit to a shader is picked up by the next shot with
// nothing to restart. What costs time is the browser compiling the journey's
// shaders on the first draw, so the tools hold one page per run and ask it for
// further instants (`__harnessSeek`) instead of reloading it.

import { createReadStream, existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CONFIG } from '𐕣/config/config'
import { bundle, ROOT } from './bundle.ts'


const ENTRY = path.join(ROOT, 'tools/harness/entry.ts')

const TYPES = {
  '.html': 'text/html',
  '.js':   'text/javascript',
  '.ts':   'text/javascript',
  '.jpg':  'image/jpeg',
  '.png':  'image/png',
  '.json': 'application/json',
  '.css':  'text/css',
}

// The empty icon stops the browser's own favicon request from 404ing, which
// `journey.mjs glsl` would otherwise count as an error.
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><link rel="icon" href="data:,">
<style>html,body{margin:0;background:#000}canvas{display:block}</style></head>
<body><script type="module" src="/__harness/entry.js"></script></body></html>`

export async function startHarness ({ port = 0, quiet = true } = {}) {
  const outdir = await mkdtemp(path.join(os.tmpdir(), 'journey-harness-'))
  // Fail fast on a build error, before any browser is launched at it.
  await bundle(ENTRY, outdir, '/__harness/')

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x')
      if (url.pathname.startsWith('/__harness/')) {
        // The page's own script request is the rebuild trigger, so an edited
        // shader is in the very next shot with nothing restarted.
        if (url.pathname === '/__harness/entry.js')
          await bundle(ENTRY, outdir, '/__harness/')

        const file = path.join(outdir, path.basename(url.pathname))
        if (!existsSync(file))
          return res.writeHead(404).end()
        res.writeHead(200, { 'content-type':  TYPES[path.extname(file)] ?? 'application/octet-stream',
          'cache-control': 'no-store' })
        createReadStream(file).pipe(res)
        return
      }
      if (url.pathname.startsWith('/journeys/') && !path.extname(url.pathname)) {
        res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' })
        res.end(PAGE)
        return
      }

      res.writeHead(404).end()
    }
    catch (err) {
      if (!quiet)
        console.error(err)
      res.writeHead(500, { 'content-type': 'text/plain' }).end(String(err?.stderr ?? err))
    }
  })

  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve))

  const { port: actual } = server.address()
  return {
    url:   `http://127.0.0.1:${actual}`,
    close: async () => {
      await new Promise(resolve => server.close(resolve))
      await rm(outdir, { recursive: true, force: true })
    },
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  // --dev: the dev harness (file watch, hot-swap, the panel) at /dev/<slug>, as `wjh dev`.
  const dev  = process.argv.includes('--dev')
  const port = Number((/--port=(\d+)/).exec(process.argv.join(' '))?.[1] ?? (dev ? CONFIG.tools.devPort : CONFIG.tools.harnessPort))
  if (dev) {
    const { startDevHarness } = await import('./dev/server.ts')
    const h                   = await startDevHarness({ port, quiet: false })
    console.log(`dev harness at ${h.url}/dev/<slug>`)
  }
  else {
    const h = await startHarness({ port, quiet: false })
    console.log(`harness at ${h.url}/journeys/<slug>?t=12&w=640&h=360`)
  }
}
