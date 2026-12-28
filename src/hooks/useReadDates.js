import { normalizeTimestamp } from '../utils/timestamps.js'

function normalizeIds(ids) {
  const values = typeof ids === 'string' || typeof ids === 'number' ? [ids] : ids
  if (!values || typeof values[Symbol.iterator] !== 'function') return []
  return [...new Set([...values].filter(id => id != null).map(String).filter(Boolean))]
}

export function mergeReadDates(previous, ids, timestamp, { overwriteExisting = false } = {}) {
  const normalizedIds = normalizeIds(ids)
  const normalizedTimestamp = normalizeTimestamp(timestamp)
  if (!normalizedIds.length || normalizedTimestamp === undefined) return previous
  let next = null
  for (const id of normalizedIds) {
    if (!overwriteExisting && previous.has(id)) continue
    if (previous.get(id) === normalizedTimestamp) continue
    if (!next) next = new Map(previous)
    next.set(id, normalizedTimestamp)
  }
  return next ?? previous
}

export function removeReadDates(previous, ids) {
  const normalizedIds = normalizeIds(ids)
  if (!normalizedIds.length) return previous
  let next = null
  for (const id of normalizedIds) {
    if (!previous.has(id)) continue
    if (!next) next = new Map(previous)
    next.delete(id)
  }
  return next ?? previous
}
