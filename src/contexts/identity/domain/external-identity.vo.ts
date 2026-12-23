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
