import { telegram } from '../../../infrastructure/telegram/mini-app.client'

export function loginProof(used?: ReadonlySet<string>) {
  return telegram(used)
}
