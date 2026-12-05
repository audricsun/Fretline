const FAVORITES_KEY = 'fretline:v1:favorites'

export function readFavorites(): Set<string> {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(FAVORITES_KEY) ?? '[]') as unknown
    if (!Array.isArray(parsed)) return new Set()
    return new Set(
      parsed.filter((value): value is string => typeof value === 'string' && value.length > 0)
    )
  } catch {
    return new Set()
  }
}

export function writeFavorites(ids: Set<string>): void {
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify([...ids]))
  } catch {
    // A full quota should not block liking a track.
  }
}
