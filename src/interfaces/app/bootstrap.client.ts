import { credentials } from '../../composition/client/identity.client'

export async function loginProof(
  provider: 'firebase' | 'line' | 'telegram',
  used?: ReadonlySet<string>,
) {
  return credentials(provider, used)
}
