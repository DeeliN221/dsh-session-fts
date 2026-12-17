// Run with React 18, React DOM 18 and Playwright on NODE_PATH, and Chromium installed.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { searchTasks } from '../host/tasks.js'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setContent('<style>:root{--dsw-alias-bg-base:white;--dsw-alias-label-primary:#222;--dsw-alias-label-secondary:#555}</style><base href="https://example.test/"><input id="editor"><main></main>')
  for (const pkg of ['react', 'react-dom']) {
    await page.addScriptTag({ path: join(dirname(require.resolve(pkg)), `umd/${pkg}.production.min.js`) })
  }
  const rows = ['a', 'b'].map((groupId, i) => ({ groupId, id: 'T-42', title: '同步', branch: 'fix/sync',
    groupTitle: i ? '乙组' : '甲组', status: i ? 'in_progress' : 'delivered', updatedAt: Date.now() - i * 1000 }))
  await page.exposeFunction('searchRows', query => searchTasks(rows, query))
  await page.evaluate(() => {
    const dicts = {}
    window.opened = []
    window.remoteQueries = []
    window.semanticQueries = 0
    window.semantic = { phase: 'indexing', ready: true, indexed: 1, total: 2 }
    window.open = (...args) => { window.remoteTab = args }
    window.seq = 52
    window.answered = false
    window.allowed = true
    window.fetch = async (url, options) => {
      const { pathname, searchParams } = new URL(url, document.baseURI)
      const body = options.body && JSON.parse(options.body)
      const response = data => Response.json({ ok: true, ...data })
      if (pathname.endsWith('/status')) return response({ value: { crossDevice: true, semantic: window.semantic, workspaces: [], sessions: 0, documents: 0 } })
      if (pathname.endsWith('/central')) {
        window.remoteQueries.push(body)
        if (body.query === 'offline') return response({ ok: false, error: 'central_unavailable' })
        const time = Date.now()
        const id = 'session-00000000-0000-0000-0000-000000000012'
        const matches = [{ id: 'm', role: 'user', time, seq: null, snippet: `同步 ${body.query}` }]
        const sessions = ['desktop', 'laptop'].map((deviceId, i) => ({ deviceId, sessionId: id,
          cwd: '/projects/example', local: false, href: i ? `https://example.test/?session=${id}` : null,
          lastMatchAt: time, hits: 1, matches }))
        return response({ value: { totalHits: 2, totalSessions: 2, sessions } })
      }
      if (pathname.endsWith('/search') && body.mode === 'semantic') window.semanticQueries++
      if (pathname.endsWith('/search')) return response({ value: { tasks: await window.searchRows(body), totalHits: 0, totalSessions: 0, sessions: [] } })
      if (pathname.endsWith('/task')) return response({ value: window.allowed && body.groupId === 'b' && body.id === 'T-42' })
      if (pathname === '/api/bot-team.action' && body.action === 'interaction.list') {
        const { groupId } = body.payload
        return response({ result: { epoch: 1, revision: Number(window.answered), interactions: window.answered ? [] : [{ groupId, state: 'pending', kind: groupId === 'a' ? 'approval' : 'question', membershipId: 'm', sessionId: 's', conversationId: 'c' }] } })
      }
      if (pathname === '/api/bot-team.messages') {
        const groupId = searchParams.get('groupId')
        const message = { groupId, seq: window.seq, conversationId: 'c', status: 'pending', author: { type: 'bot', membershipId: 'm' }, meta: { taskId: 'T-42', execution: { sessionId: 's' } } }
        if (searchParams.get('limit') === '50') {
          const older = searchParams.get('beforeSeq') === '3'
          return response({ currentConversationId: 'c', hasMore: !older, messages: older ? [{ ...message, seq: 2 }]
            : Array.from({ length: 50 }, (_, i) => ({ groupId, seq: 3 + i, conversationId: 'c', author: { type: 'human' } })) })
        }
        return response({ currentConversationId: 'c', messages: window.seq > Number(searchParams.get('afterSeq')) ? [message] : [] })
      }
      throw new Error(pathname)
    }
    window.__ModuleLoader__ = { load(spec) {
      spec.factory(() => React).apply({
        effect: fn => fn(),
        locale: { register: (_, lang, dict) => { dicts[lang] = dict }, bind: () => key => dicts.zh[key], subscribe: () => () => {}, getSnapshot: () => 'zh' },
        get: name => name === 'uiWorkspace' ? { registerSearchHandler(fn) { window.showSearch = fn } }
          : { open(key) { window.opened.push(key); return true } },
        slots: { inject: (_, fn) => fn(), register(meta, Page) {
          if (meta.id !== 'session-fts-dialog') return
          const props = meta.inject()
          const { subscribe, getSnapshot } = props.hooks.search
          props.useSearch = selector => selector(React.useSyncExternalStore(subscribe, getSnapshot))
          ReactDOM.createRoot(document.querySelector('main')).render(React.createElement(Page, props))
        } },
      })
    } }
  })
  await page.addScriptTag({ path: fileURLToPath(new URL('../client.js', import.meta.url)) })
  const input = page.locator('.sfts-input')
  const tasks = page.locator('section .sfts-hit')
  const open = async query => {
    await page.focus('#editor')
    await page.waitForFunction(() => window.showSearch())
    await input.fill(query)
    await page.getByText(/等你答复/).waitFor()
    assert.match(await tasks.first().innerText(), /甲组\s*待验收 · fix\/sync/)
    assert.match(await tasks.nth(1).innerText(), /乙组\s*等你答复\s*执行中/)
    assert.equal(await page.getByRole('button', { name: '刷新结果' }).locator('svg').count(), 1)
  }
  await open('同步')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.evaluate(() => { window.answered = true })
  await page.getByText(/等你答复/).waitFor({ state: 'hidden' })
  assert.equal(await tasks.nth(1).evaluate(el => el === document.activeElement), true)
  await page.evaluate(() => { window.answered = false; window.seq++ })
  rows[1].updatedAt += 2000
  await page.getByText(/有新消息/).waitFor()
  assert.equal(await tasks.nth(1).evaluate(el => el === document.activeElement), true)
  if (process.env.SCREENSHOT) await page.locator('dialog').screenshot({ path: process.env.SCREENSHOT })
  await page.keyboard.press('Enter')
  await input.waitFor({ state: 'hidden' })
  assert.deepEqual(await page.evaluate(() => window.opened), [{ groupId: 'b', taskId: 'T-42' }])
  rows[1].updatedAt -= 2000
  await open('fix/sync')
  rows[1].updatedAt += 2000
  await page.getByRole('button', { name: '刷新结果' }).click()
  await tasks.first().filter({ hasText: '乙组' }).waitFor()
  assert.equal(await page.getByText(/有新消息/).count(), 0)
  await page.keyboard.press('Escape')
  await page.waitForSelector('#editor:focus')
  rows[1].updatedAt -= 2000
  await open('T-42')
  await page.evaluate(() => { window.allowed = false })
  await tasks.nth(1).press('Enter')
  await page.getByRole('alert').waitFor()
  assert.equal(await tasks.count(), 0)
  assert.equal(await page.evaluate(() => window.opened.length), 1)
  assert.deepEqual(await page.evaluate(() => window.remoteQueries), [])
  await page.getByText('跨设备全文', { exact: true }).click()
  await page.getByText(/仅预览/).waitFor()
  assert.equal(await page.locator('.sfts-card-head').count(), 2)
  assert.equal(await page.locator('.sfts-select').count(), 1)
  assert.equal(await page.locator('.sfts-index').count(), 0)
  assert.deepEqual(await page.evaluate(() => Object.keys(window.remoteQueries[0]).sort()), ['from', 'query'])
  await input.press('ArrowDown')
  await page.keyboard.press('Enter')
  assert.deepEqual(await page.evaluate(() => window.remoteTab),
    ['https://example.test/?session=session-00000000-0000-0000-0000-000000000012', '_blank', 'noopener,noreferrer'])
  for (const width of [390, 630, 1280]) {
    await page.setViewportSize({ width, height: 820 })
    if (process.env.SCREEN_DIR) await page.locator('dialog').screenshot({ path: join(process.env.SCREEN_DIR, `central-${width}.png`) })
    assert.ok(await page.locator('dialog').evaluate(el => el.scrollWidth <= el.clientWidth))
  }
  await input.fill('offline')
  await page.getByText(/跨设备搜索暂不可用/).waitFor()
  assert.equal(await page.locator('.sfts-hit').count(), 0)
  await page.keyboard.press('Escape')
  await page.waitForSelector('#editor:focus')
  await open('T-42')
  assert.equal(await page.evaluate(() => window.remoteQueries.length), 2)
  await page.getByText('语义', { exact: true }).click()
  await page.waitForFunction(() => window.semanticQueries === 1)
  await page.evaluate(() => { window.semantic = { phase: 'ready', ready: true, indexed: 2, total: 2 } })
  await page.waitForFunction(() => window.semanticQueries === 2)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
