// The perf lab server: the page (perf/page.ts) on a port, optionally on the LAN.
//
//   bun run wjh perf-lab --lan          open http://<this computer's address>:4175/__perf on a phone
//   bun run wjh perf-lab --auto --out=… headless run; writes the JSON and exits
//
// The page is bundled once at start (it does not rebuild on change: a timing run
// is a measurement of one build, and a rebuild mid-run would change what it times).

import { execFile } from 'node:child_process'
import { createReadStream, existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { CONFIG } from '𐕣/config/config'
import { bundle, errorText, ROOT } from '../bundle'


const PAGE                          = path.join(ROOT, 'tools/harness/perf/page.ts')
const PUBLIC                        = '/__perf/'
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.ts': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png' }

const STYLE = `
body{margin:0;padding:12px;background:#0a0c0f;color:#d8dde3;font:14px/1.4 system-ui,sans-serif}
h1{font-size:18px;margin:0 0 6px}
#status{color:#9aa4af;margin:0 0 8px}
button,a.button{font:inherit;color:inherit;background:#15191e;border:1px solid #2a3038;border-radius:4px;padding:8px 12px;text-decoration:none;display:inline-block}
canvas{width:1px;height:1px;opacity:0;position:absolute}
table{width:100%;border-collapse:collapse;margin-top:12px;font-size:12px}
td,th{border-bottom:1px solid #1d2126;padding:4px 6px;text-align:left}
.mono{font-family:ui-monospace,monospace}
`

/** The commit the run measures: the page records it, so a file says what it was timed from. */
async function commitOf (): Promise<string> {
  try {
    const { stdout } = await promisify(execFile)('git', [ 'rev-parse', '--short', 'HEAD' ], { cwd: ROOT })
    return stdout.trim()
  }
  catch {
    return 'unknown'
  }
}

/** Start the perf lab on `port`, on every interface when `lan` (for a phone on the same network), else this computer only. */
export async function startPerfLab ({ port = CONFIG.tools.perf.port, lan = false, quiet = true }: { port?: number; lan?: boolean; quiet?: boolean } = {}): Promise<{ url: string; addresses: string[]; close: () => Promise<void> }> {
  const outdir = await mkdtemp(path.join(os.tmpdir(), 'journey-perf-'))
  await bundle(PAGE, outdir, PUBLIC)

  const commit = await commitOf()
  const html   = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<title>perf lab</title><link rel="icon" href="data:,"><style>${STYLE}</style></head><body>` +
    `<header><h1>perf lab</h1><p id="status">press start</p><button id="start">start</button> <span id="download"></span></header>` +
    `<canvas id="gl-canvas" width="2" height="2"></canvas><div id="out"></div>` +
    `<script>window.__wjhPerfMeta=${JSON.stringify({ commit })}</script>` +
    `<script type="module" src="${PUBLIC}page.js"></script></body></html>`

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x')
    if (url.pathname === '/__perf' || url.pathname === '/__perf/') {
      res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' })
      return void res.end(html)
    }
    if (url.pathname.startsWith(PUBLIC)) {
      const file = path.join(outdir, path.basename(url.pathname))
      if (!existsSync(file))
        return void res.writeHead(404).end()
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
      return void createReadStream(file).pipe(res)
    }
    res.writeHead(404).end()
  })
  server.on('error', err => {
    if (!quiet)
      console.error(errorText(err))
  })

  const host = lan ? '0.0.0.0' : '127.0.0.1'
  await new Promise<void>(resolve => server.listen(port, host, resolve))

  const { port: actual } = server.address() as { port: number }
  return {
    url:       `http://${lan ? lanAddresses()[0] ?? '127.0.0.1' : '127.0.0.1'}:${actual}`,
    addresses: lan ? lanAddresses().map(a => `http://${a}:${actual}`) : [ `http://127.0.0.1:${actual}` ],
    close:     async () => {
      await new Promise(resolve => server.close(resolve))
      await rm(outdir, { recursive: true, force: true })
    },
  }
}

/** The IPv4 addresses of this computer, other than loopback: what a phone on the same network can reach. */
function lanAddresses (): string[] {
  return Object.values(os.networkInterfaces()).flatMap(list => (list ?? [])
    .filter(a => a.family === 'IPv4' && !a.internal)
    .map(a => a.address))
}
