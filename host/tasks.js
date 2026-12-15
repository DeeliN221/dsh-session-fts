/** Read the current owner's group tasks on demand. No task text enters the session index. */
const fold = value => String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()

function matchName(name, term) {
  if (name.startsWith(term)) return 0
  if (name.includes(term)) return 1
  let i = 0, previous = ''
  for (const c of name) {
    if (c === term[i] && (i || !/[\p{L}\p{N}]/u.test(previous))) i++
    if (i === term.length) return 2
    previous = c
  }
  return Infinity
}

export function searchTasks(tasks, { query, from, to, cwd, limit, sort }) {
  const terms = fold(query).split(/\s+/).filter(Boolean)
  const hits = []
  for (const task of tasks) {
    const { id, groupId, groupTitle, title, branch, status, updatedAt } = task
    if ((cwd && task.cwd !== cwd) || updatedAt < from || updatedAt > to) continue
    const names = [title, groupTitle, id, `#${id}`, branch].map(fold)
    const rank = Math.max(...terms.map(term => Math.min(...names.map(name => matchName(name, term)))))
    if (Number.isFinite(rank)) hits.push({ rank, updatedAt, row: { id, groupId, groupTitle, title, branch, status } })
  }
  hits.sort((a, b) => (sort === 'recent' ? 0 : a.rank - b.rank) || b.updatedAt - a.updatedAt)
  return hits.slice(0, limit).map(hit => hit.row)
}
