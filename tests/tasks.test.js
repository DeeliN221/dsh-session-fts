import test from 'node:test'
import assert from 'node:assert/strict'
import { searchTasks } from '../host/tasks.js'

test('task query matches branches and IDs within the requested directory and dates', () => {
  const rows = ['a', 'b'].map((cwd, i) => ({ cwd, groupId: cwd, groupTitle: '界面', id: 'T-77', title: 'Café', status: 'pending', branch: 'feat/login', updatedAt: i + 1, description: 'private' }))
  const find = (query, filters) => searchTasks(rows, { query, limit: 20, ...filters })
  assert.deepEqual(find('feat/LOGIN 界面', {cwd: 'a'}).map(row => row.groupId), ['a'])
  assert.deepEqual(find('T-77 cafe', {from: 2}).map(row => row.groupId), ['b'])
  assert.equal(find('private').length, 0)
  assert.equal('description' in find('cafe')[0], false)
})
