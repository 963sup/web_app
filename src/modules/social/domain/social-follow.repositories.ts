import type { FollowEdge, SocialCounter } from './social-follow.aggregates'

export type SocialStore = {
  getFollow: (edgeId: string) => Promise<FollowEdge | undefined>
  listFollowers: (accountId: string) => Promise<Array<FollowEdge>>
  listFollowing: (accountId: string) => Promise<Array<FollowEdge>>
  saveFollow: (edge: FollowEdge) => void
  deleteFollow: (edgeId: string) => void
  getCounter: (accountId: string) => Promise<SocialCounter | undefined>
  saveCounter: (counter: SocialCounter) => void
}
