type SessionRecordView = {
  key: string
  issuedAtMs: number
  expiresAtMs: number
  active: boolean
}

export type IdentitySessionPort = {
  list: (userId: string, nowMs: number) => Promise<ReadonlyArray<SessionRecordView>>
  issue: (userId: string, nowMs: number) => Promise<string>
  revoke: (key: string) => void
  recentActor: (key: string, nowMs: number) => Promise<string | null>
  digest: (value: string) => Promise<string>
}
