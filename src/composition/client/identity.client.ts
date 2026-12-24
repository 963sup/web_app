import type {
  ClientCredentialProvider,
  ClientCredentialResult,
} from '../../modules/identity/ports/identity-client-credentials.ports'
import { google } from '../../infrastructure/firebase/auth.client'
import { line } from '../../infrastructure/line/liff.client'
import { telegram } from '../../infrastructure/telegram/mini-app.client'

export async function credentials(
  provider: ClientCredentialProvider,
  used?: ReadonlySet<string>,
): Promise<ClientCredentialResult> {
  if (provider === 'firebase') return google()
  if (provider === 'line') return line(used)
  return telegram(used)
}
