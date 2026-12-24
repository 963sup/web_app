async function retryUuid(seed: string): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seed)),
  )
  digest[6] = (digest[6] & 0x0f) | 0x40
  digest[8] = (digest[8] & 0x3f) | 0x80
  const hex = Array.from(digest.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('')
  return (
    hex.slice(0, 8) +
    '-' +
    hex.slice(8, 12) +
    '-' +
    hex.slice(12, 16) +
    '-' +
    hex.slice(16, 20) +
    '-' +
    hex.slice(20, 32)
  )
}

export async function pushLineMessage(
  accessToken: string,
  to: string,
  text: string,
  dedupeKey: string,
  deepLinkUrl?: string,
) {
  if (!accessToken || !to) throw Error('Missing LINE push configuration')
  const combined = deepLinkUrl ? text + '\n' + deepLinkUrl : text
  const safeText = combined.length > 4800 ? combined.slice(0, 4797) + '...' : combined
  const retryKey = await retryUuid(dedupeKey)
  const response = await fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
    headers: {
      Authorization: 'Bearer ' + accessToken,
      'Content-Type': 'application/json',
      'X-Line-Retry-Key': retryKey,
    },
    body: JSON.stringify({
      to,
      messages: [{ type: 'text', text: safeText }],
    }),
  })
  if (!response.ok) throw Error('LINE push failed: ' + response.status)
}
