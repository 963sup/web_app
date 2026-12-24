import { firebaseGoogleLogin } from '../../infrastructure/firebase/runtime.server'
import { required } from '../../infrastructure/config/identity.server'
import { lineIdentity } from '../../infrastructure/line/identity.server'
import { telegramIdentity } from '../../infrastructure/telegram/identity.server'

export async function verifyLogin(provider: string, raw: string) {
  if (!raw || typeof raw !== 'string' || raw.length > 16384) throw Error('Invalid credentials')
  switch (provider) {
    case 'line':
      return lineIdentity(raw, required('LINE_CHANNEL_ID'), Date.now())
    case 'telegram':
      return telegramIdentity(raw, required('TELEGRAM_BOT_TOKEN'), Date.now())
    case 'firebase': {
      return firebaseGoogleLogin(raw)
    }
    default:
      throw Error('Unknown provider')
  }
}
