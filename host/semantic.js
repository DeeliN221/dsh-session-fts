/** Local semantic search runs entirely in a disposable worker and derived SQLite cache. */
import { Worker } from 'node:worker_threads'

export const DEFAULT_LOAD_TIMEOUT_MS = 300_000

function notReady(phase, detail) {
  if (!['idle', 'loading', 'waiting', 'indexing'].includes(phase)) {
    return new Error(detail || `Semantic search is not ready (${phase})`)
  }
  return Object.assign(new Error(`Semantic search is not ready (${phase}). Retry when indexing has started.`),
    { code: 'semantic_not_ready' })
}

export class SemanticSearch {
  constructor(config) {
    this.config = config
    this.status = { phase: config.semantic.enabled ? 'idle' : 'disabled', ready: false,
      done: 0, indexed: 0, total: 0, error: null, lastError: null, model: config.semantic.model }
    this.worker = null
    this.pending = new Map()
    this.nextId = 0
    this.closed = false
    this.refreshing = null
    this.requested = false
  }

  _clearLoadTimer() {
    clearTimeout(this.loadTimer)
    this.loadTimer = null
  }

  _start() {
    if (this.worker) return
    const worker = new Worker(new URL('./semantic-worker.js', import.meta.url), { workerData: this.config })
    this.worker = worker
    const fail = error => {
      if (this.closed || this.worker !== worker) return
      this._clearLoadTimer()
      this.worker = null
      this.status = { ...this.status, phase: 'error', ready: false, error: error.message,
        errorCode: error.code, lastError: error.message }
      for (const request of this.pending.values()) request.reject(error)
      this.pending.clear()
    }
    worker.on('message', message => {
      if (this.worker !== worker) return
      if (message.closed) { this.closedAck?.(); return }
      if (this.closed) return
      if (message.modelLoaded) {
        this._clearLoadTimer()
        worker.postMessage({ type: 'beginIndexing' })
        return
      }
      if (message.status) {
        this.status = message.status
        if (this.status.phase !== 'loading') this._clearLoadTimer()
        else if (!this.loadTimer) {
          this.loadTimer = setTimeout(() => {
            if (this.worker !== worker) return
            fail(Object.assign(new Error('Semantic model loading timed out'), { code: 'semantic_load_timeout' }))
            void worker.terminate()
          }, this.config.semantic.loadTimeoutMs ?? DEFAULT_LOAD_TIMEOUT_MS)
        }
        return
      }
      const request = this.pending.get(message.id)
      if (!request) return
      this.pending.delete(message.id)
      if (message.pendingPhase) request.reject(notReady(message.pendingPhase, this.status.error))
      else if (message.error) request.reject(new Error(message.error))
      else request.resolve(message.result)
    })
    worker.on('error', fail)
    worker.on('exit', code => fail(new Error(`Semantic worker exited unexpectedly (code ${code})`)))
  }

  _request(type, query) {
    if (this.closed) return Promise.reject(new Error('Semantic search is closed'))
    if (!this.config.semantic.enabled) return Promise.reject(new Error('Semantic search is disabled'))
    if (this.pending.size >= 8) return Promise.reject(new Error('Semantic search queue is full; retry shortly'))
    this._start()
    const id = ++this.nextId
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.worker.postMessage({ id, type, query })
    })
  }

  dirty(docs) {
    if (docs === undefined || docs.length) this.dirtySinceRefresh = true
  }

  /** Warm the model lazily and reconcile derived chunks after lexical indexing. */
  refresh() {
    if (!this.config.semantic.enabled || this.closed) return Promise.resolve()
    if (this.refreshing) { this.refreshAgain = true; return this.refreshing }
    this.dirtySinceRefresh = false
    if (this.status.phase === 'idle' || this.status.phase === 'error') {
      this.status = { ...this.status, phase: 'loading', error: null, lastError: null, errorCode: undefined }
    }
    this.refreshing = (async () => {
      do {
        this.refreshAgain = false
        await this._request('refresh')
      } while (this.refreshAgain && !this.closed)
    })().catch(error => {
      if (!this.closed && !this.status.ready && this.status.phase !== 'error') {
        this.status = { ...this.status, phase: 'error', error: error.message, lastError: error.message }
      }
      throw error
    }).finally(() => { this.refreshing = null })
    return this.refreshing
  }

  search(normalizedRequest) {
    this.requested = true
    if (this.config.semantic.enabled && !this.status.ready && !this.refreshing) {
      void this.refresh().catch(() => {})
    }
    if (this.closed) return Promise.reject(new Error('Semantic search is closed'))
    if (!this.status.ready) return Promise.reject(notReady(this.status.phase, this.status.error))
    return this._request('search', normalizedRequest)
  }

  async close() {
    if (this.closed) return
    this.closed = true
    this.status = { ...this.status, phase: 'closed', ready: false }
    for (const request of this.pending.values()) request.reject(new Error('Semantic search is closed'))
    this.pending.clear()
    // Termination also interrupts downloads/inference without waiting for the model.
    this._clearLoadTimer()
    const worker = this.worker
    if (worker) {
      await new Promise(resolve => {
        const timer = setTimeout(resolve, 500)
        this.closedAck = () => { clearTimeout(timer); resolve() }
        worker.postMessage({ type: 'close' })
      })
      this.closedAck = null
      this.worker = null
      await worker.terminate()
    }
  }
}
