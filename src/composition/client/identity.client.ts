import { google } from '../../infrastructure/firebase/auth.client'
import { line } from '../../infrastructure/line/liff.client'
import { telegram } from '../../infrastructure/telegram/mini-app.client'

export async function credentials(provider: 'firebase' | 'line' | 'telegram') {
  return { firebase: google, line, telegram }[provider]()
}
