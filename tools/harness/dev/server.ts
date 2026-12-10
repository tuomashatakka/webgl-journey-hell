// The dev harness server: the host page and the core, rebuilt when src/ changes.
//
//   bun run wjh dev <slug>        (or: bun tools/harness/serve.mjs --dev)
//
// Pages: /dev/<slug> is the dev page for one journey, / lists them all. The
// host bundle (dev/host.ts) and the core bundle (dev/core.ts) are built into a
// temporary directory and rebuilt when a source file under src/ or
// tools/harness/ changes, debounced. After a successful build the server tells
// the page over /__dev/events what kind of change it was (classify.ts) and the
// new copy of the core under a new ?v= URL does the rest: the browser loads a
// fresh module next to the old one, on the same canvas and context. A failed
// build sends its error and the page keeps the last good copy.

import { createReadStream, existsSync, watch } from 'node:fs'
import type { FSWatcher } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { CONFIG } from '𐕣/config/config'
import { JOURNEYS } from '𐔆/journeys/catalog'
import { bundle, errorText, ROOT } from '../bundle'
import { kindOfAll } from './classify'


const HOST        = path.join(ROOT, 'tools/harness/dev/host.ts')
const CORE        = path.join(ROOT, 'tools/harness/dev/core.ts')
const PUBLIC      = '/__dev/'
const WATCHED     = [ 'src', 'tools/harness' ]
const SOURCE      = /\.(ts|tsx|mjs|js|css)$/
const DEBOUNCE_MS = 120

const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js':   'text/javascript',
  '.ts':   'text/javascript',
  '.jpg':  'image/jpeg',
  '.png':  'image/png',
  '.css':  'text/css',
}

/** The page: a stage and a panel, styled here so the page is one request and the panel needs no framework. */
const CSS = `
:root{color-scheme:dark}
body{margin:0;background:#07080a;color:#d8dde3;font:12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace}
main{display:grid;grid-template-columns:minmax(0,1fr) 360px;height:100vh}
#stage{display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto;background:#0d0f12}
#gl-canvas{max-width:100%;height:auto;image-rendering:auto;box-shadow:0 0 0 1px #222}
#panel{overflow:auto;border-left:1px solid #1d2126;padding:12px 14px;background:#0a0c0f}
#panel h3{margin:14px 0 6px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#7d8794}
#panel section{border-bottom:1px solid #161a1f;padding-bottom:8px}
.head .title{font-size:14px;color:#fff}
.readout{color:#9fd8ff;margin:2px 0}
.status{color:#7d8794}
.row{display:flex;gap:6px;align-items:center;margin:4px 0;flex-wrap:nowrap}
.row.wrap{flex-wrap:wrap}
button,select,input{font:inherit;color:inherit;background:#15191e;border:1px solid #2a3038;border-radius:3px;padding:3px 6px}
button{cursor:pointer}
button:hover{border-color:#4b5664}
button.play{min-width:38px}
input[type=range]{flex:1;min-width:0;padding:0;background:none;border:0}
input.time{width:86px}
input.num{width:84px}
input.mono{font-family:inherit;width:84px}
.mono{font-family:inherit}
input[type=number].overridden{border-color:#e0a84b}
.uniform{margin:4px 0}
.comp{display:flex;gap:6px;align-items:center}
.muted{color:#5c6672}
.log{list-style:none;margin:0;padding:0;max-height:200px;overflow:auto}
.log li{padding:1px 0;color:#9aa4af}
.log li.error{color:#ff8a80}
.repro{white-space:pre-wrap;word-break:break-all;margin:6px 0 0;color:#9aa4af;max-height:140px;overflow:auto}
label{display:flex;gap:6px;align-items:center;margin:3px 0;flex-wrap:wrap}
@media (max-width:820px){main{grid-template-columns:1fr;height:auto}#panel{border-left:0}}
`

/** What a dev harness is, once started. */
interface DevHarness {
  url:   string;
  close: () => Promise<void>;
}

