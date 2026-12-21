window.__ModuleLoader__.load({
  id: 'dsh-session-fts',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef, useCallback, useSyncExternalStore } = React
    const NS = 'session-fts'
    const DAY = 86400000

    const DICT = {
      zh: {
        close: '关闭搜索', filters: '筛选', title: '会话搜索', placeholder: '搜索消息、任务号或分支', search: '搜索',
        range: '时间', today: '今天', d7: '近 7 天', d30: '近 30 天', d90: '近 90 天', all: '全部', custom: '自定义',
        waiting: '等你答复', changed: '有新消息', unavailable: '群动态暂不可用', refresh: '刷新结果',
        tasks: '群任务', taskMissing: '无法打开任务，请重新搜索并确认访问权限。',
        pending: '待开始', in_progress: '执行中', delivered: '待验收', changes_requested: '待修改', accepted: '已验收', cancelled: '已取消',
        from: '从', to: '到', workspace: '工作区', allWorkspaces: '全部工作区', roles: '内容',
        user: '我', assistant: '助手', tool: '工具输出', sort: '排序', relevance: '相关度', recent: '最近',
        subagents: '包含子代理会话', results: '{sessions} 个会话 · {hits} 条消息', capped: '（结果较多，已截断）',
        none: '没有找到匹配内容。可以减少关键词或放宽时间范围。', more: '加载更多', untitled: '未命名会话',
        hits: '{n} 处', indexed: '已索引 {sessions} 个会话 · {docs} 条消息', indexing: '正在索引 {done}/{total}',
        reindex: '重新扫描', rebuild: '重建索引', error: '搜索失败：{msg}', hint: '输入关键词开始搜索。索引只保存在本机。',
        locating: '正在加载并定位消息… 已加载 {pages} 页历史',
        navigationRestoreFailed: '无法恢复此会话，请重试。',
        navigationUnsupported: '当前 DSH 无法精确定位这条消息。', navigationMissing: '消息不存在或已删除，请重新扫描索引。',
        navigationLimit: '历史过长，已停止自动加载。请在会话中加载更早消息后重试。', navigationStalled: '历史加载未能前进，请检查连接后重试。',
        navigationView: '无法显示目标消息，请切换到聊天视图后重试。', navigationTimeout: '定位超时，请重试。', navigationFailed: '无法打开目标消息，请检查连接后重试。',
        open: '打开会话', feedback: '联系作者', mode: '搜索方式', titleMode: '标题', fulltextMode: '全文', semanticMode: '语义',
        centralMode: '跨设备全文', centralHint: '搜索已同步的对话，按相关度显示最多 20 条消息',
        centralError: '跨设备搜索暂不可用，请重试或切回本机全文', invalidSearch: '请检查关键词和日期范围',
        previewOnly: '仅预览', openRemote: '在新标签页打开 {device} 上的会话，已归档的会话会恢复',
        searching: '正在搜索…', semanticDisabled: '语义搜索未启用；请先配置嵌入模型。',
        semanticWaiting: '等待其他进程完成索引，已提交内容仍可查询',
        indexLoading: '正在获取索引状态…', indexRetry: '暂时无法获取索引状态，正在重试…',
        semanticIdle: '首次语义搜索时加载模型。', semanticStopped: '语义搜索已中断，请重新搜索。',
        semanticRetry: '暂时无法获取语义索引进度，正在重试…',
        semanticTimeout: '语义模型加载超时。请重新搜索，或切换到全文。',
        semanticLoading: '正在加载语义搜索…', semanticIndexing: '正在建立语义索引 {indexed}/{total}',
        semanticReady: '语义搜索就绪 · {indexed}/{total}', semanticError: '语义搜索出错：{msg}',
      },
      en: {
        close: 'Close search', filters: 'Filters', title: 'Session search', placeholder: 'Search messages, task IDs or branches', search: 'Search',
        range: 'Time', today: 'Today', d7: 'Last 7 days', d30: 'Last 30 days', d90: 'Last 90 days', all: 'All time', custom: 'Custom',
        waiting: 'Awaiting your reply', changed: 'New messages', unavailable: 'Team activity unavailable', refresh: 'Refresh results',
        tasks: 'Team tasks', taskMissing: 'Task unavailable. Search again and check access.',
        pending: 'Pending', in_progress: 'In progress', delivered: 'Awaiting review', changes_requested: 'Changes requested', accepted: 'Accepted', cancelled: 'Cancelled',
        from: 'From', to: 'To', workspace: 'Workspace', allWorkspaces: 'All workspaces', roles: 'Content',
        user: 'Me', assistant: 'Assistant', tool: 'Tool output', sort: 'Sort', relevance: 'Relevance', recent: 'Recent',
        subagents: 'Include subagent sessions', results: '{sessions} sessions · {hits} messages', capped: ' (capped)',
        none: 'No matches. Try fewer terms or a wider time range.', more: 'Load more', untitled: 'Untitled session',
        hits: '{n} hits', indexed: 'Indexed {sessions} sessions · {docs} messages', indexing: 'Indexing {done}/{total}',
        reindex: 'Rescan', rebuild: 'Rebuild index', error: 'Search failed: {msg}', hint: 'Type to search. The index stays on this machine.',
        locating: 'Loading and locating message… {pages} history pages loaded',
        navigationRestoreFailed: 'Could not restore the session. Retry.',
        navigationUnsupported: 'This DSH version cannot locate this message precisely.', navigationMissing: 'Message is missing or deleted. Rescan the index.',
        navigationLimit: 'History loading limit reached. Load earlier messages in the conversation and retry.', navigationStalled: 'History loading made no progress. Check the connection and retry.',
        navigationView: 'Cannot display this message. Switch to the Chat view and retry.', navigationTimeout: 'Message navigation timed out. Retry.', navigationFailed: 'Cannot open this message. Check the connection and retry.',
        open: 'Open session', feedback: 'Report an issue', mode: 'Search mode', titleMode: 'Title', fulltextMode: 'Full text', semanticMode: 'Semantic',
        centralMode: 'Across devices', centralHint: 'Search synced conversations by relevance, up to 20 messages',
        centralError: 'Cross-device search is unavailable. Retry or switch to local full text.', invalidSearch: 'Check the keywords and date range.',
        previewOnly: 'Preview only', openRemote: 'Open session on {device} in a new tab and restore it if archived',
        searching: 'Searching…', semanticDisabled: 'Semantic search is disabled; configure an embedding model to enable it.',
        semanticWaiting: 'Waiting for another process to finish indexing. Committed content is still searchable.',
        indexLoading: 'Checking index status…', indexRetry: 'Unable to check index status. Retrying…',
        semanticIdle: 'The model loads on your first semantic search.', semanticStopped: 'Semantic search stopped. Search again.',
        semanticRetry: 'Unable to check semantic indexing progress. Retrying…',
        semanticTimeout: 'The semantic model took too long to load. Search again or switch to full text.',
        semanticLoading: 'Loading semantic search…', semanticIndexing: 'Indexing semantic search {indexed}/{total}',
        semanticReady: 'Semantic search ready · {indexed}/{total}', semanticError: 'Semantic search error: {msg}',
      },
    }
    const RANGES = [['today', 'today'], ['7', 'd7'], ['30', 'd30'], ['90', 'd90'], ['all', 'all'], ['custom', 'custom']]

    function apiUrl(action) {
      const base = typeof document !== 'undefined' && document.baseURI ? document.baseURI : location.href
      return new URL(`session-fts/api/${action}`, base).toString()
    }
    async function api(action, body, signal) {
      const response = await fetch(apiUrl(action), body === undefined
        ? { method: 'GET', credentials: 'same-origin', signal }
        : { method: 'POST', credentials: 'same-origin', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      const json = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }))
      if (!json.ok) throw new Error(json.error || `HTTP ${response.status}`)
      return json.value
    }
    function fmt(template, values) {
      return String(template).replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''))
    }
    function pad(n) { return String(n).padStart(2, '0') }
    function fmtTime(ms) {
      const d = new Date(ms)
      const sameYear = d.getFullYear() === new Date().getFullYear()
      return `${sameYear ? '' : d.getFullYear() + '-'}${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
    }
    function baseName(path) {
      if (!path) return '-'
      const parts = String(path).split(/[\\/]/).filter(Boolean)
      return parts[parts.length - 1] || path
    }
    function escapeRegExp(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }
    function Highlight({ text, terms }) {
      const usable = terms.filter(Boolean)
      if (usable.length === 0) return text
      const re = new RegExp(`(${usable.map(escapeRegExp).join('|')})`, 'gi')
      return h(React.Fragment, null, String(text).split(re).map((part, i) => (i % 2 === 1 ? h('mark', { key: i, className: 'sfts-mark' }, part) : part)))
    }
    function rangeBounds(range, customFrom, customTo) {
      if (range === 'all') return {}
      if (range === 'today') { const d = new Date(); d.setHours(0, 0, 0, 0); return { from: d.getTime() } }
      if (range === 'custom') return { from: customFrom || undefined, to: customTo || undefined }
      return { from: Date.now() - Number(range) * DAY }
    }

    const CSS = `
/* Search owns one top-layer dialog; all styling remains theme-local. */
.sfts-dialog{box-sizing:border-box;width:min(48rem,calc(100% - 32px));max-width:100%;max-height:calc(100dvh - 48px);margin:auto;padding:0;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);box-shadow:0 20px 60px #0003;overflow:auto;overscroll-behavior:contain;font:inherit}
.sfts-dialog::backdrop{background:#0005;overflow:hidden;overscroll-behavior:contain}
.sfts-page{container:sfts / inline-size;min-width:0}
.sfts-page *{box-sizing:border-box}
.sfts-inner{display:flex;flex-direction:column;gap:12px;padding:20px}
.sfts-header{display:flex;align-items:center;justify-content:space-between;gap:12px}
.sfts-title{font-size:18px;font-weight:600;margin:0}
.sfts-btn.sfts-icon{position:relative;display:grid;place-items:center;width:40px;height:40px;padding:0;border:0;flex:none;background:transparent}
.sfts-icon::after{display:none;content:attr(aria-label);position:absolute;z-index:1;inset-inline-end:0;top:100%;border-radius:5px;background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base);padding:5px 9px;pointer-events:none}
.sfts-icon:focus-visible::after{display:block}
@media(hover:hover){.sfts-icon:hover::after{display:block}}
.sfts-tasks{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600}
.sfts-tasks [role=status]{flex:1;min-width:0;font-weight:400;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.sfts-tasks strong,.sfts-waiting{font-weight:600;color:var(--dsw-alias-state-business-primary,currentColor)}
.sfts-task{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 10px;line-height:1.5;overflow-wrap:anywhere}
.sfts-task b{font-size:13px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.sfts-task .sfts-waiting{margin-inline-start:auto;font-size:13px}
.sfts-task:focus-visible{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 7%,transparent);outline-color:var(--dsw-alias-state-business-primary)}
.sfts-task .sfts-card-sub{width:100%}
.sfts-bar{display:flex;gap:8px;align-items:stretch}
.sfts-input{flex:1 1 0;min-width:0;min-height:44px;padding:10px 12px;border-radius:8px;border:1px solid var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-1);color:inherit;font:inherit;font-size:16px;caret-color:var(--dsw-alias-state-business-primary)}
.sfts-input::placeholder{color:var(--dsw-alias-label-secondary);opacity:1}
.sfts-btn{min-height:36px;padding:6px 12px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:inherit;font:inherit;font-size:13px;cursor:pointer;white-space:nowrap;text-decoration:none;display:inline-flex;align-items:center}
.sfts-btn.primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base));min-width:64px}
.sfts-btn.small{min-height:36px;padding:4px 8px;font-size:12px;background:transparent}
.sfts-btn:disabled,.sfts-chip:disabled{opacity:.5;cursor:not-allowed}
.sfts-page :is(button,input,select,summary):focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,currentColor);outline-offset:2px}
.sfts-page ::selection{background:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-bg-base)}
.sfts-modes{display:flex;align-items:center;flex-wrap:wrap;gap:4px;font-size:13px}
.sfts-modes>span:first-child{margin-inline-end:8px;color:var(--dsw-alias-label-secondary)}
.sfts-feedback{font-size:12px;line-height:1.5;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.sfts-feedback:empty{display:none}
.sfts-filter-details{border-block:1px solid var(--dsw-alias-border-l2)}
.sfts-filter-details>summary{cursor:pointer;padding-block:8px;min-height:40px;font-size:13px;line-height:24px;overflow-wrap:anywhere}
.sfts-filter-summary{color:var(--dsw-alias-label-secondary);margin-inline-start:8px;font-size:12px}
.sfts-filters{display:grid;grid-template-columns:1fr 1fr;gap:12px 20px;padding-block:8px 16px;font-size:13px;color:var(--dsw-alias-label-secondary)}
.sfts-group{display:flex;align-items:center;gap:6px;min-width:0;max-width:100%;flex-wrap:wrap}
.sfts-group>span:first-child{white-space:nowrap}
.sfts-chip{min-height:36px;min-width:40px;padding:6px 10px;border-radius:5px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;cursor:pointer}
.sfts-chip[aria-pressed="true"]{color:var(--dsw-alias-label-primary);font-weight:600;background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent)}
.sfts-select,.sfts-date{min-height:36px;min-width:0;border-radius:5px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;padding:6px;max-width:100%;flex:1}
.sfts-check{display:flex;align-items:center;gap:8px;cursor:pointer;min-height:36px}
.sfts-check input{accent-color:var(--dsw-alias-state-business-primary)}
.sfts-meta{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:4px 12px;font-size:12px;color:var(--dsw-alias-label-secondary)}
.sfts-meta>span:empty{display:none}
.sfts-index summary{cursor:pointer;min-height:36px;padding-block:8px;line-height:20px;overflow-wrap:anywhere}
.sfts-meta-actions{display:flex;flex-wrap:wrap;gap:8px;margin-block-start:8px}
@media(hover:hover){.sfts-btn:not(.primary):hover:not(:disabled),.sfts-chip:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}}
.sfts-list{display:flex;flex-direction:column;gap:0}
.sfts-card{border-bottom:1px solid var(--dsw-alias-border-l1);padding:12px 0;text-align:left;font:inherit;color:inherit;width:100%;min-width:0}
.sfts-card:first-child{padding-top:0}
.sfts-card:last-child{border-bottom:0}
.sfts-hit{border:0;background:transparent;color:inherit;text-align:left;font:inherit;width:100%;min-width:0;cursor:pointer;padding:6px;border-radius:6px;min-height:40px}
.sfts-hit:focus-visible{outline:2px solid currentColor;outline-offset:-2px}
.sfts-hit:disabled{cursor:default;opacity:1;user-select:text}
.sfts-hit:enabled:hover{background:var(--dsw-alias-bg-layer-2)}
.sfts-card-head{display:flex;flex-direction:column;gap:4px;align-items:flex-start}
.sfts-card-title{min-width:0;font-size:15px;font-weight:600;overflow-wrap:anywhere;line-height:1.4}
.sfts-card-sub{font-size:12px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;line-height:1.5}
.sfts-match{margin-top:4px;font-size:13px;line-height:1.6;display:flex;gap:8px}
.sfts-role{flex-shrink:0;font-size:11px;min-width:28px;color:var(--dsw-alias-label-secondary);padding-top:2px}
.sfts-snippet{min-width:0;overflow-wrap:anywhere;color:var(--dsw-alias-label-primary)}
.sfts-time{color:var(--dsw-alias-label-secondary);font-size:11px;margin-inline-start:8px}
.sfts-mark{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 35%,transparent);color:inherit;border-radius:2px;padding:0 1px}
.sfts-empty{padding:24px 8px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.6}
.sfts-error{color:var(--dsw-alias-state-error-primary);font-size:13px;overflow-wrap:anywhere}
@media(max-width:600px){
 .sfts-dialog{width:calc(100% - 16px);max-height:calc(100dvh - 16px);margin:8px auto;border-radius:10px}
 .sfts-inner{padding:12px;gap:8px}
 .sfts-btn,.sfts-chip,.sfts-select,.sfts-date,.sfts-check,.sfts-hit,.sfts-btn.sfts-icon{min-height:44px;min-width:44px}
 .sfts-select,.sfts-date{font-size:16px}
 .sfts-filter-details>summary,.sfts-index summary{min-height:44px}
 .sfts-filters{grid-template-columns:1fr;gap:8px}
 .sfts-modes>span:first-child{display:none}
 .sfts-meta{flex-direction:column;gap:0}
}
`

    // Public Controllers own history and projections. This adapter only bridges the
    // missing public Chat reveal API to the exact stable node seat (never text scanning).
    function makeNavigation(ctx) {
      let current = null
      let snapshot = { phase: 'idle' }
      const listeners = new Set()
      const publish = value => { snapshot = value; listeners.forEach(fn => fn()) }
      const cancel = () => { current?.abort(); current = null; publish({ phase: 'idle' }) }
      const failure = code => Object.assign(new Error(code), { code })
      const wait = (promise, signal) => new Promise((resolve, reject) => {
        const aborted = () => { cleanup(); reject(signal.reason) }
        const cleanup = () => signal.removeEventListener('abort', aborted)
        if (signal.aborted) { reject(signal.reason); return }
        signal.addEventListener('abort', aborted, { once: true })
        Promise.resolve(promise).then(value => { cleanup(); resolve(value) }, error => { cleanup(); reject(error) })
      })
      const frame = signal => wait(new Promise(resolve => requestAnimationFrame(resolve)), signal)
      const waitForPager = (session, signal) => new Promise((resolve, reject) => {
        let stop = () => {}, settled = false
        const finish = error => {
          if (settled) return
          settled = true
          stop()
          signal.removeEventListener('abort', aborted)
          if (error) reject(error)
          else resolve()
        }
        const aborted = () => finish(signal.reason)
        const check = () => {
          if (signal.aborted) aborted()
          else if (!session.getSnapshot().loadingOlder) finish()
        }
        signal.addEventListener('abort', aborted, { once: true })
        stop = session.subscribe(check)
        if (settled) stop()
        check()
      })
      const stableSeat = async (seat, signal) => {
        let previous, stable = 0
        for (let attempt = 0; attempt < 90; attempt++) {
          await frame(signal)
          signal.throwIfAborted()
          if (!seat.isConnected) throw failure('navigationView')
          let blocked = false
          for (let ancestor = seat; ancestor; ancestor = ancestor.parentElement) {
            if (ancestor.hasAttribute('hidden') || ['reveal', 'collapse'].includes(ancestor.dataset?.chatMotion)) blocked = true
          }
          const rect = seat.getBoundingClientRect()
          const geometry = [rect.x, rect.y, rect.width, rect.height]
          const visible = !blocked && rect.width > 0 && rect.height > 0 && seat.getClientRects().length > 0
          stable = visible && previous?.every((value, index) => Math.abs(value - geometry[index]) < 0.5) ? stable + 1 : 0
          previous = visible ? geometry : undefined
          if (stable >= 3) return
        }
        throw failure('navigationView')
      }
      const open = async (sessionId, seq) => {
        cancel()
        const controller = new AbortController()
        current = controller
        let reference, stopProjection = () => {}, stopInput = () => {}
        try {
          const ui = ctx.get('uiWorkspace')
          if (!ui?.openSession) throw failure('navigationUnsupported')
          const archived = ctx.get('workspaces')?.list?.getSnapshot().archivedSessionIds
          if (archived?.includes(sessionId)) {
            // The Host clears an archived Session from the main view, so a hit in
            // one is restored first and then opens like any other result. No
            // notice asks the reader to restore it: the click already says so.
            if (typeof ui.unarchiveSession !== 'function') throw failure('navigationUnsupported')
            const restore = AbortSignal.any([controller.signal, ctx.get('layout')?.beginNavigation?.() || controller.signal,
              AbortSignal.timeout(120000)])
            try {
              await wait(ui.unarchiveSession(sessionId), restore)
              restore.throwIfAborted()
            } catch (error) {
              if (controller.signal.aborted || error?.name === 'AbortError' || error?.name === 'TimeoutError') throw error
              throw failure('navigationRestoreFailed')
            }
          }
          if (seq === undefined) { ui.openSession(sessionId); return }
          if (!Number.isSafeInteger(seq) || seq < 0) throw failure('navigationMissing')
          const sessions = ctx.get('sessions')
          const conversation = ctx.get('uiConversation')
          const layout = ctx.get('layout')
          if (!sessions?.retain || !conversation?.binding || !layout?.beginNavigation) throw failure('navigationUnsupported')
          ui.openSession(sessionId)
          // openSession itself advances layout navigation; acquire our guard afterwards.
          const signal = AbortSignal.any([controller.signal, layout.beginNavigation(), AbortSignal.timeout(120000)])
          const interrupted = () => controller.abort()
          for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) document.addEventListener(type, interrupted, { passive: true })
          stopInput = () => { for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) document.removeEventListener(type, interrupted) }
          publish({ phase: 'loading', seq, pages: 0 })
          reference = sessions.retain(sessionId, { source: 'controllerOperation', signal })
          const binding = await wait(reference.ready, signal)
          const session = binding.session
          const projection = conversation.binding(binding).target('chat')
          stopProjection = projection.subscribe(() => {})
          let event
          // loadOlder has a bounded page size. Never use the unbounded shared
          // loadThrough loop: a superseded search must not keep paging a cold log.
          for (let page = 0; ; ) {
            signal.throwIfAborted()
            const entries = binding.eventSource.getSnapshot().entries
            event = entries.find(entry => entry.event.seq === seq)?.event
            if (event) break
            if (session.getSnapshot().openState !== 'open') throw failure('navigationMissing')
            const head = entries[0]?.event.seq
            if (!session.getSnapshot().hasMore || (head !== undefined && head <= seq)) throw failure('navigationMissing')
            if (session.getSnapshot().loadingOlder) {
              await waitForPager(session, signal)
              continue
            }
            if (page >= 40) throw failure('navigationLimit')
            page++
            await wait(session.loadOlder(), signal)
            await waitForPager(session, signal)
            signal.throwIfAborted()
            const nextHead = binding.eventSource.getSnapshot().entries[0]?.event.seq
            if (nextHead === head) throw failure('navigationStalled')
            publish({ phase: 'loading', seq, pages: page })
          }
          signal.throwIfAborted()
          // Settled Assistant and Tool rows can anchor before their indexed event.
          // Resolve durable payload seq, never nearest seq/turn or snippet equality.
          const toolContains = root => root?.seq === seq
            || (event.type === 'tool/call' && root?.callId === String(event.data.callId))
            || root?.subCalls?.some(toolContains)
          let node
          for (let attempt = 0; attempt < 60; attempt++) {
            signal.throwIfAborted()
            node = projection.getSnapshot()?.nodes.values().find(candidate => {
              const data = candidate.data
              return data?.seq === seq || data?.finalNode?.seq === seq || toolContains(data?.root)
            })
            if (node) break
            await frame(signal)
          }
          if (!node) throw failure('navigationUnsupported')
          let seat
          for (let attempt = 0; attempt < 60; attempt++) {
            signal.throwIfAborted()
            seat = document.querySelector(`[data-chat-node-key="${globalThis.CSS.escape(node.key)}"]:not([data-chat-group-part="reasoning"])`)
            if (seat) break
            await frame(signal)
          }
          if (!seat) throw failure('navigationView')
          // DSH supports beforematch on folded ancestors. Ask their owners to
          // reveal state instead of mutating React-owned hidden attributes.
          for (let ancestor = seat; ancestor; ancestor = ancestor.parentElement) {
            if (ancestor.hasAttribute('hidden')) ancestor.dispatchEvent(new Event('beforematch'))
          }
          await stableSeat(seat, signal)
          seat.scrollIntoView({ block: 'center', behavior: 'instant' })
          seat.setAttribute('tabindex', '-1')
          seat.focus({ preventScroll: true })
          seat.addEventListener('blur', () => seat.removeAttribute('tabindex'), { once: true })
          // Opening Chat and fold owners may still reconcile their viewport.
          // Declare success only once the landing itself has stopped moving.
          await stableSeat(seat, signal)
          const viewport = seat.closest('[data-conversation-scroll]') || seat.closest('[data-chat-following-tail]')
          const target = seat.getBoundingClientRect()
          const bounds = viewport?.getBoundingClientRect()
          if (bounds && (target.bottom <= bounds.top || target.top >= bounds.bottom)) throw failure('navigationView')
          publish({ phase: 'done', seq })
        } catch (error) {
          if (current !== controller) return
          if (controller.signal.aborted || error?.name === 'AbortError') publish({ phase: 'idle' })
          else publish({ phase: 'error', code: error?.name === 'TimeoutError' ? 'navigationTimeout' : error?.code || 'navigationFailed' })
        } finally {
          stopProjection()
          stopInput()
          reference?.release()
          if (current === controller) current = null
        }
      }
      return { open, cancel, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn) }, getSnapshot: () => snapshot }
    }

    // Only observe groups represented in this result page. Retain IDs, never message or question text.
    async function teamRead(path, signal, body) {
      const response = await fetch(`/api/bot-team.${path}`, {
        signal, cache: 'no-store', ...(body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      })
      const data = await response.json()
      if (!response.ok || !data.ok) throw new Error('Team activity unavailable')
      return data
    }

    async function waitingTasks(groupId, result, signal) {
      const questions = result.interactions.filter(q => q.groupId === groupId && q.kind === 'question' && q.state === 'pending' && q.sessionId && q.membershipId)
      const waiting = new Set()
      // Resolve each session against its latest bot turn, including turns older than the first page.
      let before = Infinity
      while (questions.length && !signal.aborted) {
        const page = await teamRead(`messages?groupId=${encodeURIComponent(groupId)}&limit=50${Number.isFinite(before) ? `&beforeSeq=${before}` : ''}`, signal)
        if (!questions.some(q => q.conversationId === page.currentConversationId)) break
        for (const message of page.messages.reverse()) {
          if (message.groupId !== groupId || message.author?.type !== 'bot' || message.conversationId !== page.currentConversationId) continue
          const index = questions.findIndex(q => q.conversationId === message.conversationId && q.membershipId === message.author.membershipId && q.sessionId === message.meta?.execution?.sessionId)
          if (index < 0) continue
          questions.splice(index, 1)
          if (message.status === 'pending' && message.meta.taskId) waiting.add(message.meta.taskId)
        }
        const oldest = page.messages.at(-1)?.seq
        if (!page.hasMore || !(oldest < before)) break
        before = oldest
      }
      return waiting
    }

    function useTaskActivity(tasks) {
      const [activity, setActivity] = useState(null)
      useEffect(() => {
        if (!tasks?.length) return
        const controller = new AbortController()
        const { signal } = controller
        const groups = new Set(tasks.map(task => task.groupId))
        const waiting = new Map()
        let changed = false, unavailable = false
        const publish = () => {
          if (!signal.aborted) setActivity({ tasks, waiting: new Map(waiting), changed, unavailable })
        }
        const failed = () => { unavailable = true; publish() }
        const cursors = new Map()
        async function check(groupId) {
          const after = cursors.get(groupId)
          const page = await teamRead(`messages?groupId=${encodeURIComponent(groupId)}&limit=1${after === undefined ? '' : `&afterSeq=${after}`}`, signal)
          if (after === undefined) cursors.set(groupId, page.messages[0]?.seq ?? 0)
          else if (page.messages.length) { changed = true; publish() }
        }
        // Answers update the interaction revision without necessarily adding a message.
        const revisions = new Map()
        async function checkQuestions(groupId) {
          const { result } = await teamRead('action', signal, { action: 'interaction.list', payload: { groupId } })
          const revision = JSON.stringify([result.epoch, result.revision])
          if (revisions.get(groupId) === revision) return
          waiting.set(groupId, await waitingTasks(groupId, result, signal))
          revisions.set(groupId, revision)
          publish()
        }
        let timer
        const poll = async () => {
          await Promise.all([...groups].flatMap(groupId => [
            !changed && check(groupId).catch(failed),
            checkQuestions(groupId).catch(() => {
              waiting.delete(groupId)
              revisions.delete(groupId)
              failed()
            }),
          ]))
          if (!signal.aborted) timer = setTimeout(poll, 4000)
        }
        poll()
        return () => { controller.abort(); clearTimeout(timer) }
      }, [tasks])
      return activity?.tasks === tasks ? activity : null
    }

    function makePage({ useT, openSession, cancelNavigation, openTask }) {
      return function SessionFtsPage({ useSearch, closeSearch, setReady }) {
        const request = useSearch(value => value)
        const dialogRef = useRef(null)
        const t = useT()
        const [query, setQuery] = useState('')
        const [mode, setMode] = useState('fulltext')
        const central = mode === 'central'
        const [range, setRange] = useState('30')
        const [customFrom, setCustomFrom] = useState('')
        const [customTo, setCustomTo] = useState('')
        const [cwd, setCwd] = useState('')
        const [roles, setRoles] = useState({ user: true, assistant: true, tool: true })
        const [sort, setSort] = useState('relevance')
        const [subagents, setSubagents] = useState(true)
        const [state, setState] = useState({ status: 'idle', value: null, error: null })
        const [status, setStatus] = useState(null)
        const [statusFailed, setStatusFailed] = useState(false)
        const inputRef = useRef(null)
        const taskRef = useRef(null)
        const returnTo = useRef(null)
        const abortRef = useRef(null)
        const debounceRef = useRef(null)
        const statusAbortRef = useRef(null)
        const mountedRef = useRef(false)
        const searchKey = JSON.stringify([query.trim(), mode, range, customFrom, customTo, cwd, roles, sort, subagents])

        const loadStatus = useCallback((force = false) => {
          if (!mountedRef.current || (statusAbortRef.current && !force)) return
          statusAbortRef.current?.abort()
          const controller = new AbortController()
          statusAbortRef.current = controller
          const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)])
          api('status', undefined, signal).then(value => {
            if (controller.signal.aborted) return
            setStatusFailed(false)
            setStatus(value)
          }).catch(() => {
            if (!controller.signal.aborted) setStatusFailed(true)
          }).finally(() => {
            if (statusAbortRef.current === controller) statusAbortRef.current = null
          })
        }, [])
        useEffect(() => {
          setReady(true)
          return () => { setReady(false); dialogRef.current?.close() }
        }, [setReady])
        useEffect(() => {
          const dialog = dialogRef.current
          if (!dialog) return
          if (request.open) {
            if (!dialog.open) {
              returnTo.current = document.activeElement
              dialog.showModal()
            }
            inputRef.current?.focus()
          } else if (returnTo.current) {
            if (dialog.open) dialog.close()
            if (document.activeElement === document.body) returnTo.current.focus?.()
            returnTo.current = null
          }
        }, [request])
        // Clear the remote scope before the closed dialog can be opened again.
        if (!request.open && central) {
          setMode('fulltext')
          setState({ status: 'idle', value: null, error: null })
        }
        useEffect(() => {
          if (!request.open) return
          mountedRef.current = true
          setStatusFailed(false)
          loadStatus()
          inputRef.current?.focus()
          const timer = setInterval(loadStatus, 4000)
          return () => {
            mountedRef.current = false
            taskRef.current?.abort()
            clearInterval(timer)
            statusAbortRef.current?.abort()
            statusAbortRef.current = null
          }
        }, [loadStatus, request.open])

        const cancelSearchTimer = useCallback(() => {
          clearTimeout(debounceRef.current?.timer)
          debounceRef.current = null
        }, [])
        // Cancel in the event handler, before React renders or the debounce elapses.
        const change = (setter, next) => {
          const current = new Map([[setQuery, query], [setMode, mode], [setRange, range],
            [setCustomFrom, customFrom], [setCustomTo, customTo], [setCwd, cwd],
            [setRoles, roles], [setSort, sort], [setSubagents, subagents]]).get(setter)
          if (Object.is(current, next)) return
          cancelNavigation()
          taskRef.current?.abort()
          abortRef.current?.abort()
          cancelSearchTimer()
          setter(next)
          setState(prev => setter === setQuery && !String(next).trim()
            ? { status: 'idle', value: null, error: null }
            : { ...prev, value: setter === setMode || central ? null : prev.value, status: 'loading', error: null })
        }
        const run = useCallback((offset) => {
          taskRef.current?.abort()
          cancelSearchTimer()
          abortRef.current?.abort()
          const q = query.trim()
          if (q === '') { setState({ status: 'idle', value: null, error: null }); return }
          const controller = new AbortController()
          abortRef.current = controller
          const selectedRoles = Object.entries(roles).filter(([, on]) => on).map(([role]) => role)
          const bounds = rangeBounds(range, customFrom, customTo)
          const body = central ? { query: q, ...bounds } : {
            query: q, mode, ...bounds, cwd: cwd || undefined, sort,
            roles: selectedRoles.length === 3 ? undefined : selectedRoles, includeSubagents: subagents, limit: 20, offset,
          }
          setState(prev => ({ ...prev, status: 'loading', error: null }))
          api(central ? 'central' : 'search', body, controller.signal).then((value) => {
            if (controller.signal.aborted) return
            if (mode === 'semantic' && value.pending === 'semantic') {
              // The worker may have restarted since the last status poll.
              setStatus(prev => prev && { ...prev, semantic: { phase: 'loading', ready: false } })
              setStatusFailed(false)
              loadStatus(true)
              setState({ status: 'warming', value: null, error: null })
              return
            }
            if (!offset) taskRef.current?.abort()
            setState(prev => ({
              status: 'done', error: null, key: searchKey,
              value: offset > 0 && prev.key === searchKey && prev.value
                ? { ...value, tasks: prev.value.tasks, sessions: [...prev.value.sessions, ...value.sessions] } : value,
            }))
          }).catch((error) => {
            if (controller.signal.aborted) return
            setState(prev => ({ ...prev, value: central ? null : prev.value, status: 'error', error: String(error?.message ?? error) }))
          })
        }, [query, mode, range, customFrom, customTo, cwd, roles, sort, subagents, searchKey, loadStatus, cancelSearchTimer])
        const scheduleSearch = useCallback(automatic => {
          if (debounceRef.current) return
          debounceRef.current = { automatic, timer: setTimeout(() => run(0), 300) }
        }, [run])

        const semantic = status?.semantic
        const stage = mode === 'semantic' && semantic?.ready
          ? semantic.phase === 'ready' ? 2 : (semantic.phase === 'waiting' || semantic.indexed > 0) ? 1 : 0
          : 0
        const previousStage = useRef(0)
        useEffect(() => {
          if (!request.open) return
          if (!query.trim()) run(0)
          else scheduleSearch(false)
          return () => {
            cancelSearchTimer()
            abortRef.current?.abort()
          }
        }, [run, request.open, scheduleSearch, cancelSearchTimer])
        // Changes in readiness can cancel a retry, but never a user's pending search.
        useEffect(() => {
          const advanced = stage > previousStage.current
          previousStage.current = stage
          if (!stage && debounceRef.current?.automatic) cancelSearchTimer()
          if (advanced && request.open && query.trim()) scheduleSearch(true)
        }, [stage, query, request.open, scheduleSearch, cancelSearchTimer])
        useEffect(() => {
          if (mode === 'semantic' && status?.semantic?.phase === 'disabled') change(setMode, 'fulltext')
        }, [mode, status?.semantic?.phase])

        const terms = query.trim().split(/\s+/).filter(Boolean)
        const value = state.value
        const indexing = status?.indexing?.phase === 'indexing'
        const retrying = statusFailed && state.status === 'warming' && semantic?.phase !== 'error'
        const stopped = state.status === 'warming' && semantic?.phase === 'idle'
        const semanticText = stopped ? t('semanticStopped')
          : retrying ? t('semanticRetry')
          : !semantic ? ''
          : semantic.phase === 'idle' ? t('semanticIdle')
          : semantic?.errorCode === 'semantic_load_timeout' ? t('semanticTimeout')
          : semantic?.phase === 'disabled' ? t('semanticDisabled')
          : semantic?.phase === 'waiting' ? t('semanticWaiting')
          : semantic?.phase === 'error' ? fmt(t('semanticError'), { msg: semantic.error || t('semanticMode') })
          : semantic?.phase === 'ready' || semantic?.phase === 'indexing'
            ? fmt(t(semantic.phase === 'ready' ? 'semanticReady' : 'semanticIndexing'), { indexed: semantic.indexed, total: semantic.total })
            : t('semanticLoading')
        const toggleRole = role => {
          const next = { ...roles, [role]: !roles[role] }
          if (Object.values(next).some(Boolean)) change(setRoles, next)
        }
        const roleOptions = status?.indexToolOutput ? ['user', 'assistant', 'tool'] : ['user', 'assistant']

        const summary = [t(RANGES.find(([id]) => id === range)?.[1] || 'custom'),
          range === 'custom' ? [customFrom, customTo].filter(Boolean).join(' – ') : '',
          ...(central ? [] : [cwd ? baseName(cwd) : t('allWorkspaces'),
          roleOptions.filter(role => roles[role]).map(role => t(role)).join(' / '), t(sort),
          subagents ? t('subagents') : ''])].filter(Boolean).join(' · ')
        const tasks = state.key === searchKey && request.open ? value?.tasks ?? [] : []
        const activity = useTaskActivity(tasks.length ? tasks : null)
        const dismiss = () => { taskRef.current?.abort(); cancelNavigation(); closeSearch() }
        const choose = async ({ groupId, id }) => {
          taskRef.current?.abort()
          const guard = new AbortController()
          taskRef.current = guard
          try {
            const allowed = await api('task', { groupId, id }, guard.signal)
            if (guard.signal.aborted) return
            if (allowed === true && openTask({ groupId, taskId: id })) { dismiss(); return }
          } catch (error) {
            if (guard.signal.aborted) return
          }
          setState(prev => ({ ...prev, status: 'error', error: t('taskMissing'), value: { ...prev.value, tasks: [] } }))
          inputRef.current?.focus()
        }
        const move = event => {
          if (event.nativeEvent?.isComposing || !['ArrowDown', 'ArrowUp'].includes(event.key)) return
          const rows = [...dialogRef.current.querySelectorAll('.sfts-hit:enabled')]
          if (!rows.length) return
          event.preventDefault()
          const index = rows.indexOf(event.currentTarget)
          const next = index + (event.key === 'ArrowDown' ? 1 : -1)
          if (next < 0) inputRef.current?.focus()
          else rows[Math.min(next, rows.length - 1)].focus()
        }
        const navigation = (session, seq) => {
          if (central && !session.local) {
            const title = session.href ? fmt(t('openRemote'), { device: session.deviceId }) : t('previewOnly')
            return { title, disabled: !session.href, onKeyDown: move,
              onClick: () => window.open(session.href, '_blank', 'noopener,noreferrer') }
          }
          return { title: t('open'), onKeyDown: move, onClick: () => {
            taskRef.current?.abort()
            closeSearch()
            openSession(session.sessionId, seq ?? undefined)
          } }
        }
        // Escape on a nonempty search field otherwise clears the query and keeps the dialog open.
        const escape = event => {
          if (event.key !== 'Escape' || event.nativeEvent.isComposing || event.defaultPrevented) return
          event.preventDefault()
          dismiss()
        }
        return h('dialog', { ref: dialogRef, className: 'sfts-dialog', 'aria-labelledby': 'sfts-title', onKeyDown: escape,
          onClose: event => { if (!event.currentTarget.open) closeSearch() }, onCancel: dismiss },
          h('div', { className: 'sfts-page' },
          h('style', null, CSS),
          h('div', { className: 'sfts-inner' },
            h('div', { className: 'sfts-header' },
              h('h2', { className: 'sfts-title', id: 'sfts-title' }, t('title')),
              h('button', { type: 'button', className: 'sfts-btn sfts-icon sfts-close', 'aria-label': t('close'), onClick: dismiss },
                h('svg', { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, 'aria-hidden': true }, h('path', { d: 'm6 6 12 12M18 6 6 18' })))),
            h('form', { className: 'sfts-bar', role: 'search', onSubmit: (e) => { e.preventDefault(); run(0) } },
              h('input', {
                ref: inputRef, className: 'sfts-input', type: 'search', value: query, placeholder: t('placeholder'),
                'aria-label': t('title'), name: 'query', autoCorrect: 'off', autoCapitalize: 'none', spellCheck: false,
                onKeyDown: move, onChange: e => change(setQuery, e.target.value),
              }),
              h('button', { type: 'submit', className: 'sfts-btn primary' }, t('search'))),
            h('div', { className: 'sfts-modes', role: 'group', 'aria-label': t('mode') },
              h('span', null, t('mode')),
              ['title', 'fulltext', 'semantic', ...(status?.crossDevice ? ['central'] : [])].map(id => h('span', { key: id, title: id === 'semantic' && semantic?.phase === 'disabled' ? t('semanticDisabled') : undefined },
                h('button', { type: 'button', className: 'sfts-chip', 'aria-pressed': mode === id,
                  disabled: id === 'semantic' && semantic?.phase === 'disabled',
                  onClick: () => change(setMode, id) }, t(`${id}Mode`))))),
            central ? h('div', { className: 'sfts-feedback' }, t('centralHint'))
              : mode === 'semantic' || semantic?.phase === 'error'
              ? h('div', { className: stopped || retrying || semantic?.phase === 'error' ? 'sfts-error' : 'sfts-feedback',
                  role: stopped || retrying ? 'alert' : 'status', 'aria-live': 'polite' }, semanticText) : null,
            h('details', { className: 'sfts-filter-details' },
              h('summary', null, t('filters'), h('span', { className: 'sfts-filter-summary' }, summary)),
            h('div', { className: 'sfts-filters' },
              h('div', { className: 'sfts-group', role: 'group', 'aria-label': t('range') },
                h('span', null, t('range')),
                h('select', { className: 'sfts-select', 'aria-label': t('range'), value: range, onChange: e => change(setRange, e.target.value) },
                  RANGES.map(([id, key]) => h('option', { key: id, value: id }, t(key)))),
                range === 'custom' ? h(React.Fragment, null,
                  h('input', { type: 'date', className: 'sfts-date', 'aria-label': t('from'), value: customFrom, onChange: e => change(setCustomFrom, e.target.value) }),
                  h('span', null, '–'),
                  h('input', { type: 'date', className: 'sfts-date', 'aria-label': t('to'), value: customTo, onChange: e => change(setCustomTo, e.target.value) })) : null),
              !central && h(React.Fragment, null,
              h('div', { className: 'sfts-group' },
                h('span', null, t('workspace')),
                h('select', { className: 'sfts-select', value: cwd, onChange: e => change(setCwd, e.target.value), 'aria-label': t('workspace') },
                  h('option', { value: '' }, t('allWorkspaces')),
                  (status?.workspaces ?? []).map(w => h('option', { key: w.cwd, value: w.cwd, title: w.cwd }, `${baseName(w.cwd)} (${w.sessions})`)))),
              h('div', { className: 'sfts-group', role: 'group', 'aria-label': t('roles') },
                h('span', null, t('roles')),
                roleOptions.map(role => h('button', {
                  key: role, type: 'button', className: 'sfts-chip', 'aria-pressed': roles[role], onClick: () => toggleRole(role),
                }, t(role)))),
              h('div', { className: 'sfts-group' },
                h('span', null, t('sort')),
                h('select', { className: 'sfts-select', 'aria-label': t('sort'), value: sort, onChange: e => change(setSort, e.target.value) },
                  ['relevance', 'recent'].map(id => h('option', { key: id, value: id }, t(id))))),
              h('label', { className: 'sfts-check' },
                h('input', { type: 'checkbox', checked: subagents, onChange: e => change(setSubagents, e.target.checked) }), t('subagents'))))),
            h('div', { className: 'sfts-meta' },
              h('span', null,
                value ? fmt(t('results'), { sessions: value.totalSessions, hits: value.totalHits }) + (value.truncated ? t('capped') : '') : ''),
              !central && h('details', { className: 'sfts-index' },
                h('summary', null,
                status ? (indexing
                  ? fmt(t('indexing'), { done: status.indexing.done, total: status.indexing.total })
                  : fmt(t('indexed'), { sessions: status.sessions, docs: status.documents })) : t(statusFailed ? 'indexRetry' : 'indexLoading')),
                mode !== 'semantic' && semantic?.phase !== 'error' && h('div', { className: 'sfts-feedback', role: 'status', 'aria-live': 'polite', 'aria-atomic': true }, semanticText),
              h('span', { className: 'sfts-meta-actions' },
                h('button', { type: 'button', className: 'sfts-btn small', onClick: () => api('reindex', {}).then(() => loadStatus(true)).catch(() => {}) }, t('reindex')),
                h('button', { type: 'button', className: 'sfts-btn small', onClick: () => api('reindex', { full: true }).then(() => loadStatus(true)).catch(() => {}) }, t('rebuild')),
                h('a', { className: 'sfts-btn small', href: 'https://github.com/xuhuaiqu/dsh-session-fts/issues/new', target: '_blank', rel: 'noopener noreferrer' }, t('feedback'))))),
            h('div', { className: 'sfts-feedback', role: 'status', 'aria-live': 'polite' }, state.status === 'loading' ? t('searching') : ''),
            state.status === 'error' ? h('div', { className: 'sfts-error', role: 'alert' }, central
              ? t(state.error === 'invalid_search' ? 'invalidSearch' : 'centralError') : fmt(t('error'), { msg: state.error })) : null,
            !central && !value && state.status === 'idle' ? h('div', { className: 'sfts-empty' }, t('hint')) : null,
            tasks.length ? h('section', { 'aria-label': t('tasks'), className: 'sfts-list' },
              h('div', { className: 'sfts-tasks' }, t('tasks'),
                h('span', { role: 'status' },
                  activity?.changed ? h('strong', null, t('changed')) : null,
                  activity?.unavailable ? ` ${t('unavailable')}` : null),
                h('button', { type: 'button', className: 'sfts-btn sfts-icon', 'aria-label': t('refresh'), onClick: () => { inputRef.current?.focus(); run(0) } },
                  h('svg', { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
                    h('path', { d: 'M20 5v5h-5M20 10a8.25 8.25 0 1 0 0 4' })))),
              tasks.map(task => h('article', { key: JSON.stringify([task.groupId, task.id]), className: 'sfts-card' },
                h('button', { type: 'button', className: 'sfts-hit sfts-task', onKeyDown: move, onBlur: () => taskRef.current?.abort(), onClick: () => choose(task) },
                  h('span', { className: 'sfts-card-title' }, task.title),
                  task.groupTitle ? h('b', null, task.groupTitle) : null,
                  activity?.waiting.get(task.groupId)?.has(task.id) ? h('strong', { className: 'sfts-waiting' }, t('waiting')) : null,
                  h('span', { className: 'sfts-card-sub' }, [t(task.status), task.branch, task.id].filter(Boolean).join(' · ')))))) : null,
            value && !tasks.length && value.sessions.length === 0 ? h('div', { className: 'sfts-empty' }, t('none')) : null,
            value ? h('div', { className: 'sfts-list' },
              value.sessions.map(session => h('article', { key: JSON.stringify([session.deviceId, session.sessionId]), className: 'sfts-card' },
              h('button', { type: 'button', className: 'sfts-card-head sfts-hit', ...navigation(session) },
                h('span', { className: 'sfts-card-title' }, central
                  ? [session.deviceId, baseName(session.cwd), session.local ? '' : session.href ? '↗' : t('previewOnly')].filter(Boolean).join(' · ')
                  : session.title || t('untitled')),
                h('span', { className: 'sfts-card-sub' },
                  [central ? '' : baseName(session.cwd), fmt(t('hits'), { n: session.hits }), fmtTime(session.lastMatchAt)].filter(Boolean).join(' · '))),
              session.matches.map(match => h('button', { key: match.id ?? match.seq, type: 'button', className: 'sfts-match sfts-hit',
                ...navigation(session, match.seq),
                'aria-label': central ? undefined : `${t('open')} · ${t(match.role)} · ${fmtTime(match.time)} · #${match.seq}` },
                h('span', { className: 'sfts-role' }, t(match.role)),
                h('span', { className: 'sfts-snippet' },
                  h(Highlight, { text: match.snippet, terms }),
                  h('span', { className: 'sfts-time' }, fmtTime(match.time)))))))) : null,
            value && state.key === searchKey && value.sessions.length < value.totalSessions ? h('button', {
              type: 'button', className: 'sfts-btn', onClick: () => run(value.sessions.length), disabled: state.status === 'loading',
            }, t('more')) : null)))
      }
    }

    return {
      inject: ['slots', 'locale', 'uiWorkspace'],
      apply(ctx) {
        for (const [locale, dict] of Object.entries(DICT)) ctx.effect(() => ctx.locale.register(NS, locale, dict), `session-fts: ${locale}`)
        const t = ctx.locale.bind(NS)
        const subscribeLocale = fn => ctx.locale.subscribe(fn)
        const localeSnapshot = () => ctx.locale.getSnapshot()
        function useT() { useSyncExternalStore(subscribeLocale, localeSnapshot); return t }
        const navigation = makeNavigation(ctx)
        ctx.effect(() => () => navigation.cancel(), 'session-fts: navigation lifetime')
        function NavigationNotice() {
          const translate = useT()
          const state = useSyncExternalStore(navigation.subscribe, navigation.getSnapshot)
          // A landed hit needs no confirmation: the conversation is already showing
          // it. Only work in progress and failures keep a bottom notice.
          if (!state || state.phase === 'idle' || state.phase === 'done') return null
          const message = state.phase === 'loading' ? fmt(translate('locating'), { pages: state.pages ?? 0 }) : translate(state.code)
          return h('div', { role: state.phase === 'error' ? 'alert' : 'status', 'aria-live': 'polite',
            style: { pointerEvents: 'none', position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', maxWidth: 'min(90vw, 560px)', padding: '10px 14px', borderRadius: 8,
              background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)', border: '1px solid var(--dsw-alias-border-l2)', fontSize: 13 } },
            message)
        }
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({ name: 'shell.overlay', id: 'session-fts-navigation', locale: NS }, NavigationNotice))
        const Page = makePage({ useT, openTask: key => ctx.get('botTeamTaskSearch')?.open(key), openSession: navigation.open, cancelNavigation: navigation.cancel })
        // The shell occurrence owns readiness, so an unmounted overlay never swallows search.
        let snapshot = { open: false, revision: 0 }, ready = false
        const listeners = new Set()
        const publish = next => { snapshot = next; for (const listener of listeners) listener() }
        const search = { getSnapshot: () => snapshot, subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener) } }
        const closeSearch = () => { if (snapshot.open) publish({ ...snapshot, open: false }) }
        const setReady = value => { ready = value; if (!value) closeSearch() }
        ctx.slots.inject('shell.overlay', () => {
          ctx.slots.register({ name: 'shell.overlay', id: 'session-fts-dialog', locale: NS,
            inject: () => ({ hooks: { search }, closeSearch, setReady }) }, Page)
          ctx.effect(() => ctx.get('uiWorkspace')?.registerSearchHandler?.(() => {
            if (!ready) return false
            publish({ open: true, revision: snapshot.revision + 1 })
            return true
          }), 'session-fts: unified search opener')
        })
      },
    }
  },
})
