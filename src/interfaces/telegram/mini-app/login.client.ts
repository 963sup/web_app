import { telegram } from '../../../infrastructure/telegram/mini-app.client'

export async function loginProof(used?: ReadonlySet<string>) {
  return telegram(used)
}
