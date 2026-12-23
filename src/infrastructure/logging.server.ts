export function logStartup(
  event: 'firebase.initialized' | 'firebase.failed',
  write: (line: string) => void = console.info,
) {
  write(
    JSON.stringify({
      time: new Date().toISOString(),
      level: event === 'firebase.failed' ? 'error' : 'info',
      event,
    }),
  )
}
