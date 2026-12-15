/**
 * Mounts the plugin against fake Host contexts and exercises its HTTP route.
 *
 * DSH 0.2.x hands route admission to the plugin through
 * `connection.requestRejection`, while 0.3.x removed that member and enforces
 * admission on the route through `auth`. Both shapes are covered here so a
 * release change cannot silently turn every request into a 400.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const pluginDir = dirname(dirname(fileURLToPath(import.meta.url)))
const home = mkdtempSync(join(tmpdir(), 'fts-home-'))
process.env.DSH_HOME = home

const { apply } = await import(join(pluginDir, 'index.js'))

/** Builds a ServerResponse stand-in recording status, headers and body. */
function fakeResponse() {
  return {
    status: undefined,
    headers: {},
    body: '',
    headersSent: false,
    writeHead(status, headers) {
      this.status = status
      this.headers = headers ?? {}
      this.headersSent = true
    },
    write(chunk) {
      this.body += chunk
    },
    end(chunk) {
      if (chunk) this.body += chunk
      this.done = true
    },
  }
}

/** Mounts the plugin with a fake Context exposing only what the Host would. */
async function mount(connection) {
  const routes = []
  const tools = []
  const ctx = {
    inject(_names, callback) {
      callback(this)
    },
    effect(fn) {
      const dispose = fn()
      return typeof dispose === 'function' ? dispose : () => {}
    },
    on() {},
    get(name) {
      return name === 'connection' ? connection : undefined
    },
    logger: { warn() {}, info() {}, debug() {} },
    tools: {
      register(tool) {
        tools.push(tool)
        return () => {}
      },
    },
    webServer: {
      register(route) {
        routes.push(route)
        return () => {}
      },
    },
  }
  apply(ctx, { path: join(home, 'index.sqlite'), startupDelayMs: 600_000 })
  const route = routes.find(entry => entry.path === '/session-fts/api')
  if (!route) throw new Error('route not registered')

  /** Sends one request through the registered route handler. */
  const call = async (method, target, body) => {
    const res = fakeResponse()
    const req = { method, url: target, headers: { 'content-type': 'application/json' } }
    const iterator = (async function* () {
      if (body !== undefined) yield Buffer.from(body)
    })()
    req[Symbol.asyncIterator] = iterator[Symbol.asyncIterator].bind(iterator)
    await route.handler(req, res)
    let json
    try {
      json = JSON.parse(res.body)
    } catch {
      json = undefined
    }
    return { status: res.status, json, raw: res.body }
  }
  return { route, tools, call }
}

const failures = []
/** Records and prints one assertion. */
const check = (label, ok, detail) => {
  if (!ok) failures.push(label + (detail === undefined ? '' : ` -> ${JSON.stringify(detail)}`))
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail === undefined ? '' : '  ' + JSON.stringify(detail)}`)
}

// 0.3.x: no `connection.requestRejection`, admission enforced by the webserver.
const modern = await mount(undefined)
check('0.3.x route declares auth required', modern.route.auth === 'required', modern.route.auth)
const status = await modern.call('GET', '/session-fts/api/status')
check('0.3.x GET /status answers 200 JSON', status.status === 200 && status.json?.ok === true, status.status)
const bad = await modern.call('POST', '/session-fts/api/search', '{not json')
check('0.3.x POST /search malformed body answers 400 JSON', bad.status === 400 && bad.json?.ok === false, bad.raw)
const blank = await modern.call('POST', '/session-fts/api/search', '{"query":"   "}')
check('0.3.x POST /search blank query answers 400 JSON', blank.status === 400 && blank.json?.ok === false, blank.raw)
const hit = await modern.call('POST', '/session-fts/api/search', '{"query":"needle"}')
check('0.3.x POST /search answers 200 JSON', hit.status === 200 && hit.json?.ok === true, hit.status)
const unknown = await modern.call('GET', '/session-fts/api/nope')
check('0.3.x unknown action answers 404 JSON', unknown.status === 404 && unknown.json?.ok === false, unknown.status)
check('agent tool still registered', modern.tools.some(tool => tool.name === 'session_fts_search'))

// 0.2.x: `requestRejection` decides, and the route must not demand `auth`.
const legacy = await mount({ requestRejection: () => 403 })
check('0.2.x route omits auth', legacy.route.auth === undefined, legacy.route.auth)
const fenced = await legacy.call('GET', '/session-fts/api/status')
check('0.2.x rejection answers 403 JSON', fenced.status === 403 && fenced.json?.ok === false, fenced.raw)

const open = await mount({ requestRejection: () => undefined })
const admitted = await open.call('GET', '/session-fts/api/status')
check('0.2.x admitted request answers 200 JSON', admitted.status === 200 && admitted.json?.ok === true, admitted.status)

rmSync(home, { recursive: true, force: true })
console.log(failures.length === 0 ? '\nALL PASS' : `\n${failures.length} FAILURE(S):\n${failures.join('\n')}`)
process.exit(failures.length === 0 ? 0 : 1)
