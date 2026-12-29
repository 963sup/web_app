export type SocialSummaryDto = Readonly<{
  targetHandle: string
  followerCount: number
  followingCount: number
  isFollowing: boolean
  isSelf: boolean
}>

export type SocialListItemDto = Readonly<{
  accountId: string
  handle: string
  isSelf: boolean
  isFollowing: boolean
}>

export type SocialListDto = Readonly<{
  kind: 'followers' | 'following'
  items: ReadonlyArray<SocialListItemDto>
}>
