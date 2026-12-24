export function externalIdentity(
  provider: 'firebase' | 'line' | 'telegram',
  issuer: string,
  subject: string,
) {
  if (
    !['firebase', 'line', 'telegram'].includes(provider) ||
    [issuer, subject].some((v) => typeof v !== 'string' || !v || v !== v.trim() || v.length > 256)
  )
    throw Error('Invalid identity')
  return Object.freeze({
    provider,
    issuer,
    subject,
    key: JSON.stringify([provider, issuer, subject]),
  })
}
export type Identity = ReturnType<typeof externalIdentity>

export function restoreIdentity(value: unknown) {
  if (
    !value ||
    typeof value !== 'object' ||
    !('provider' in value) ||
    !('issuer' in value) ||
    !('subject' in value) ||
    !('key' in value)
  )
    throw Error('Missing identity')
  const { provider, issuer, subject, key } = value
  if (
    (provider !== 'firebase' && provider !== 'line' && provider !== 'telegram') ||
    typeof issuer !== 'string' ||
    typeof subject !== 'string'
  )
    throw Error('Invalid identity')
  const identity = externalIdentity(provider, issuer, subject)
  if (key !== identity.key) throw Error('Invalid identity key')
  return identity
}
