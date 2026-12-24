import type { Auth } from 'firebase-admin/auth'

export async function verifyGoogleIdentity(
  verify: (raw: string, checkRevoked: boolean) => ReturnType<Auth['verifyIdToken']>,
  raw: string,
  now: () => number,
) {
  const result = await verify(raw, true)
  const age = now() - result.auth_time * 1000
  if (
    result.firebase.sign_in_provider !== 'google.com' ||
    !Number.isSafeInteger(age) ||
    age < -30000 ||
    age >= 300000
  )
    throw Error('Reauthenticate')
  return { provider: 'firebase' as const, issuer: result.aud, subject: result.uid, proof: raw }
}
