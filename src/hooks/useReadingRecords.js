import { useState, useCallback, useEffect } from 'react'
import { withCheckedValue } from './useChecklist.js'
import { withFavoriteValue } from './useFavorites.js'
import { mergeReadDates, removeReadDates } from './useReadDates.js'
import { normalizeTimestampRecord } from '../utils/timestamps.js'

const keys = { read: 'scp-checklist-v1', favorite: 'scp-favorites-v1', dates: 'scp-readdates-v1' }

function flags(raw) {
  const ids = JSON.parse(raw ?? '[]')
  if (!Array.isArray(ids)) throw new Error('Invalid article list')
  return new Set(ids)
}

function dates(raw) {
  const value = JSON.parse(raw ?? '{}')
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid dates')
  return normalizeTimestampRecord(value)
}

// Compare the actual transition, even if a subsequent edit restored the same flag.
export function affectsUndo(event, change) {
  if (!change) return false
  if (event.key === null) return true
  const isDate = change.type === 'read' && event.key === keys.dates
  if (!isDate && event.key !== keys[change.type]) return false
  const value = raw => isDate ? dates(raw).get(change.id) : flags(raw).has(change.id)
  try { return value(event.oldValue) !== value(event.newValue) }
  catch { return true }
}

export function commitRecord(storage, type, id, undo) {
  const key = keys[type]
  const before = storage.getItem(key)
  const previous = flags(before)
  const previousValue = previous.has(id)
  const read = type === 'read'
  const history = read ? dates(storage.getItem(keys.dates)) : null
  const previousDate = history?.get(id) ?? null
  if (undo && (undo.nextValue !== previousValue || undo.nextDate !== previousDate)) return null

  const nextValue = !previousValue
  const nextDate = undo ? undo.previousDate : read && nextValue ? Date.now() : null
  const update = read ? withCheckedValue : withFavoriteValue
  const next = update(previous, id, nextValue)
  const patch = { [type]: next }
  if (read) {
    patch.dates = nextDate == null
      ? removeReadDates(history, id)
      : mergeReadDates(history, id, nextDate, { overwriteExisting: true })
  }

  // Keep the v1 backup format. Roll back the flag if saving its date fails.
  const serialized = JSON.stringify([...next])
  storage.setItem(key, serialized)
  try {
    if (read && history !== patch.dates) {
      storage.setItem(keys.dates, JSON.stringify(Object.fromEntries(patch.dates)))
    }
  } catch (error) {
    if (storage.getItem(key) === serialized) {
      if (before === null) storage.removeItem(key)
      else storage.setItem(key, before)
    }
    throw error
  }
  return { patch, change: { type, id, previousValue, nextValue, previousDate, nextDate } }
}

function load(field) {
  const parse = field === 'dates' ? dates : flags
  try { return parse(localStorage.getItem(keys[field])) }
  catch { return parse(null) }
}

export function useReadingRecords() {
  const [records, setRecords] = useState(() => ({
    read: load('read'), favorite: load('favorite'), dates: load('dates'),
  }))
  const [lastChange, setLastChange] = useState(null)

  useEffect(() => {
    const sync = event => {
      if (event.storageArea !== localStorage) return
      const patch = {}
      for (const field of Object.keys(keys)) {
        if (event.key === null || event.key === keys[field]) patch[field] = load(field)
      }
      if (!Object.keys(patch).length) return
      setRecords(current => ({ ...current, ...patch }))
      setLastChange(change => affectsUndo(event, change) ? null : change)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  const commit = useCallback((type, id, undo) => {
    const result = commitRecord(localStorage, type, id, undo)
    if (result) setRecords(current => ({ ...current, ...result.patch }))
    setLastChange(undo ? null : result.change)
    return result?.change.nextValue
  }, [])

  const isChecked = useCallback(id => records.read.has(id), [records.read])
  const isFavorite = useCallback(id => records.favorite.has(id), [records.favorite])
  const getReadDate = useCallback(id => {
    const timestamp = records.dates.get(id)
    return timestamp ? new Date(timestamp) : null
  }, [records.dates])
  return { checked: records.read, favorites: records.favorite, isChecked, isFavorite, getReadDate, commit, lastChange, setLastChange }
}
