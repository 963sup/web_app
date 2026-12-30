import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import type { AchievementListDto } from '../../modules/achievements/application/achievements-grant.dtos'
import { AchievementBadgesStrip } from '../../modules/achievements/presentation/achievements-badge.components'
import { achievementsListQueryOptions } from '../../modules/achievements/presentation/achievements-grant.query-options'
import { IdentityHandleForm } from '../../modules/identity/presentation/identity-handle.components'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import type { LoginAccount } from '../../modules/identity/presentation/identity-login.components'
import { IdentityProfile } from '../../modules/identity/presentation/identity-profile.components'
import { identitySessionQueryKey } from '../../modules/identity/presentation/identity-session.query-options'
import type { SocialSummaryDto } from '../../modules/social/application/social-follow.dtos'
import { SocialStatsRow } from '../../modules/social/presentation/social-follow.components'
import { socialSummaryQueryOptions } from '../../modules/social/presentation/social-follow.query-options'
import { loginProof, sendIdentity } from '../web/identity-login'
import { callWorkspace } from '../web/workspace-api'
import { Tools } from './-shell'
import { useWorkspace } from './-workspace'

type ProfileHomeSummary = {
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
        <span className="text-xl font-semibold">我的</span>
        <Tools topic="個人設定" />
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
  const queryClient = useQueryClient()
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
      headerMeta={headerMeta}
    >
      <details className="border-t border-border pt-3">
        <summary className="cursor-pointer py-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          個人代號
        </summary>
        <div className="pt-3">
          <IdentityHandleForm
            currentHandle={handle}
            onClaim={async (nextHandle) => {
              const result = await callWorkspace<{ handle: string }>({
                op: 'claimHandle',
                handle: nextHandle,
              })
              await queryClient.invalidateQueries({ queryKey: identitySessionQueryKey })
              home.reload()
              return result
            }}
          />
        </div>
      </details>
    </IdentityProfile>
  )
}
