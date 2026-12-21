/**
 * Local full-text session search for DeepSeek Harness.
 *
 * Host half: owns a derived SQLite FTS5 index under the DSH home, keeps it in
 * step with the Session corpus, serves the Web page's search route, and
 * registers the `session_fts_search` agent tool. Inference and indexes stay on this
 * machine. Explicit cross-device searches use the configured memory service.
 */

import { searchTasks } from './host/tasks.js'
import { requestRejection } from './host/http-auth.js'
import { homedir, hostname } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { AsyncFtsStore } from './host/lexical.js'
import { Indexer } from './host/indexer.js'
import { DEFAULT_LOAD_TIMEOUT_MS, SemanticSearch } from './host/semantic.js'
import { compileQuery, makeSnippet } from './host/text.js'
import { SessionRetrieval, evidenceId } from './host/retrieval.js'

export const name = 'session-fts'

export const inject = ['sessions', 'sessionQuery', 'tools']

const DAY_MS = 86_400_000
const ROUTE = '/session-fts/api'
const ROLES = ['user', 'assistant', 'tool']

function resolveConfig(config = {}) {
  const home = process.env.DSH_HOME && isAbsolute(process.env.DSH_HOME) ? process.env.DSH_HOME : join(homedir(), '.dsh')
  const path = typeof config.path === 'string' && config.path !== '' ? config.path : join(home, 'session-fts.sqlite')
  if (!isAbsolute(path)) throw new TypeError('session-fts: path must be absolute')
  const int = (value, fallback, min, max) => {
    if (value === undefined) return fallback
    if (!Number.isSafeInteger(value) || value < min || value > max) throw new TypeError('session-fts: invalid integer configuration')
    return value
  }
  const semantic = config.semantic ?? {}
  const minScore = semantic.minScore ?? 0.65
  if (!Number.isFinite(minScore) || minScore < -1 || minScore > 1) throw new TypeError('session-fts: invalid minScore')
  return {
    path,
    identity: { userId: config.userId ?? process.env.DSH_MEMORY_USER_ID ?? process.env.DSH_USER_ID ?? process.env.USER ?? 'unknown-user',
      deviceId: config.deviceId ?? process.env.DSH_MEMORY_DEVICE_ID ?? process.env.DSH_DEVICE_ID ?? hostname(),
      profile: config.profile ?? process.env.DSH_PROFILE ?? process.env.DSH_PROFILE_NAME ?? '' },
    sourceId: config.sourceId ?? home,
    busyTimeoutMs: int(config.busyTimeoutMs, 5000, 1, 60000),
    maxPending: int(config.maxPending, 64, 1, 1000),
    queryTimeoutMs: int(config.queryTimeoutMs, 10000, 1, 60000),
    resultCacheSize: int(config.resultCacheSize, 64, 0, 1000),
    resultCacheBytes: int(config.resultCacheBytes, 4 * 1024 * 1024, 1024, 64 * 1024 * 1024),
    refreshIntervalMs: int(config.refreshIntervalMs, 60000, 0, 3600000),
    semantic: {
      enabled: semantic.enabled !== false,
      model: semantic.model ?? 'Xenova/multilingual-e5-small',
      cacheDir: semantic.cacheDir ?? join(home, 'models'),
      loadTimeoutMs: int(semantic.loadTimeoutMs, DEFAULT_LOAD_TIMEOUT_MS, 1, 3_600_000),
      batchSize: int(semantic.batchSize, 8, 1, 64),
      chunkChars: int(semantic.chunkChars, 800, 100, 4000),
      queryCacheSize: int(semantic.queryCacheSize, 64, 0, 1000),
      minScore,
      maxCandidates: int(semantic.maxCandidates, 200, 1, 4000),
    },
    tools: config.indexToolOutput === true,
    defaultDays: int(config.defaultDays, 30, 0, 36500),
    maxResults: int(config.maxResults, 20, 1, 200),
    maxDocChars: int(config.maxDocChars, 20000, 500, 1_000_000),
    includeSubagents: config.includeSubagents === true,
    liveDelayMs: int(config.liveDelayMs, 1500, 100, 60000),
    startupDelayMs: int(config.startupDelayMs, 3000, 0, 600000),
  }
}

/**
 * Parse a date bound. A bare `YYYY-MM-DD` uses Host local time: the start of
 * that day for `from`, its last millisecond for `to`.
 * @param {unknown} value - ISO date, ISO date-time, or epoch milliseconds.
 * @param {'from'|'to'} edge - which bound.
 * @returns {number | undefined} epoch milliseconds.
 */
