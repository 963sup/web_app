import type { SocialListDto, SocialSummaryDto } from '../application/social-follow.dtos'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { SocialFollowButton, SocialFollowList, SocialStatsRow } from './social-follow.components'
import {
  socialListQueryOptions,
  socialQueryKeys,
  socialSummaryQueryOptions,
} from './social-follow.query-options'

export function useOwnerSocial(
  userSlug: string,
  orgSlug: string,
  section: string | null,
  api: {
    summary: (input: {
      op: 'social'
      action: 'summary'
      target: string
    }) => Promise<SocialSummaryDto>
    list: (input: {
      op: 'social'
      action: 'followers' | 'following'
      target: string
    }) => Promise<SocialListDto>
    change: (
      input:
        | { op: 'followOrganization'; org: string; active: boolean }
        | { op: 'social'; action: 'follow' | 'unfollow'; target: string },
    ) => Promise<unknown>
  },
  onFollow: (org: boolean) => void,
) {
  const isBrowser = typeof window !== 'undefined'
  const queryClient = useQueryClient()
  const socialSummary = useQuery(
    socialSummaryQueryOptions(
      userSlug,
      () => api.summary({ op: 'social', action: 'summary', target: userSlug }),
      Boolean(userSlug) && isBrowser,
    ),
  )
  const followListKind = section === 'followers' || section === 'following' ? section : 'followers'
  const socialList = useQuery(
    socialListQueryOptions(
      userSlug,
      followListKind,
      () => api.list({ op: 'social', action: followListKind, target: userSlug }),
      Boolean(userSlug && (section === 'followers' || section === 'following')) && isBrowser,
    ),
  )
  const [followBusy, setFollowBusy] = useState<string | null>(null)
  const [note, setNote] = useState('')
  async function toggleFollow(target: string, nextFollow: boolean, organization = false) {
    setFollowBusy(target)
    setNote('')
    try {
      if (organization) {
        await api.change({ op: 'followOrganization', org: target, active: nextFollow })
        onFollow(true)
        return
      }
      await api.change({
        op: 'social',
        action: nextFollow ? 'follow' : 'unfollow',
        target,
      })
      await queryClient.invalidateQueries({ queryKey: socialQueryKeys.all })
      onFollow(false)
    } catch {
      setNote('無法更新追蹤狀態，請稍後再試。')
    } finally {
      setFollowBusy(null)
    }
  }

  const slug = userSlug
  return {
    note,
    button: (
      data: { kind: 'organization'; following: boolean } | { kind: 'user'; isSelf: boolean },
    ) => (
      <>
        {data.kind === 'organization' && (
          <SocialFollowButton
            isFollowing={data.following}
            busy={followBusy === orgSlug}
            onToggle={() => void toggleFollow(orgSlug, !data.following, true)}
          />
        )}
        {data.kind === 'user' && !data.isSelf && socialSummary.data && (
          <SocialFollowButton
            isFollowing={socialSummary.data.isFollowing}
            busy={followBusy === userSlug}
            onToggle={() => void toggleFollow(userSlug, !socialSummary.data.isFollowing)}
          />
        )}
      </>
    ),
    stats: (
      <>
        <SocialStatsRow
          owner={slug}
          followerCount={socialSummary.data?.followerCount}
          followingCount={socialSummary.data?.followingCount}
        />
      </>
    ),
    list: (
      <>
        {!!userSlug && (section === 'followers' || section === 'following') && (
          <>
            {socialList.isPending ? (
              <p className="py-8 text-center text-sm text-muted-foreground">載入中...</p>
            ) : socialList.isError ? (
              <p role="alert" className="py-6 text-center text-sm text-destructive">
                無法載入追蹤清單。
              </p>
            ) : (
              <SocialFollowList
                kind={section}
                items={socialList.data.items}
                busyTarget={followBusy}
                onToggleFollow={(target, nextFollow) => void toggleFollow(target, nextFollow)}
              />
            )}
          </>
        )}
      </>
    ),
  }
}
