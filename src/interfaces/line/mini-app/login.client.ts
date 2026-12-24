import { line } from '../../../infrastructure/line/liff.client'

export async function loginProof(used?: ReadonlySet<string>) {
  return line(used)
}