function parseBound(value, edge) {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value === 'number' && Number.isFinite(value)) return value
  const text = String(value).trim()
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (day) {
    const date = new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]))
    return edge === 'from' ? date.getTime() : date.getTime() + DAY_MS - 1
  }
  const parsed = Date.parse(text)
  if (Number.isNaN(parsed)) throw new SearchInputError(`invalid ${edge} date: ${text}`)
  return parsed
}

class SearchInputError extends Error {}

/**
 * Normalize one search request shared by the page and the agent tool.
 * @param {any} input - request fields.
 * @param {ReturnType<typeof resolveConfig>} config - resolved config.
 * @returns {object} store query.
 */
function normalizeRequest(input, config) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) throw new SearchInputError('request must be an object')
  if (typeof input.query !== 'string' || input.query.length > 500 || input.query.includes('\0')) throw new SearchInputError('query must contain 1–500 characters')
  const mode = input.mode ?? 'fulltext'
  if (!['title', 'fulltext', 'semantic'].includes(mode)) throw new SearchInputError('invalid search mode')
  const { terms, match } = compileQuery(input.query)
  if (match === null) throw new SearchInputError('query must contain at least one letter or digit')
  let from = parseBound(input.from, 'from')
  const to = parseBound(input.to, 'to')
  if (from === undefined && input.days !== undefined && input.days !== null) {
    const days = Number(input.days)
    if (!Number.isFinite(days) || days < 0) throw new SearchInputError('days must be a non-negative number')
    if (days > 0) from = Date.now() - days * DAY_MS
  }
  if (from !== undefined && to !== undefined && from > to) throw new SearchInputError('from must not be after to')
  const roles = Array.isArray(input.roles) ? input.roles.filter(role => ROLES.includes(role)) : undefined
  const limit = Math.min(Math.max(Number.isInteger(input.limit) ? input.limit : config.maxResults, 1), 200)
  const offset = Number.isInteger(input.offset) && input.offset > 0 ? input.offset : 0
  if (offset > 10000) throw new SearchInputError('offset must not exceed 10000')
  return {
    terms,
    query: input.query.trim(),
    mode,
    match,
    from,
    to,
    roles,
    cwd: typeof input.cwd === 'string' && input.cwd !== '' ? input.cwd : undefined,
    includeSubagents: input.includeSubagents === true || (input.includeSubagents === undefined && config.includeSubagents),
    excludeSessionId: typeof input.excludeSessionId === 'string' ? input.excludeSessionId : undefined,
    sort: input.sort === 'recent' ? 'recent' : 'relevance',
    limit,
    offset,
  }
}

async function readJson(req, maxBytes = 64 * 1024) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > maxBytes) throw new SearchInputError('request body too large')
    chunks.push(chunk)
  }
  if (size === 0) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function writeJson(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(body))
}

