export function logStartup(
  event: 'firebase.initialized' | 'firebase.failed' | 'outbox.drain.deferred',
  write: (line: string) => void = console.info,
) {
  const level =
    event === 'firebase.failed' ? 'error' : event === 'outbox.drain.deferred' ? 'warn' : 'info'
  write(
    JSON.stringify({
      time: new Date().toISOString(),
      level,
      event,
    }),
  )
}
