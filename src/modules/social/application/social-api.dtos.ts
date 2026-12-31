import { readSocialListDto, readSocialSummaryDto } from './social-follow.dtos'

import { endpoint, flag, numeric, shape, text } from '../../../shared/primitives/schema'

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
