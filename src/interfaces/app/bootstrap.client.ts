import { credentials } from '../../composition/client/identity.client'

export async function loginProof(provider: 'firebase' | 'line' | 'telegram') {
  return credentials(provider)
}
