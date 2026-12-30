import { useDesktop } from './-appearance'
import { useState } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { CollaborationRepoLinks } from '../../modules/collaboration/presentation/collaboration-repository-overview.components'
import type { RepoLinkItem } from '../../modules/collaboration/presentation/collaboration-repository-overview.components'
import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import type { AchievementListDto } from '../../modules/achievements/application/achievements-grant.dtos'
import { AchievementBadgesStrip } from '../../modules/achievements/presentation/achievements-badge.components'
import { achievementsListQueryOptions } from '../../modules/achievements/presentation/achievements-grant.query-options'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import type { LoginAccount } from '../../modules/identity/presentation/identity-login.components'
import { IdentityProfile } from '../../modules/identity/presentation/identity-profile.components'
import type { PublicProfile } from '../../modules/identity/presentation/identity-public.components'
import type { SocialSummaryDto } from '../../modules/social/application/social-follow.dtos'
import { SocialStatsRow } from '../../modules/social/presentation/social-follow.components'
import { socialSummaryQueryOptions } from '../../modules/social/presentation/social-follow.query-options'
import { loginProof, sendIdentity } from '../web/identity-login'
import { callWorkspace } from '../web/workspace-api'
import { Icon } from '@/interfaces/shadcn/icon'
import { useInvalidateWorkspace, useWorkspace } from './-workspace'

type ProfileHomeSummary = {
  feedback?: { owner: string; repo: string }
  profile?: PublicProfile
  organizations?: Array<{ org: string; role: string }>
  personalRepos?: Array<{ owner: string; name: string; permission: string }>
  personalProjects?: Array<{ number: number; title: string; closed: boolean }>
  enterprises?: Array<string>
}

export const Route = createFileRoute('/profile/')({ component: Profile })

function Profile() {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-5 sm:px-6 sm:py-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">我的</h1>
        <Link
          to="/profile/settings"
          className="inline-flex min-h-11 items-center gap-2 px-2 text-sm font-medium"
        >
          <Icon name="settings" className="size-5" />
          設定
        </Link>
      </div>
      <Login
        loginProof={loginProof}
        send={sendIdentity}
        panel={(account) => <ProfileBody key={account.userId} account={account} />}
      />
    </main>
  )
}

function ProfileBody({ account }: { account: LoginAccount }) {
  const invalidate = useInvalidateWorkspace()

  const isBrowser = typeof window !== 'undefined'
  const selfSlug = account.handle ?? account.userId
  const home = useWorkspace<ProfileHomeSummary>('home:' + account.userId, () =>
    callWorkspace<ProfileHomeSummary>({ op: 'home' }),
  )
  const social = useQuery(
    socialSummaryQueryOptions(
      selfSlug,
      () => callWorkspace<SocialSummaryDto>({ op: 'social', action: 'summary', target: selfSlug }),
      isBrowser,
    ),
  )
  const achievements = useQuery(
    achievementsListQueryOptions(
      selfSlug,
      () => callWorkspace<AchievementListDto>({ op: 'achievements', target: selfSlug }),
      isBrowser,
    ),
  )

  const ready = !home.loading && home.data !== null
  const handle = account.handle ?? null
  const organizations = Array.isArray(home.data?.organizations) ? home.data.organizations : []
  const personalRepos = Array.isArray(home.data?.personalRepos) ? home.data.personalRepos : []
  const personalProjects = Array.isArray(home.data?.personalProjects)
    ? home.data.personalProjects
    : []
  const enterprises = Array.isArray(home.data?.enterprises) ? home.data.enterprises : []

  const [open, setOpen] = useState(false)
  const stars = useQuery({
    queryKey: ['workspace', 'stars', account.userId],
    queryFn: () => callWorkspace<Array<RepoLinkItem>>({ op: 'stars' }),
    enabled: open,
    staleTime: 0,
  })
  const desktop = useDesktop()
  const headerMeta =
    social.data || (achievements.data && achievements.data.badges.length > 0) ? (
      <div className="grid gap-3 px-1">
        <SocialStatsRow
          owner={selfSlug}
          followerCount={social.data?.followerCount}
          followingCount={social.data?.followingCount}
        />
        {achievements.data && achievements.data.badges.length > 0 && (
          <AchievementBadgesStrip owner={selfSlug} badges={achievements.data.badges} />
        )}
      </div>
    ) : null

  return (
    <IdentityProfile
      selfSlug={selfSlug}
      handle={handle}
      providers={account.providers}
      organizations={organizations}
      enterprises={enterprises}
      personalRepos={personalRepos}
      personalRepoCount={ready ? personalRepos.length : undefined}
      personalProjectCount={ready ? personalProjects.length : undefined}
      organizationCount={ready ? organizations.length : undefined}
      enterpriseCount={ready ? enterprises.length : undefined}
      headerMeta={
        <>
          {headerMeta}
          {home.data?.feedback && !home.error && (
            <Button
              nativeButton={false}
              role="link"
              variant="outline"
              render={
                <Link
                  to="/$owner/$repo/discussions"
                  params={home.data.feedback}
                  search={desktop ? { compose: true } : {}}
                />
              }
            >
              意見回饋
            </Button>
          )}
          <Button variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
            我的 Stars
          </Button>
          {open &&
            (stars.isFetching ? (
              <p>載入中…</p>
            ) : stars.isError ? (
              <p role="alert">無法載入 Stars</p>
            ) : stars.data?.length ? (
              <CollaborationRepoLinks repos={stars.data} />
            ) : (
              <p>尚未加星</p>
            ))}
        </>
      }
      profile={home.data?.profile}
      ready={ready}
      onSave={async (profile) => {
        await callWorkspace({ op: 'updatePublicProfile', profile })
        invalidate()
      }}
    />
  )
}
