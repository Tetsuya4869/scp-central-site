export function withFavoriteValue(previous, rawId, value) {
  const id = typeof rawId === 'string' ? rawId.trim() : ''
  if (!id || typeof value !== 'boolean' || previous.has(id) === value) return previous
  const next = new Set(previous)
  if (value) next.add(id)
  else next.delete(id)
  return next
}
