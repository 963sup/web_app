const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Formats a handle for display, masking raw UUIDs for accounts without a handle. */
export function formatUserLabel(handle: string): string {
  return UUID_PATTERN.test(handle) ? '使用者' : '@' + handle
}

/** Returns compact avatar fallback initials for a user handle. */
export function userInitials(handle: string, selfFallback = '用'): string {
  return UUID_PATTERN.test(handle) ? selfFallback : handle.slice(0, 2).toUpperCase()
}

/** Formats an epoch millisecond timestamp as a compact GitHub-style relative age. */
export function formatRelativeAge(createdAt: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - createdAt) / 1000))
  if (diffSec < 60) return '剛剛'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h`
  const diffDay = Math.floor(diffHr / 24)
  if (diffDay < 30) return `${diffDay}d`
  const diffMo = Math.floor(diffDay / 30)
  if (diffMo < 12) return `${diffMo}mo`
  return `${Math.floor(diffDay / 365)}y`
}

const period = new Intl.DateTimeFormat('zh-TW', {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})
export function workPeriod({ startAt, endAt }: { startAt: number; endAt: number }) {
  const hours = Number(((endAt - startAt) / 3600000).toFixed(2))
  return `${period.formatRange(startAt, endAt)} · ${hours} 小時`
}
