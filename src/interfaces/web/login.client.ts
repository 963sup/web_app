import { google } from '../../infrastructure/firebase/auth.client'

export async function loginProof() {
  return google()
}
