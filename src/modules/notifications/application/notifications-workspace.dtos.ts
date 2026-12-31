type InboxItem = {
  sourceEventId: string
  id: string
  reason: string
  threadKind: 'issue' | 'discussion'
  ownerHandle: string
  repoName: string
  threadNumber: number
  title: string
  summary: string
  unread: boolean
  saved: boolean
  done: boolean
  updatedAt: number
  deepLinkPath: string
}
export type InboxView = {
  nextCursor: string | null
  unreadCount: number
  items: Array<InboxItem>
}
export type SubscriptionState = 'watching' | 'participating' | 'ignored' | null
export type SubscriptionView = {
  repository: SubscriptionState
  thread: SubscriptionState
  nextThread: 'watching' | 'ignored' | null
}
export type WatchersView = {
  count: number
  items: Array<{
    accountId: string
    handle: string
    updatedAt: number
  }>
}
export type PreferenceView = {
  webEnabled: boolean
  lineEnabled: boolean
  telegramEnabled: boolean
  participatingOnly: boolean
  muteSelf: boolean
  quietHoursStart: number | null
  quietHoursEnd: number | null
}
