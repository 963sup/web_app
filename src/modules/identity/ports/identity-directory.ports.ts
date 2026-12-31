type ResolvedOwner = {
  kind: 'personal' | 'organization'
  targetId: string
  slug: string
}

export type OrganizationLookupPort = (slug: string) => Promise<{ org: string } | null>

export type UserDirectoryPort = {
  displayUser: (uid: string) => Promise<string>
  resolveOwner: (raw: unknown) => Promise<ResolvedOwner>
  resolveUserTarget: (raw?: unknown) => Promise<string>
  resolveMentions: (text?: string) => Promise<Array<string>>
}

export type ReserveOrganizationHandle = (slug: string) => Promise<void>
