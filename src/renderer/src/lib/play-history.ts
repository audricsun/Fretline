const PLAY_HISTORY_KEY = 'fretline:v1:last-played'
const PLAY_HISTORY_LIMIT = 250

export type PlayHistory = Record<string, number>

export function readPlayHistory(): PlayHistory {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(PLAY_HISTORY_KEY) ?? '{}') as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const history: PlayHistory = {}
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'number' && Number.isFinite(value)) history[id] = value
    }
    return history
  } catch {
    return {}
  }
}

export function markPlayed(id: string): void {
  if (!id) return
  const history = readPlayHistory()
  history[id] = Date.now()

  const entries = Object.entries(history).sort((a, b) => b[1] - a[1])
  const trimmed = Object.fromEntries(entries.slice(0, PLAY_HISTORY_LIMIT))
  try {
    window.localStorage.setItem(PLAY_HISTORY_KEY, JSON.stringify(trimmed))
  } catch {
    // A full quota should not block opening a piece.
  }
}

export function lastPlayedAt(history: PlayHistory, id: string): number {
  return history[id] ?? 0
}