function formatTime(ms) {
  const date = new Date(ms)
  const pad = n => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function renderToolText(result, request, scopeLabel) {
  const range = request.from === undefined && request.to === undefined
    ? 'all time'
    : `${request.from === undefined ? '…' : formatTime(request.from)} to ${request.to === undefined ? 'now' : formatTime(request.to)}`
  const lines = [
    `${result.totalSessions} session(s), ${result.totalHits} matching message(s)${result.truncated ? ' (capped)' : ''}; `
      + `scope: ${scopeLabel}; range: ${range}.`,
  ]
  if (result.sessions.length === 0) {
    lines.push('No matches. Try fewer or shorter terms, a wider range (days: 0 for all time), or scope "all".')
    return lines.join('\n')
  }
  result.sessions.forEach((session, index) => {
    lines.push('')
    lines.push(`${index + 1 + request.offset}. ${session.title ?? 'untitled'} — session_id ${session.sessionId}`)
    lines.push(`   cwd: ${session.cwd ?? '-'} · ${session.hits} hit(s) · last match ${formatTime(session.lastMatchAt)}`)
    for (const match of session.matches) {
      lines.push(`   - [${match.role} seq ${match.seq} ${formatTime(match.time)}] ${match.snippet}`)
      if (match.reference?.evidenceId) lines.push(`     evidence_id ${match.reference.evidenceId} · device ${match.reference.deviceId} · profile ${match.reference.profile}`)
    }
  })
  const shown = request.offset + result.sessions.length
  if (shown < result.totalSessions) lines.push('', `More sessions match: call again with offset ${shown}.`)
  return lines.join('\n')
}

const TOOL_PARAMETERS = {
  type: 'object',
  properties: {
    mode: { type: 'string', enum: ['title', 'fulltext', 'semantic'], description: 'Search titles, exact message terms (default), or meaning across languages. Semantic mode requires the local index to be ready.' },
    query: {
      type: 'string',
      description: 'Words or phrases to find. Chinese/Japanese/Korean text matches as a literal substring; '
        + 'Latin words also match longer words that start with them. Space-separated terms are ANDed.',
    },
    days: {
      type: 'number',
      description: 'Only messages from the last N days. Omit for the configured default (30); 0 means all time. Ignored when from is set.',
    },
    from: { type: 'string', description: 'Earliest message time, YYYY-MM-DD (local) or ISO date-time.' },
    to: { type: 'string', description: 'Latest message time, YYYY-MM-DD (inclusive, local) or ISO date-time.' },
    scope: {
      type: 'string',
      enum: ['workspace', 'all'],
      description: 'workspace (default): only sessions whose working directory equals the current session\'s; all: every session.',
    },
    roles: {
      type: 'array',
      items: { type: 'string', enum: ROLES },
      description: 'Restrict to message authors. Omit for all indexed roles. "tool" exists only when tool output indexing is enabled.',
    },
    sort: { type: 'string', enum: ['relevance', 'recent'], description: 'Order sessions by best match (default) or latest match.' },
    limit: { type: 'integer', description: 'Sessions per page, 1-50.' },
    offset: { type: 'integer', description: 'Sessions to skip, for paging.' },
  },
  required: ['query'],
  additionalProperties: false,
}

function validateToolArgs(args) {
  if (args === null || typeof args !== 'object' || Array.isArray(args)) throw new SearchInputError('arguments must be an object')
  for (const key of Object.keys(args)) {
    if (!Object.hasOwn(TOOL_PARAMETERS.properties, key)) throw new SearchInputError(`unknown argument: ${key}`)
  }
  if (args.mode !== undefined && !['title', 'fulltext', 'semantic'].includes(args.mode)) throw new SearchInputError('invalid mode')
  if (typeof args.query !== 'string') throw new SearchInputError('query must be a string')
  if (args.scope !== undefined && args.scope !== 'workspace' && args.scope !== 'all') throw new SearchInputError('scope must be workspace or all')
  if (args.limit !== undefined && (!Number.isInteger(args.limit) || args.limit < 1 || args.limit > 50)) {
    throw new SearchInputError('limit must be an integer from 1 to 50')
  }
}

// An empty address allows searching a device without advertising a deep link.
function deviceLinks(config) {
  if (config === undefined) return new Map()
  const devices = config?.devices
  if (!devices || typeof devices !== 'object' || Array.isArray(devices)) throw new TypeError('session-fts: expected crossDevice.devices')
  if (Object.keys(devices).length > 32) throw new TypeError('session-fts: at most 32 devices')
  const links = new Map()
  for (const [id, address] of Object.entries(devices)) {
    if (!id.trim() || id.length > 160 || id.trim() !== id || typeof address !== 'string') throw new TypeError('session-fts: invalid device entry')
    if (address) {
      const url = URL.parse(address)
      if (url?.protocol !== 'https:' || url.username || url.password || /[?#]/.test(address)) {
        throw new TypeError('session-fts: device links require an HTTPS base URL without credentials, query or fragment')
      }
    }
    links.set(id, address)
  }
  return links
}

async function searchDevices(input, config, retrieval, links, signal) {
  const { query, terms, from, to } = normalizeRequest({ query: input?.query, from: input?.from, to: input?.to }, config)
  const { hits } = await retrieval.search({ query, from, to, backend: 'central', requireCentral: true,
    devices: new Set(links.keys()), scope: 'all', limit: 20 }, config.identity, signal)
  const groups = new Map()
  let totalHits = 0
  for (const hit of hits) {
    const { sessionId, deviceId, time, role } = hit
    if (!sessionId || !Number.isFinite(time) || !['user', 'assistant'].includes(role)) continue
    const key = JSON.stringify([deviceId, sessionId])
    let session = groups.get(key)
    if (!session) {
      const local = deviceId === config.identity.deviceId
      const address = links.get(deviceId)
      let href = null
      // The task center accepts only native session links. Legacy IDs remain searchable.
      if (!local && address && /^session-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(sessionId)) {
        const url = new URL(address)
        url.searchParams.set('session', sessionId)
        href = url.href
      }
      session = { deviceId, sessionId, local, href, cwd: hit.cwd, lastMatchAt: time, hits: 0, matches: [] }
      groups.set(key, session)
    }
    session.lastMatchAt = Math.max(session.lastMatchAt, time)
    session.hits++
    totalHits++
    session.matches.push({ id: hit.id, seq: hit.seq, role, time, snippet: makeSnippet(hit.content, terms) })
  }
  return { sessions: [...groups.values()], totalSessions: groups.size, totalHits }
}

export async function apply(ctx, rawConfig) {
  const config = resolveConfig(rawConfig)
  const links = deviceLinks(rawConfig?.crossDevice)
  const optionsKey = JSON.stringify({ tools: config.tools, maxDocChars: config.maxDocChars, identity: config.identity, v: 2 })
  const store = new AsyncFtsStore(config.path, optionsKey, {
    sourceId: config.sourceId,
    busyTimeoutMs: config.busyTimeoutMs,
    maxPending: config.maxPending,
    cacheSize: config.resultCacheSize,
    cacheBytes: config.resultCacheBytes,
  })
  const indexer = new Indexer(ctx, store, config)
  const semantic = new SemanticSearch(config)
  let semanticTimer
  let closed = false
  indexer.onCommit = docs => {
    semantic.dirty(docs)
    if (closed || !config.semantic.enabled || !semantic.requested || !semantic.dirtySinceRefresh || semanticTimer !== undefined) return
    semanticTimer = setTimeout(() => {
      semanticTimer = undefined
      if (semantic.status.phase === 'error') return
      semantic.refresh().catch(error => ctx.logger?.warn?.(`session-fts: semantic indexing failed: ${String(error)}`))
    }, config.liveDelayMs)
    semanticTimer.unref()
  }
  ctx.effect(() => async () => {
    closed = true
    clearTimeout(semanticTimer)
    await indexer.dispose()
    await semantic.close()
    await store.close()
  }, 'session-fts: store')

  ctx.on('session/event', (session) => {
    if (session?.id !== undefined) indexer.touch(session.id)
  })

  ctx.effect(() => {
    const timer = setTimeout(() => {
      indexer.reconcileAll().catch(error => ctx.logger?.warn?.(`session-fts: initial index failed: ${String(error)}`))
    }, config.startupDelayMs)
    const interval = config.refreshIntervalMs > 0 ? setInterval(() => {
      if (indexer.state.phase !== 'indexing') indexer.reconcileAll().catch(error => ctx.logger?.warn?.(`session-fts: scan failed: ${String(error)}`))
    }, config.refreshIntervalMs) : undefined
    interval?.unref()
    return () => { clearTimeout(timer); clearInterval(interval) }
  }, 'session-fts: initial index')

  async function search(input, signal, timeoutMs = config.queryTimeoutMs) {
    const request = normalizeRequest(input, config)
    const exec = { signal, timeoutMs }
    const result = request.mode === 'semantic' ? await semantic.search(request) : request.mode === 'title'
      ? await store.searchTitles(request, exec)
      : await store.search(request, exec)
    for (const session of result.sessions) for (const match of session.matches) {
      match.reference = { ...config.identity, sessionId: session.sessionId, seq: match.seq, time: match.time, workspace: session.cwd, source: 'dsh-native-event' }
      if (Number.isSafeInteger(match.seq)) match.reference.evidenceId = evidenceId(match.reference)
    }
    return { request, result }
  }

  const retrieval = new SessionRetrieval(config.identity, search, { crossDevice: links.size > 0 })
  ctx.provide?.('sessionRetrieval', retrieval)

  ctx.effect(() => ctx.tools.register({
    name: 'session_fts_search',
    description: 'Search earlier sessions by title, exact terms, or multilingual meaning (local index). '
      + 'filters by time range (default: last 30 days), and returns each matching session with dated snippets. '
      + 'Defaults to sessions in the current working directory and excludes the current session.',
    parameters: TOOL_PARAMETERS,
    timeoutMs: 60_000,
    isConcurrencySafe: () => true,
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args, exec) {
      validateToolArgs(args)
      const header = exec.agent?.session?.header
      const scope = args.scope ?? 'workspace'
      if (scope === 'workspace' && header?.cwd === undefined) {
        throw new SearchInputError('the current session has no working directory; use scope "all"')
      }
      const { request, result } = await search({
        ...args,
        days: args.from === undefined && args.days === undefined ? config.defaultDays : args.days,
        cwd: scope === 'workspace' ? header.cwd : undefined,
        excludeSessionId: exec.agent?.session?.id,
        limit: args.limit ?? Math.min(config.maxResults, 10),
      })
      return renderToolText(result, request, scope === 'workspace' ? header.cwd : 'all sessions')
    },
  }), 'session-fts: tool')

  // Route admission moved between releases: 0.2.x exposes
  // `connection.requestRejection` and lets the plugin answer a rejected request
  // itself; 0.3.x exposes `connection.admit` and enforces admission on the route
  // through `auth` (default `required`) before the handler runs. Probe the
  // capability instead of pinning one release, so a single build serves both.
  ctx.inject(['webServer'], (routeCtx) => {
    const routeConnection = () => typeof routeCtx.get === 'function'
      ? routeCtx.get('connection') ?? routeCtx.connection
      : routeCtx.connection
    const legacyAdmission = typeof routeConnection()?.requestRejection === 'function'
    const fence = (req, peer) => requestRejection(req, routeConnection, peer)
    routeCtx.effect(() => routeCtx.webServer.register({
      kind: 'prefix',
      path: ROUTE,
      // Releases that no longer hand the decision to the plugin still admit the
      // caller through the route's own `auth` gate before the handler runs.
      ...(legacyAdmission ? {} : { auth: 'required' }),
      handler: async (req, res, peer) => {
        const rejection = fence(req, peer)
        if (rejection !== undefined) {
          writeJson(res, rejection, { ok: false, error: 'forbidden' })
          return
        }
        const url = new URL(req.url ?? '/', 'http://localhost')
        const action = url.pathname.slice(url.pathname.indexOf(ROUTE) + ROUTE.length).replace(/^\/+/, '')
        try {
          if ((action === 'search' || action === 'central') && req.method === 'POST') {
            const controller = new AbortController()
            const disconnected = () => { if (!res.writableEnded) controller.abort() }
            res.once?.('close', disconnected)
            try {
              if (action === 'central') {
                if (peer?.principal?.kind !== 'owner' || peer.signal?.aborted !== false) return writeJson(res, 403, { ok: false, error: 'forbidden' })
                if (!links.size) return writeJson(res, 403, { ok: false, error: 'cross_device_disabled' })
                const signal = AbortSignal.any([controller.signal, peer.signal])
                const value = await searchDevices(await readJson(req), config, retrieval, links, signal)
                if (!signal.aborted) writeJson(res, 200, { ok: true, value })
                return
              }
              const { request, result } = await search(await readJson(req), controller.signal)
              const source = routeCtx.get('botTeamTaskSearch')
              const tasks = source && !request.offset ? searchTasks(source.list(), request) : []
              if (!controller.signal.aborted && !peer?.signal?.aborted) writeJson(res, 200, { ok: true, value: { ...result, tasks } })
            } finally { res.removeListener?.('close', disconnected) }
          } else if (action === 'task' && req.method === 'POST') {
            const key = await readJson(req)
            const allowed = routeCtx.get('botTeamTaskSearch')?.list().some(task =>
              task.groupId === key?.groupId && task.id === key?.id)
            writeJson(res, 200, { ok: true, value: allowed === true && !peer?.signal?.aborted })
          } else if (action === 'status' && req.method === 'GET') {
            writeJson(res, 200, {
              ok: true,
              value: {
                ...await store.stats(),
                indexing: indexer.state,
                semantic: semantic.status,
                crossDevice: retrieval.crossDevice,
                path: config.path,
                indexToolOutput: config.tools,
                defaultDays: config.defaultDays,
                workspaces: await store.workspaces(),
              },
            })
          } else if (action === 'reindex' && req.method === 'POST') {
            const body = await readJson(req)
            const job = body?.full === true ? indexer.rebuild() : indexer.reconcileAll()
            job.catch(error => ctx.logger?.warn?.(`session-fts: reindex failed: ${String(error)}`))
            writeJson(res, 202, { ok: true, value: { started: true } })
          } else {
            writeJson(res, 404, { ok: false, error: 'not found' })
          }
        } catch (error) {
          const status = error instanceof SearchInputError || error instanceof SyntaxError ? 400 : 500
          if (action === 'search' && error?.code === 'semantic_not_ready') {
            if (!peer?.signal?.aborted && !res.destroyed) writeJson(res, 202, { ok: true, value: { pending: 'semantic' } })
          } else if (action === 'central') {
            if (!peer?.signal?.aborted && !res.destroyed) writeJson(res, status === 400 ? 400 : 503,
              { ok: false, error: status === 400 ? 'invalid_search' : 'central_unavailable' })
          } else writeJson(res, status, { ok: false, error: String(error?.message ?? error) })
        }
      },
    }), 'session-fts: route')
  })
  // Register routes and tools synchronously so the Host sees them as soon as
  // this entry starts; storage readiness is awaited last.
  await store.ready
  // Cordis collects the resolved async return as a cleanup effect.
  // Resources are already owned by ctx.effect; do not return runtime state.
}
