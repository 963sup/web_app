export type VerifiedProof = {
  provider: 'firebase' | 'line' | 'telegram'
  issuer: string
  subject: string
  proof: string
}
export type Action = 'login' | 'register' | 'bind'