function pageOf (slug: string, version: number): string {
  const name = slug.replace(/[^a-z0-9-]/g, '')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<title>dev · ${name}</title><link rel="icon" href="data:,"><style>${CSS}</style></head>` +
    `<body data-version="${version}"><main><div id="stage"></div><aside id="panel"></aside></main>` +
    `<script type="module" src="${PUBLIC}host.js"></script></body></html>`
}

function indexPage (): string {
  const links = JOURNEYS.map(j => `<li><a href="/dev/${j.slug}">${j.slug}</a></li>`).join('')
  return `<!doctype html><meta charset="utf-8"><title>dev harness</title><style>${CSS}</style><body><main><div id="stage" style="display:block"><h3>journeys</h3><ul>${links}</ul></div></main>`
}

/** Start the dev harness on `port` (0 for any). Builds both bundles before it answers. */
export async function startDevHarness ({ port = CONFIG.tools.devPort, host = '127.0.0.1', quiet = true }: { port?: number; host?: string; quiet?: boolean } = {}): Promise<DevHarness> {
  const outdir = await mkdtemp(path.join(os.tmpdir(), 'journey-dev-'))
  let version  = 1
  await bundle(HOST, outdir, PUBLIC)
  await bundle(CORE, outdir, PUBLIC)

  const clients = new Set<http.ServerResponse>()
  const send    = (msg: object) => {
    const line = `data: ${JSON.stringify(msg)}\n\n`
    for (const client of clients)
      client.write(line)
  }

  // One rebuild at a time, in the order the changes were debounced.
  let chain                     = Promise.resolve()
  let timer: ReturnType<typeof setTimeout> | undefined
  const pending = new Set<string>()
  const rebuild = async (files: string[]): Promise<void> => {
    const kind = kindOfAll(files)
    try {
      if (kind === 'page') {
        await bundle(HOST, outdir, PUBLIC)
        await bundle(CORE, outdir, PUBLIC)
        version += 1
        send({ type: 'page' })
        return
      }
      await bundle(CORE, outdir, PUBLIC)
      version += 1
      send({ type: 'change', kind, files, version })
    }
    catch (err) {
      send({ type: 'error', files, message: errorText(err) })
    }
  }
  const schedule = (file: string) => {
    pending.add(file)
    clearTimeout(timer)
    timer = setTimeout(() => {
      const files = [ ...pending ]
      pending.clear()
      chain = chain.then(() => rebuild(files))
    }, DEBOUNCE_MS)
  }

  const watchers: FSWatcher[] = WATCHED.map(dir => watch(path.join(ROOT, dir), { recursive: true }, (_event, name) => {
    const rel = name
      ? `${dir}/${String(name).split(path.sep)
        .join('/')}`
      : ''
    if (rel && SOURCE.test(rel) && !rel.includes('.test.') && !rel.includes('node_modules'))
      schedule(rel)
  }))

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x')
    try {
      if (url.pathname === '/__dev/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', 'connection': 'keep-alive' })
        res.write(': connected\n\n')
        clients.add(res)
        req.on('close', () => clients.delete(res))
        return
      }
      if (url.pathname.startsWith(PUBLIC)) {
        const file = path.join(outdir, path.basename(url.pathname))
        return serveFile(file, res)
      }

      const dev = (/^\/dev\/([^/]+)\/?$/).exec(url.pathname)
      if (dev)
        return reply(res, pageOf(decodeURIComponent(dev[1]), version))
      if (url.pathname === '/')
        return reply(res, indexPage())
      res.writeHead(404).end()
    }
    catch (err) {
      if (!quiet)
        console.error(err)
      res.writeHead(500, { 'content-type': 'text/plain' }).end(errorText(err))
    }
  })

  await new Promise<void>(resolve => server.listen(port, host, resolve))

  const { port: actual } = server.address() as { port: number }
  return {
    url:   `http://${host}:${actual}`,
    close: async () => {
      for (const w of watchers)
        w.close()
      clearTimeout(timer)
      for (const client of clients)
        client.end()
      await new Promise(resolve => server.close(resolve))
      await chain
      await rm(outdir, { recursive: true, force: true })
    },
  }
}

function reply (res: http.ServerResponse, html: string): void {
  res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' })
  res.end(html)
}

function serveFile (file: string, res: http.ServerResponse): void {
  if (!existsSync(file))
    return void res.writeHead(404).end()
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
  createReadStream(file).pipe(res)
}
