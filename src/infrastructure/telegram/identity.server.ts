const encoder = new TextEncoder()
async function key(bytes: BufferSource, usage: KeyUsage) {
  return crypto.subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-256' }, false, [usage])
}
export async function telegramIdentity(raw: string, token: string, now: number) {
  const data = new URLSearchParams(raw)
  const hash = data.get('hash') ?? ''
  if (
    !/^\d+:.+/.test(token) ||
    !/^([0-9a-f]{64})$/.test(hash) ||
    new Set(data.keys()).size !== data.size
  )
    throw Error('Invalid proof')
  data.delete('hash')
  data.sort()
  const lines = Array.from(data, ([name, value]) => {
    if (!/^[a-z_]+$/.test(name) || /[\r\n]/.test(value)) throw Error('Invalid field')
    return name + '=' + value
  })
  const secret = await crypto.subtle.sign(
    'HMAC',
    await key(encoder.encode('WebAppData'), 'sign'),
    encoder.encode(token),
  )
  const signature = Uint8Array.from(hash.match(/../g) ?? [], (v) => parseInt(v, 16))
  if (
    !(await crypto.subtle.verify(
      'HMAC',
      await key(secret, 'verify'),
      signature,
      encoder.encode(lines.join('\n')),
    ))
  )
    throw Error('Invalid signature')
  const time = Number(data.get('auth_date')) * 1000
  const user = JSON.parse(data.get('user') ?? 'null')
  if (
    !Number.isSafeInteger(time) ||
    time > now + 30000 ||
    now - time >= 300000 ||
    !Number.isSafeInteger(user?.id) ||
    user.id <= 0
  )
    throw Error('Invalid data')
  return {
    provider: 'telegram' as const,
    issuer: token.split(':')[0],
    subject: String(user.id),
    proof: hash,
  }
}
