export type AccountChannelBinding = Readonly<{
  provider: 'line' | 'telegram'
  issuer: string
  subject: string
}>

export type AccountChannelInfo = Readonly<{
  accountId: string
  active: boolean
  handle: string | null
  channels: ReadonlyArray<AccountChannelBinding>
}>

export type AccountChannelLookup = (accountId: string) => Promise<AccountChannelInfo | null>
