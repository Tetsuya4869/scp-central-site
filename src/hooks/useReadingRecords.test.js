import { expect, it } from 'vitest'
import { affectsUndo, commitRecord } from './useReadingRecords.js'

const id = 'JP-1'
const favorite = 'scp-favorites-v1'
const dates = 'scp-readdates-v1'
function memory() {
  const data = new Map()
  return {
    getItem: key => data.get(key) ?? null,
    setItem(key, value) {
      if (key === this.blocked) throw new Error('quota')
      data.set(key, value)
    },
    removeItem: key => data.delete(key),
  }
}

it('invalidates undo across a remove/re-add, but keeps it for unrelated articles', () => {
  const { change } = commitRecord(memory(), 'favorite', id)
  const event = { key: favorite, oldValue: '["JP-1"]', newValue: '[]' }
  expect(affectsUndo(event, change)).toBe(true)
  expect(affectsUndo({ ...event, newValue: '["JP-1","JP-2"]' }, change)).toBe(false)
  expect(affectsUndo({ ...event, key: 'scp-checklist-v1' }, change)).toBe(false)
})

it('can retry undo after a failed favorite write', () => {
  const storage = memory()
  commitRecord(storage, 'favorite', id)
  const { change } = commitRecord(storage, 'favorite', id)
  storage.blocked = favorite
  expect(() => commitRecord(storage, 'favorite', id, change)).toThrow('quota')
  expect(storage.getItem(favorite)).toBe('[]')
  storage.blocked = null
  expect(commitRecord(storage, 'favorite', id, change).patch.favorite.has(id)).toBe(true)
})

it('rolls back a failed date write and restores the original timestamp on undo', () => {
  const storage = memory()
  storage.blocked = dates
  expect(() => commitRecord(storage, 'read', id)).toThrow('quota')
  expect(storage.getItem('scp-checklist-v1')).toBeNull()
  storage.blocked = null
  const original = commitRecord(storage, 'read', id)
  const { change } = commitRecord(storage, 'read', id)
  const restored = commitRecord(storage, 'read', id, change)
  expect(restored.patch.dates).toEqual(original.patch.dates)
  storage.setItem(dates, '{"JP-1":100}')
  expect(commitRecord(storage, 'read', id, original.change)).toBeNull()
})
