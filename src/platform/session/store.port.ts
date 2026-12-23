export type Snapshot = Readonly<{
  userId: string
  issuedAtMs: number
  expiresAtMs: number
  revoked: boolean
}>
export type SessionStore = {
  read: (key: string) => Promise<Snapshot | null>
  create: (key: string, value: Snapshot) => void
  revoke: (key: string) => void
}
