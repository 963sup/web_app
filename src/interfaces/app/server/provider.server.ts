import { getServices } from './root.server'
import { required } from '../../../infrastructure/config/identity.server'
import { lineIdentity } from '../../../infrastructure/line/identity.server'
import { telegramIdentity } from '../../../infrastructure/telegram/identity.server'

export async function verifyLogin(provider: string, raw: string) {
  if (!raw || typeof raw !== 'string' || raw.length > 16384) throw Error('Invalid credentials')
  switch (provider) {
    case 'line':
      return lineIdentity(raw, required('LINE_CHANNEL_ID'), Date.now())
    case 'telegram':
      return telegramIdentity(raw, required('TELEGRAM_BOT_TOKEN'), Date.now())
    case 'firebase': {
      const result = await getServices().auth.verifyIdToken(raw, true)
      const age = Date.now() - result.auth_time * 1000
      if (
        result.firebase.sign_in_provider !== 'google.com' ||
        !Number.isSafeInteger(age) ||
        age < -30000 ||
        age >= 300000
      )
        throw Error('Reauthenticate')
      return { provider: 'firebase' as const, issuer: result.aud, subject: result.uid, proof: raw }
    }
    default:
      throw Error('Unknown provider')
  }
}
