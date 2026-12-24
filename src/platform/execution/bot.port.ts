export type BotEnterpriseSlot = {
  slug: string
  boundBy: string
  updatedAt: number
}

export type BotOrganizationSlot = {
  org: string
  boundBy: string
  updatedAt: number
}

export type BotTeamSlot =
  | {
      kind: 'org'
      org: string
      team: string
      boundBy: string
      updatedAt: number
    }
  | {
      kind: 'enterprise'
      enterprise: string
      team: string
      boundBy: string
      updatedAt: number
    }

export type BotProjectSlot = {
  ownerKind: 'personal' | 'organization'
  ownerId: string
  ownerSlug: string
  number: number
  boundBy: string
  updatedAt: number
}

export type BotRepositorySlot = {
  ownerKind: 'personal' | 'organization'
  ownerId: string
  ownerSlug: string
  repo: string
  boundBy: string
  updatedAt: number
}

export type BotGroupContext = {
  enterprise?: BotEnterpriseSlot
  organization?: BotOrganizationSlot
  team?: BotTeamSlot
  project?: BotProjectSlot
  repository?: BotRepositorySlot
}

export type BotStore = {
  receipt: (key: string, now: number) => Promise<string | null>
  recordReceipt: (key: string, reply: string, expiresAtMs: number) => void
  groupContext: (key: string) => Promise<BotGroupContext>
  saveGroupContext: (key: string, context: BotGroupContext) => void
  clearGroupContext: (key: string) => void
}
