import type { SocialListDto, SocialSummaryDto } from './social-follow.dtos'
import { endpoint, flag, list, numeric, one, shape, text } from '../../../shared/primitives/schema'
import type { Check } from '../../../shared/primitives/schema'

const readSocialSummaryDto: Check<SocialSummaryDto> = shape({
  targetHandle: text,
  followerCount: numeric,
  followingCount: numeric,
  isFollowing: flag,
  isSelf: flag,
})
const readSocialListDto: Check<SocialListDto> = shape({
  kind: one('followers', 'following'),
  items: list(shape({ accountId: text, handle: text, isSelf: flag, isFollowing: flag })),
})
const target = { target: text }
const following = shape({ following: flag, followerCount: numeric })
export const socialApi = {
  social: {
    summary: endpoint(target, readSocialSummaryDto),
    following: endpoint(target, readSocialListDto),
    followers: endpoint(target, readSocialListDto),
    follow: endpoint(target, following),
    unfollow: endpoint(target, following),
  },
  followOrganization: { '': endpoint({ org: text, active: flag }, shape({ following: flag })) },
}
