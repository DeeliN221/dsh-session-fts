import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { fork } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'
import { SemanticSearch } from '../host/semantic.js'

function fixture(t, overrides = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'semantic-'))
  const path = join(dir, 'fts.sqlite')
  const db = new DatabaseSync(path)
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE sessions(id TEXT PRIMARY KEY,cwd TEXT,title TEXT,created_at INTEGER,updated_at INTEGER,origin TEXT);
    CREATE TABLE events(id INTEGER PRIMARY KEY,session_id TEXT,seq INTEGER,role TEXT,time INTEGER,text TEXT);`)
  const config = { path, semantic: { enabled: true, model: 'test', cacheDir: join(dir,'models'),
    batchSize: 2, chunkChars: 20, queryCacheSize: 2, minScore: .5, maxCandidates: 20, ...overrides } }
  const semantic = new SemanticSearch(config)
  t.after(async () => { await semantic.close(); db.close(); rmSync(dir, { recursive: true, force: true }) })
  const add = (id, text, cwd = '/a', role = 'user', origin = null, time = 10) => {
    db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?,?)').run(String(id),cwd,`Title ${id}`,1,time,origin)
    db.prepare('INSERT INTO events VALUES(?,?,?,?,?,?)').run(id,String(id),id,role,time,text)
  }
  const query = (extra = {}) => semantic.search({ query: '苹果', terms: [], offset: 0, limit: 20, sort: 'relevance', ...extra })
  return { semantic, db, add, query, config, dir }
}

test('native cosine KNN, grouping, prefilters, live deletes and metadata', async t => {
  const f = fixture(t, { maxCandidates: 1 })
  f.add(1,'apple','/wrong')
  f.add(2,'apple','/a')
  f.add(3,'banana','/a')
  f.add(4,'apple','/a','assistant','subagent',30)
  await assert.rejects(f.query(), { code: 'semantic_not_ready', message: /not ready/ })
  await f.semantic.refresh()
  assert.equal(f.semantic.status.phase,'ready')
  assert.equal(f.semantic.status.indexed,4)
  assert.equal(statSync(`${f.config.path}.semantic.sqlite`).mode & 0o777,0o600)
  const result = await f.query({ cwd: '/a' })
  assert.equal(result.sessions[0].sessionId,'2')
  assert.equal(result.sessions[0].matches[0].snippet,'apple')
  assert.equal((await f.query({ roles: [] })).totalHits,0)
  assert.equal((await f.query({ cwd:'/a',roles:['assistant'] })).totalHits,0)
  assert.equal((await f.query({ cwd:'/a',roles:['assistant'],includeSubagents:true })).sessions[0].sessionId,'4')
  assert.equal((await f.query({ cwd:'/a',from:20 })).totalHits,0)
  assert.equal((await f.query({ cwd:'/a',to:5 })).totalHits,0)
  assert.equal((await f.query({ cwd:'/a',excludeSessionId:'2' })).totalHits,0)
  f.db.exec("UPDATE sessions SET title='Renamed' WHERE id='2'")
  assert.equal((await f.query({ cwd:'/a' })).sessions[0].title,'Renamed')
  f.db.exec("UPDATE events SET text='banana' WHERE id=2")
  assert.equal((await f.query({ cwd:'/a' })).totalHits,0)
  f.db.exec('DELETE FROM events WHERE id=1')
  assert.equal((await f.query()).totalHits,0)
  await f.semantic.refresh()
  const derived = new DatabaseSync(`${f.config.path}.semantic.sqlite`)
  assert.equal(derived.prepare('SELECT count(*) AS n FROM semantic_documents WHERE event_id=1').get().n,0)
  derived.close()
})

test('an empty index returns no hits and the first pending document waits for publication', { timeout: 10_000 }, async t => {
  const f = fixture(t)
  await f.semantic.refresh()
  assert.equal((await f.query()).totalHits, 0)
  f.add(1, 'apple')
  const firstBatch = new Promise(resolve => {
    const observe = message => {
      if (message.status?.phase !== 'indexing') return
      f.semantic.worker.off('message', observe)
      resolve(message.status)
    }
    f.semantic.worker.on('message', observe)
  })
  const refresh = f.semantic.refresh()
  const status = await firstBatch
  assert.equal(status.indexed, 0)
  assert.equal(status.ready, false)
  await assert.rejects(f.query(), { code: 'semantic_not_ready' })
  await refresh
  assert.equal((await f.query()).totalHits, 1)
})

test('persistent hash/model cache, query LRU, chunk batching and restart recovery', async t => {
  const f = fixture(t)
  const log = join(f.dir,'embed.log')
  process.env.SEMANTIC_EMBED_LOG = log
  t.after(() => { delete process.env.SEMANTIC_EMBED_LOG })
  f.add(1,'apple '.repeat(15))
  f.add(2,'banana')
  await f.semantic.refresh()
  await f.query()
  await f.query()
  let calls = readFileSync(log,'utf8').trim().split('\n').map(JSON.parse)
  assert.ok(calls.every(batch => batch.length <= 2))
  assert.equal(calls.flat().filter(text=>text.startsWith('query:')).length,1)
  const passages = calls.flat().filter(text=>text.startsWith('passage:')).length
  await f.semantic.close()
  const restarted = new SemanticSearch(f.config)
  t.after(() => restarted.close())
  await restarted.refresh()
  calls = readFileSync(log,'utf8').trim().split('\n').map(JSON.parse)
  assert.equal(calls.flat().filter(text=>text.startsWith('passage:')).length,passages)
  assert.equal((await restarted.search({ query:'apple' })).sessions[0].hits,1)
  await restarted.close()
  const changed = new SemanticSearch({ ...f.config, semantic:{ ...f.config.semantic, model:'changed' } })
  t.after(() => changed.close())
  await assert.rejects(changed.refresh(), /model or chunk settings differ/)
  calls = readFileSync(log,'utf8').trim().split('\n').map(JSON.parse)
  assert.equal(calls.flat().filter(text=>text.startsWith('passage:')).length,passages)
})

test('model errors propagate, crash rejects pending work, teardown aborts warmup', async t => {
  const f = fixture(t,{ model:'fail' })
  await assert.rejects(f.semantic.refresh(),/Model unavailable/)
  assert.equal(f.semantic.status.phase,'error')
  const retry = f.query()
  const retryFailed = assert.rejects(f.semantic.refreshing, /Model unavailable/)
  await assert.rejects(retry, { code: 'semantic_not_ready' })
  await retryFailed
  assert.match(f.semantic.status.error, /Model unavailable/)
  const slow = new SemanticSearch({ ...f.config, semantic:{ ...f.config.semantic,model:'hang' } })
  const pending = slow.refresh()
  const rejected = assert.rejects(pending,/closed/)
  await slow.close()
  await rejected
  const crash = new SemanticSearch({ ...f.config, semantic:{ ...f.config.semantic,model:'hang' } })
  t.after(()=>crash.close())
  const crashed = assert.rejects(crash.refresh(),/exited unexpectedly/)
  await crash.worker.terminate()
  await crashed
  assert.equal(crash.status.phase,'error')
})

test('a stalled model times out before acquiring a lease and a fresh worker can retry', { timeout: 10_000 }, async t => {
  const f = fixture(t, { model: 'hang', loadTimeoutMs: 1200 })
  f.add(1, 'apple')
  t.mock.timers.enable({ apis: ['setTimeout'] })
  try {
    assert.equal(f.semantic.status.phase, 'idle')
    const request = f.query()
    assert.equal(f.semantic.status.phase, 'loading')
    const worker = f.semantic.worker
    const loading = new Promise(resolve => worker.once('message', resolve))
    const exit = new Promise(resolve => worker.once('exit', resolve))
    await assert.rejects(request, { code: 'semantic_not_ready' })
    assert.equal((await loading).status.phase, 'loading')
    const failed = assert.rejects(f.semantic.refreshing, /model loading timed out/)
    t.mock.timers.tick(1199)
    assert.equal(f.semantic.status.phase, 'loading')
    t.mock.timers.tick(1)
    assert.equal(f.semantic.status.phase, 'error')
    await failed
    assert.equal(f.semantic.status.errorCode, 'semantic_load_timeout')
    assert.equal(f.semantic.refreshing, null)
    assert.equal(f.semantic.worker, null)
    assert.equal(existsSync(`${f.config.path}.semantic.sqlite.lock`), false)
    f.config.semantic.model = 'test'
    await assert.rejects(f.query(), { code: 'semantic_not_ready' })
    assert.equal(f.semantic.status.phase, 'loading')
    assert.equal(f.semantic.status.error, null)
    await Promise.all([exit, f.semantic.refreshing])
    t.mock.timers.tick(1200)
    assert.equal(f.semantic.status.phase, 'ready')
    assert.equal((await f.query()).totalHits, 1)
  } finally {
    t.mock.timers.reset()
  }
})

test('foreign databases are rejected without schema changes', async t => {
  const f=fixture(t)
  const foreign=new DatabaseSync(`${f.config.path}.semantic.sqlite`)
  foreign.exec('CREATE TABLE precious(value TEXT); INSERT INTO precious VALUES(\'keep\')')
  foreign.close()
  await assert.rejects(f.semantic.refresh(),/unrelated database/)
  const verify=new DatabaseSync(`${f.config.path}.semantic.sqlite`)
  assert.equal(verify.prepare('SELECT value FROM precious').get().value,'keep')
  assert.equal(verify.prepare('PRAGMA application_id').get().application_id,0)
  verify.close()
})

function childSearch(config, log) {
  const env = { ...process.env, SEMANTIC_PROCESS_CONFIG: JSON.stringify(config),
    SEMANTIC_EMBED_LOG: log, SEMANTIC_EMBED_DELAY: '80' }
  delete env.NODE_TEST_CONTEXT
  const child = fork(fileURLToPath(new URL('./semantic-process.js', import.meta.url)), [], {
    env, execArgv: ['--import',fileURLToPath(new URL('./semantic-preload.js',import.meta.url))],
    stdio: ['ignore','ignore','pipe','ipc'] })
  let nextId = 0
  let status = {}
  let stderr = ''
  const pending = new Map()
  child.stderr.on('data', chunk => { stderr += chunk })
  child.on('message', message => {
    if (message.status) { status = message.status; return }
    const request = pending.get(message.id)
    if (!request) return
    pending.delete(message.id)
    if (message.error) request.reject(new Error(message.error))
    else request.resolve(message.result)
  })
  const exited = new Promise(resolve => child.on('exit', (code,signal) => {
    for (const request of pending.values()) request.reject(new Error(`child exited ${code}/${signal}: ${stderr}`))
    pending.clear()
    resolve()
  }))
  function request(type, query) {
    return new Promise((resolve,reject) => {
      const id = ++nextId
      pending.set(id,{resolve,reject})
      child.send({id,type,query})
    })
  }
  return { request, get status() { return status },
    async kill() { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); await exited },
    async close() {
      if (child.connected) await request('close')
      await exited
    } }
}
async function until(condition, message) {
  const deadline = Date.now() + 20_000
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`Timed out: ${message}`)
    await new Promise(resolve => setTimeout(resolve,20))
  }
}

test('first refresh waits for a reader during cache initialization', { timeout: 10_000 }, async t => {
  const f = fixture(t)
  f.add(1, 'apple')
  const path = `${f.config.path}.semantic.sqlite`
  const reader = new DatabaseSync(path)
  const probe = new DatabaseSync(path, { readOnly: true })
  try {
    reader.exec('BEGIN; SELECT * FROM sqlite_master')
    const refresh = f.semantic.refresh().catch(error => error)
    // A pending exclusive writer blocks new readers even while the first reader holds its lock.
    await until(() => {
      if (f.semantic.status.phase === 'error') return true
      try { probe.exec('SELECT * FROM sqlite_master') }
      catch (error) { if (error.errcode === 5) return true; throw error }
      return false
    }, 'writer to request exclusive access')
    reader.exec('COMMIT')
    const error = await refresh
    if (error) throw error
    assert.equal((await f.query()).totalHits, 1)
  } finally { probe.close(); reader.close() }
})

test('a cache initialization lock timeout allows retry in the same worker', { timeout: 10_000 }, async t => {
  const f = fixture(t)
  f.add(1, 'apple')
  const path = `${f.config.path}.semantic.sqlite`
  const reader = new DatabaseSync(path)
  try {
    reader.exec('BEGIN; SELECT * FROM sqlite_master')
    await assert.rejects(f.semantic.refresh(), /database is locked/)
    assert.equal(existsSync(`${path}.lock`), false)
  } finally { reader.close() }
  const worker = f.semantic.worker
  await f.semantic.refresh()
  assert.equal(f.semantic.worker, worker)
  assert.equal((await f.query()).totalHits, 1)
})

test('separate processes serialize refresh, query while waiting, recover killed owner and preserve identity', { timeout: 30_000 }, async t => {
  const f = fixture(t, { maxCandidates: 200 })
  f.add(1,'apple')
  f.add(2,'banana')
  const log = join(f.dir,'process-embeddings.log')
  const a = childSearch(f.config,log)
  const b = childSearch(f.config,log)
  let c, reader
  try {
    await Promise.all([a.request('refresh'),b.request('refresh')])
    const calls = readFileSync(log,'utf8').trim().split('\n').map(JSON.parse).flat()
    assert.equal(calls.filter(text => text.startsWith('passage:')).length,2,'each document embedded once across processes')
    assert.equal((await b.request('search',{query:'apple'})).sessions[0].sessionId,'1')
    f.add(3,'apple '.repeat(100))
    const ownerRefresh = a.request('refresh')
    const ownerFailure = assert.rejects(ownerRefresh,/child exited/)
    const lockPath = `${f.config.path}.semantic.sqlite.lock`
    await until(() => existsSync(lockPath),'owner has acquired refresh lease')
    const followerRefresh = b.request('refresh')
    await until(() => b.status.phase === 'waiting','follower is waiting for owner')
    assert.equal(b.status.ready,true)
    assert.equal((await b.request('search',{query:'apple'})).sessions[0].sessionId,'1','reader serves while writer is active')
    reader = childSearch(f.config,log)
    const readerRefresh = assert.rejects(reader.request('refresh'),/child exited/)
    await until(() => reader.status.phase === 'waiting' && reader.status.ready,'fresh follower opens the shared cache read-only')
    assert.equal((await reader.request('search',{query:'apple'})).sessions[0].sessionId,'1')
    await reader.kill()
    await readerRefresh
    // The owner has committed some unpublished chunks and is in another batch.
    await a.kill()
    await ownerFailure
    await followerRefresh
    assert.equal((await b.request('search',{query:'apple'})).totalSessions,2)
    const derived = new DatabaseSync(`${f.config.path}.semantic.sqlite`)
    assert.equal(derived.prepare('SELECT count(*) AS n FROM semantic_documents').get().n,3)
    assert.equal(derived.prepare('SELECT count(*) AS n FROM semantic_chunks c LEFT JOIN semantic_documents d ON d.event_id=c.event_id WHERE d.event_id IS NULL').get().n,0)
    derived.close()
    c = childSearch({...f.config,semantic:{...f.config.semantic,model:'different-model'}},log)
    await assert.rejects(c.request('refresh'),/model or chunk settings differ/)
    assert.equal((await b.request('search',{query:'apple'})).totalSessions,2,'conflicting model never resets active cache')
    await b.close()
    assert.equal(existsSync(lockPath),false,'graceful shutdown releases lease')
  } finally {
    await a.kill()
    await b.kill()
    if (c) await c.kill()
    if (reader) await reader.kill()
  }
})

test('query queue stays bounded while refresh yields between batches', async t => {
  const f=fixture(t)
  f.add(1,'apple')
  await f.semantic.refresh()
  f.add(2,'apple '.repeat(100))
  const refresh=f.semantic.refresh()
  const results=await Promise.allSettled(Array.from({length:12},()=>f.query()))
  assert.ok(results.some(r=>r.status==='rejected' && /queue is full/.test(r.reason.message)))
  assert.ok(results.some(r=>r.status==='fulfilled'))
  await refresh
})

test('native FTS generation cursor embeds append only and repairs destructive rebuild',async t=>{
  const {FtsStore}=await import('../host/store.js')
  const dir=mkdtempSync(join(tmpdir(),'semantic-native-')),path=join(dir,'fts.sqlite')
  const store=new FtsStore(path,'native')
  const semantic=new SemanticSearch({path,semantic:{enabled:true,model:'test',cacheDir:join(dir,'models'),batchSize:2,chunkChars:100,queryCacheSize:2,minScore:0,maxCandidates:20}})
  t.after(async()=>{await semantic.close();store.close();rmSync(dir,{recursive:true,force:true})})
  const row={id:'s',cwd:'/a',parent:null,origin:null,title:'source',created_at:1,updated_at:10,stamp:'one',indexed_seq:1}
  store.commit(row,[{seq:1,role:'user',time:10,text:'apple'}]);await semantic.refresh();assert.equal(semantic.status.done,1)
  await semantic.refresh();assert.equal(semantic.status.done,0)
  store.commit({...row,indexed_seq:2,stamp:'two'},[{seq:2,role:'user',time:11,text:'banana'}]);await semantic.refresh();assert.equal(semantic.status.done,1);assert.equal(semantic.status.indexed,2)
  store.clear();store.commit(row,[{seq:1,role:'user',time:10,text:'banana'}]);await semantic.refresh();assert.equal(semantic.status.indexed,1)
  const result=await semantic.search({query:'banana',offset:0,limit:10});assert.equal(result.sessions[0].matches[0].snippet,'banana')
})
