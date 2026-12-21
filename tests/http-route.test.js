import test from 'node:test'
import { EventEmitter } from 'node:events'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {apply} from '../index.js'
import { SemanticSearch } from '../host/semantic.js'

test('actual status route admits the new core and refuses auth failures without escaping as HTTP400',async t=>{
 const root=mkdtempSync(join(tmpdir(),'fts-http-auth-')),disposers=[];let route,connection;
 const tasks=[{groupId:'g',id:'t'}];
 const ctx={sessions:{get:()=>undefined},sessionQuery:{listSessions:async()=>[]},tools:{register:()=>()=>{}},
  get:name=>name==='botTeamTaskSearch'?{list:()=>tasks}:undefined,on:()=>{},effect(fn){const d=fn();if(typeof d==='function')disposers.push(d)},
  inject(names,fn){if(names.includes('webServer'))fn({...ctx,get connection(){return connection},
   webServer:{register(value){route=value;return()=>{route=undefined}}}})}};
 t.after(async()=>{for(const d of disposers.reverse())await d();assert(root.startsWith(join(tmpdir(),'fts-http-auth-')));rmSync(root,{recursive:true,force:true})});
 await apply(ctx,{path:join(root,'search.sqlite'),startupDelayMs:600000,refreshIntervalMs:0,semantic:{enabled:false}});
 const peer={principal:{kind:'owner'},signal:new AbortController().signal};
 const cases=[[{admit:()=>({peer})},200],[{admit:()=>({rejection:401})},403],[{admit:()=>({rejection:403})},403],
  [{admit:()=>({rejection:503})},403],[{admit(){throw new Error('fixture')}},403],[{},403],
  [{admit:()=>null},403],[{requestRejection:()=>undefined},200],[{requestRejection:()=>403},403]];
 for(const [next,status] of cases){connection=next;let actual,body;
  const res={writeHead(code){actual=code},end(data){body=JSON.parse(data)}};
  await route.handler({method:'GET',url:'/session-fts/api/status',headers:{host:'dsh.example',origin:'https://dsh.example'}},res, next.admit && status===200 ? peer : undefined);
  assert.equal(actual,status);assert.equal(body.ok,status===200);
 }
 connection={admit:()=>({peer})};
 async function open(groupId){
  let reply;
  await route.handler({method:'POST',url:'/session-fts/api/task',headers:{host:'dsh.example',origin:'https://dsh.example'},
   async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify({groupId,id:'t'}))}},
   {writeHead(status){assert.equal(status,200)},end(data){reply=JSON.parse(data)}},peer);
  return reply.value;
 }
 assert.equal(await open('g'),true);
 assert.equal(await open('other'),false);
 tasks.length=0;
 assert.equal(await open('g'),false);
})

async function deviceRoute(t, devices, connection = { admit() {} }) {
  const root = mkdtempSync(join(tmpdir(), 'fts-central-'))
  const identity = { userId: 'u', deviceId: 'desktop', profile: 'p' }
  const disposers = []
  let route, retrieval
  const ctx = {
    sessions: {}, sessionQuery: { listSessions: async () => [] }, tools: { register: () => () => {} },
    provide(name, service) { if (name === 'sessionRetrieval') retrieval = service },
    on() {}, effect(fn) { disposers.push(fn()) },
    inject(names, fn) {
      if (names.includes('webServer')) fn({ ...ctx, connection,
        webServer: { register(value) { route = value; return () => { route = undefined } } } })
    },
  }
  t.after(async () => {
    for (const dispose of disposers.reverse()) await dispose?.()
    assert.ok(root.startsWith(join(tmpdir(), 'fts-central-')))
    rmSync(root, { recursive: true, force: true })
  })
  await apply(ctx, { ...identity, crossDevice: devices && { devices }, path: join(root, 'search.sqlite'),
    startupDelayMs: 600000, refreshIntervalMs: 0, semantic: { enabled: false } })
  const post = async (body, kind = 'owner', action = 'central') => {
    const req = { method: 'POST', url: `/session-fts/api/${action}`, headers: {},
      async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify(body)) } }
    const res = Object.assign(new EventEmitter(), {
      writeHead(status) { this.status = status }, end(data) { this.body = JSON.parse(data) },
    })
    await route.handler(req, res, kind === null ? undefined : { principal: { kind }, signal: new AbortController().signal })
    return { status: res.status, ...res.body }
  }
  return { retrieval, post, identity }
}

