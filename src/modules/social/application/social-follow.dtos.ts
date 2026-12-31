import { flag, numeric, one, readonlyList, shape, text } from '../../../shared/primitives/schema'
import type { Value } from '../../../shared/primitives/schema'

export const readSocialSummaryDto = shape({
  targetHandle: text,
  followerCount: numeric,
  followingCount: numeric,
  isFollowing: flag,
  isSelf: flag,
})
export const readSocialListDto = shape({
  kind: one('followers', 'following'),
  items: readonlyList(shape({ accountId: text, handle: text, isSelf: flag, isFollowing: flag })),
})

export type SocialSummaryDto = Readonly<Value<typeof readSocialSummaryDto>>
export type SocialListDto = Readonly<Value<typeof readSocialListDto>>
export type SocialListItemDto = SocialListDto['items'][number]