test('model loading accepts a bounded integer timeout', async () => {
  for (const loadTimeoutMs of [0, -1, 1.5, 3_600_001, '30']) {
    await assert.rejects(apply({}, { semantic: { loadTimeoutMs } }), /invalid integer configuration/)
  }
})

test('only a warming semantic worker returns a pending search', async t => {
  const { post } = await deviceRoute(t)
  const search = () => post({ query: 'hello', mode: 'semantic' }, 'owner', 'search')
  assert.equal((await search()).status, 500, 'disabled semantic search must not ask the page to wait')
  t.mock.method(SemanticSearch.prototype, 'search', () => {
    throw Object.assign(new Error('loading'), { code: 'semantic_not_ready' })
  })
  assert.deepEqual(await search(), { status: 202, ok: true, value: { pending: 'semantic' } })
  SemanticSearch.prototype.search.mock.mockImplementation(() => { throw new Error('model unavailable') })
  assert.deepEqual(await search(), { status: 500, ok: false, error: 'model unavailable' })
})

test('device search needs explicit devices and valid HTTPS destinations', async t => {
  for (const devices of [undefined, {}]) {
    const { post } = await deviceRoute(t, devices)
    assert.equal((await post({ query: 'hello' })).status, 403)
  }
  await assert.rejects(deviceRoute(t, { ['a'.repeat(161)]: '' }), /invalid device/)
  await assert.rejects(deviceRoute(t, Object.fromEntries(Array.from({ length: 33 }, (_, i) => [i, '']))), /32 devices/)
  const legacy = await deviceRoute(t, { desktop: '' }, { requestRejection() {} })
  assert.equal((await legacy.post({ query: 'hello' }, null)).status, 403)
  for (const address of ['http://example.test', 'https://u@example.test', 'https://example.test/?x', 'javascript:void(0)']) {
    await assert.rejects(deviceRoute(t, { laptop: address }), /HTTPS/)
  }
})

test('central search isolates owners, device IDs, profiles and times without local fallback', async t => {
  const { retrieval, post, identity } = await deviceRoute(t, { desktop: '', laptop: 'https://example.test/dsh/' })
  const sessionId = 'session-00000000-0000-0000-0000-000000000012'
  const request = { query: 'hello', from: 1000, to: 2000, userId: 'other', devices: ['extra'], cwd: '/tmp', limit: 500 }
  assert.equal((await post(request, 'guest')).status, 403)
  assert.equal((await post({ ...request, to: 0 })).status, 400)
  assert.equal((await post(request)).status, 503)
  const hit = { ...identity, id: 'm', sessionId, role: 'user', seq: null, time: 1000, content: 'hello', href: 'https://invalid.test/' }
  let sent
  const remove = retrieval.registerRemote({ identity, async search(input) {
    sent = input
    return { hits: [hit, { ...hit, id: 'b', deviceId: 'laptop' }, { ...hit, id: 'c', deviceId: 'laptop', sessionId: sessionId.slice(8) },
      { ...hit, id: 'd', userId: 'other' }, { ...hit, id: 'e', profile: 'other' }, { ...hit, id: 'f', time: 999 },
      { ...hit, id: 'g', deviceId: 'extra' }, { ...hit, id: 'h', role: 'tool' }, hit] }
  } })
  const { status, value } = await post(request)
  assert.equal(status, 200)
  assert.deepEqual([sent.scope, sent.limit, sent.cwd, sent.userId], ['all', 20, undefined, undefined])
  assert.equal(value.totalHits, 3)
  assert.deepEqual(value.sessions.map(s => [s.deviceId, s.local, s.href]), [
    ['desktop', true, null], ['laptop', false, `https://example.test/dsh/?session=${sessionId}`], ['laptop', false, null],
  ])
  assert.equal(value.sessions[0].matches[0].snippet, 'hello')
  remove()
  retrieval.registerRemote({ identity, async search() { throw new Error('hidden detail') } })
  assert.deepEqual(await post(request), { status: 503, ok: false, error: 'central_unavailable' })
})
