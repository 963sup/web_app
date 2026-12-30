import { useDesktop } from './-appearance'
import { Avatar, AvatarFallback } from '@/interfaces/shadcn/avatar'
import { Button } from '@/interfaces/shadcn/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/interfaces/shadcn/card'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import type { IconName, IconTone } from '@/interfaces/shadcn/icon'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Separator } from '@/interfaces/shadcn/separator'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import type { AchievementListDto } from '../../modules/achievements/application/achievements-grant.dtos'
import { AchievementBadgesStrip } from '../../modules/achievements/presentation/achievements-badge.components'
import { achievementsListQueryOptions } from '../../modules/achievements/presentation/achievements-grant.query-options'
import { CollaborationOwnerReposSection } from '../../modules/collaboration/presentation/collaboration-repository-overview.components'
import type { OwnerRepoItem } from '../../modules/collaboration/presentation/collaboration-repository-overview.components'
import { OperationsWorkforce } from '../../modules/operations/presentation/operations-workforce.components'
import type { WorkforceView } from '../../modules/operations/presentation/operations-workforce.components'
import {
  OrganizationAuditPanel,
  OrganizationMembersPanel,
} from '../../modules/organization/presentation/organization-governance.components'
import type { OrganizationAuditEntry } from '../../modules/organization/presentation/organization-governance.components'
import { OrganizationOwnerTeamsSection } from '../../modules/organization/presentation/organization-team-detail.components'
import type { OwnerTeamItem } from '../../modules/organization/presentation/organization-team-detail.components'
import { ProjectOwnerSection } from '../../modules/project/presentation/project-list.components'
import type { OwnerProjectItem } from '../../modules/project/presentation/project-list.components'
import type {
  SocialListDto,
  SocialSummaryDto,
} from '../../modules/social/application/social-follow.dtos'
import {
  SocialFollowButton,
  SocialFollowList,
  SocialStatsRow,
} from '../../modules/social/presentation/social-follow.components'
import {
  socialListQueryOptions,
  socialQueryKeys,
  socialSummaryQueryOptions,
} from '../../modules/social/presentation/social-follow.query-options'
import { PublicDetails } from '../../modules/identity/presentation/identity-public.components'
import type { PublicProfile } from '../../modules/identity/presentation/identity-public.components'
import { userInitials } from '@/interfaces/shadcn/format'
import { isUuid } from '../../shared/primitives/values'
import { callWorkspace, postIdentity } from '../web/workspace-api'
import { PageLayout } from './-shell'
import { useInvalidateWorkspace, useWorkspace } from './-workspace'

type OwnerView =
  | {
      kind: 'user'
      profile?: PublicProfile
      handle: string
      isSelf: boolean
      repos: Array<OwnerRepoItem>
      projects: Array<OwnerProjectItem>
    }
  | {
      kind: 'organization'
      org: string
      name: string
      role: string
      canAdmin: boolean
      following: boolean
      discussionSource?: string
      basePermission?: 'none' | 'read' | 'write'
      memberCount?: number
      repos: Array<OwnerRepoItem>
      teams: Array<OwnerTeamItem>
      projects: Array<OwnerProjectItem>
    }

type OwnerSection =
  | 'repos'
  | 'projects'
  | 'teams'
  | 'members'
  | 'followers'
  | 'following'
  | 'attendance'
  | 'salaryBand'
  | 'compensation'
  | 'settlement'
  | 'settings'
  | 'audit'

const sectionTitles: Record<OwnerSection, string> = {
  repos: '儲存庫',
  projects: '專案',
  teams: '團隊',
  members: '成員',
  followers: '粉絲',
  following: '追蹤中',
  attendance: '出勤',
  salaryBand: '薪資帶',
  compensation: '薪酬',
  settlement: '結算',
  settings: '組織設定',
  audit: '稽核紀錄',
}

const validSections = new Set(Object.keys(sectionTitles))

const permissionLabels: Record<string, string> = {
  admin: '管理',
  write: '寫入',
  read: '讀取',
}

const manageIdentity = (operation: Record<string, string | number>) =>
  postIdentity({ action: 'manage', operation })

const isWorkforceSection = (
  section: OwnerSection | null,
): section is 'attendance' | 'salaryBand' | 'compensation' | 'settlement' =>
  section === 'attendance' ||
  section === 'salaryBand' ||
  section === 'compensation' ||
  section === 'settlement'

export const Route = createFileRoute('/$owner/')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { section?: OwnerSection; achievement?: string } => {
    const value = typeof search.section === 'string' ? search.section : undefined
    const achievement =
      typeof search.achievement === 'string' && search.achievement.trim()
        ? search.achievement.trim()
        : undefined
    return {
      ...(value && validSections.has(value) ? { section: value as OwnerSection } : {}),
      ...(achievement ? { achievement } : {}),
    }
  },
  component: OwnerPage,
})

function OwnerPage() {
  const desktop = useDesktop()
  const { owner } = Route.useParams()
  const { section = null, achievement } = Route.useSearch()
  const queryClient = useQueryClient()
  const invalidateWorkspace = useInvalidateWorkspace()
  const isBrowser = typeof window !== 'undefined'
  const { data, loading, error, reload } = useWorkspace<OwnerView>('owner:' + owner, () =>
    callWorkspace<OwnerView>({ op: 'owner', owner }),
  )

  const orgSlug = data?.kind === 'organization' ? data.org : ''
  const userSlug = data?.kind === 'user' ? data.handle : ''
  const workforce = useWorkspace<WorkforceView>(
    'workforce:' + orgSlug,
    () => callWorkspace<WorkforceView>({ action: 'view', organizationId: orgSlug }, 'workforce'),
    Boolean(orgSlug && isWorkforceSection(section)),
  )
  const socialSummary = useQuery(
    socialSummaryQueryOptions(
      userSlug,
      () => callWorkspace<SocialSummaryDto>({ op: 'social', action: 'summary', target: userSlug }),
      Boolean(userSlug) && isBrowser,
    ),
  )
  const followListKind = section === 'followers' || section === 'following' ? section : 'followers'
  const socialList = useQuery(
    socialListQueryOptions(
      userSlug,
      followListKind,
      () =>
        callWorkspace<SocialListDto>({
          op: 'social',
          action: followListKind,
          target: userSlug,
        }),
      Boolean(userSlug && (section === 'followers' || section === 'following')) && isBrowser,
    ),
  )
  const achievements = useQuery(
    achievementsListQueryOptions(
      userSlug,
      () => callWorkspace<AchievementListDto>({ op: 'achievements', target: userSlug }),
      Boolean(userSlug) && isBrowser,
    ),
  )

  const [busy, setBusy] = useState(false)
  const [followBusy, setFollowBusy] = useState<string | null>(null)
  const [note, setNote] = useState('')

  async function run(op: Record<string, string | number | undefined>) {
    setBusy(true)
    setNote('')
    try {
      await callWorkspace(op)
      reload()
      invalidateWorkspace('home')
    } catch {
      setNote('操作失敗，請確認名稱格式及存取權限。')
    } finally {
      setBusy(false)
    }
  }

  async function runGovernance(operation: Record<string, string | number>) {
    setBusy(true)
    setNote('')
    try {
      await manageIdentity(operation)
      reload()
      invalidateWorkspace('home')
    } catch {
      setNote('操作失敗，請確認名稱格式及存取權限。')
    } finally {
      setBusy(false)
    }
  }

  async function toggleFollow(target: string, nextFollow: boolean, organization = false) {
    setFollowBusy(target)
    setNote('')
    try {
      if (organization) {
        await callWorkspace({ op: 'followOrganization', org: target, active: nextFollow })
        await queryClient.invalidateQueries({ queryKey: ['workspace', 'owner', owner] })
        invalidateWorkspace('activityFeed')
        return
      }
      await callWorkspace({
        op: 'social',
        action: nextFollow ? 'follow' : 'unfollow',
        target,
      })
      await queryClient.invalidateQueries({ queryKey: socialQueryKeys.all })
    } catch {
      setNote('無法更新追蹤狀態，請稍後再試。')
    } finally {
      setFollowBusy(null)
    }
  }

  const slug = data ? (data.kind === 'user' ? data.handle : data.org) : owner
  const displaySlug = isUuid(slug)
    ? data?.kind === 'user' && data.isSelf
      ? '我的帳號'
      : '使用者'
    : slug
  const canCreate = data ? (data.kind === 'user' ? data.isSelf : data.canAdmin) : false
  const canCreateProject = data ? (data.kind === 'user' ? data.isSelf : true) : false
  const postWorkforce = (operation: Record<string, unknown>) =>
    callWorkspace(operation, 'workforce')

  const menuRows: Array<{
    key: OwnerSection
    label: string
    icon: IconName
    tone: IconTone
    count?: number
  }> = !data
    ? []
    : data.kind === 'organization'
      ? [
          { key: 'repos', label: '儲存庫', icon: 'book', tone: 'zinc', count: data.repos.length },
          {
            key: 'projects',
            label: '專案',
            icon: 'folder',
            tone: 'slate',
            count: data.projects.length,
          },
          { key: 'teams', label: '團隊', icon: 'users', tone: 'blue', count: data.teams.length },
          { key: 'members', label: '成員', icon: 'user', tone: 'violet', count: data.memberCount },
          { key: 'attendance', label: '出勤', icon: 'clock', tone: 'emerald' },
          ...(data.canAdmin
            ? ([
                { key: 'salaryBand', label: '薪資帶', icon: 'layers', tone: 'amber' },
                { key: 'compensation', label: '薪酬', icon: 'wallet', tone: 'blue' },
                { key: 'settlement', label: '結算', icon: 'receipt', tone: 'slate' },
                { key: 'settings', label: '組織設定', icon: 'settings', tone: 'slate' },
                { key: 'audit', label: '稽核紀錄', icon: 'receipt', tone: 'slate' },
              ] as const)
            : []),
        ]
      : [
          { key: 'repos', label: '儲存庫', icon: 'book', tone: 'zinc', count: data.repos.length },
          {
            key: 'projects',
            label: '專案',
            icon: 'folder',
            tone: 'slate',
            count: data.projects.length,
          },
        ]

  const crumbs = [
    ...(data?.kind === 'organization' ? [{ label: '組織', to: '/organizations' }] : []),
    ...(section ? [{ label: displaySlug, to: '/' + slug }] : []),
  ]

  return (
    <PageLayout crumbs={crumbs} loading={loading} error={error}>
      {data && (
        <div className="grid min-w-0 gap-5">
          {section ? (
            <header className="flex items-center gap-2 border-b border-border pb-3">
              <Button
                variant="ghost"
                size="icon"
                nativeButton={false}
                role="link"
                aria-label="返回空間總覽"
                render={<Link to="/$owner" params={{ owner }} />}
                onClick={() => setNote('')}
              >
                <Icon name="arrow-left" className="size-5" />
              </Button>
              <div className="min-w-0">
                <h1 className="text-xl font-semibold tracking-tight">{sectionTitles[section]}</h1>
              </div>
            </header>
          ) : (
            <header className="grid gap-3 border-b border-border pb-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-4">
                  {data.kind === 'organization' ? (
                    <IconTile
                      name="building"
                      tone="amber"
                      className="size-14 rounded-2xl [&>svg]:size-7"
                    />
                  ) : (
                    <Avatar className="size-14">
                      <AvatarFallback className="text-base font-semibold">
                        {data.profile?.avatar ||
                          userInitials(data.profile?.displayName || data.handle, '我')}
                      </AvatarFallback>
                    </Avatar>
                  )}
                  <div className="grid min-w-0 gap-0.5">
                    <h1 className="truncate text-2xl font-semibold tracking-tight">
                      {data.kind === 'organization'
                        ? data.name
                        : data.profile?.displayName ||
                          (isUuid(data.handle) ? displaySlug : '@' + data.handle)}
                    </h1>
                    {(data.kind === 'organization' ||
                      (data.profile?.displayName && !isUuid(data.handle))) && (
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {data.kind === 'organization'
                          ? (data.name.toLowerCase() === data.org.toLowerCase()
                              ? ''
                              : data.org + ' · ') + (data.role === 'owner' ? '擁有者' : '成員')
                          : '@' + data.handle}
                      </p>
                    )}
                  </div>
                </div>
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
              </div>
              {data.kind === 'user' && <PublicDetails profile={data.profile} />}

              {data.kind === 'user' && (
                <div className="grid gap-2.5">
                  <SocialStatsRow
                    owner={slug}
                    followerCount={socialSummary.data?.followerCount}
                    followingCount={socialSummary.data?.followingCount}
                  />
                  {achievements.data && achievements.data.badges.length > 0 && (
                    <AchievementBadgesStrip
                      owner={slug}
                      badges={achievements.data.badges}
                      initialSlug={achievement}
                    />
                  )}
                </div>
              )}
            </header>
          )}

          {note && (
            <p role="alert" className="text-sm text-destructive">
              {note}
            </p>
          )}

          {section === null && (
            <div className="grid min-w-0 gap-5">
              {data.kind === 'organization' && data.discussionSource && (
                <Link
                  className="flex min-h-11 items-center font-medium text-primary"
                  to="/$owner/$repo/discussions"
                  params={{ owner: data.org, repo: data.discussionSource }}
                >
                  組織討論區
                </Link>
              )}
              {data.repos.length > 0 && (
                <section aria-label="精選儲存庫" className="grid gap-2">
                  <h2 className="text-sm font-semibold text-foreground">精選儲存庫</h2>
                  <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
                    {data.repos.slice(0, 6).map((repo) => (
                      <Link
                        key={repo.name}
                        to="/$owner/$repo"
                        params={{ owner: slug, repo: repo.name }}
                        className="w-60 shrink-0 snap-start"
                      >
                        <Card
                          size="sm"
                          className="h-full border border-border/80 bg-card/70 transition-colors hover:bg-muted/50"
                        >
                          <CardHeader>
                            <CardTitle className="truncate">{repo.name}</CardTitle>
                            <CardDescription>
                              {permissionLabels[repo.permission] ?? repo.permission}
                            </CardDescription>
                          </CardHeader>
                        </Card>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              <section
                aria-label="空間功能"
                className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border"
              >
                {menuRows.map((item, idx) => (
                  <div key={item.key}>
                    {idx > 0 && <Separator inset />}
                    <Button
                      variant="ghost"
                      nativeButton={false}
                      role="link"
                      render={
                        <Link to="/$owner" params={{ owner }} search={{ section: item.key }} />
                      }
                      className="h-14 w-full justify-between rounded-none px-4 font-normal hover:bg-muted/50"
                    >
                      <span className="flex items-center gap-3.5 text-sm font-medium">
                        <IconTile name={item.icon} tone={item.tone} />
                        <span>{item.label}</span>
                      </span>
                      <span className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
                        {item.count !== undefined && <span>{item.count}</span>}
                        <Icon name="chevron-right" className="size-4 text-muted-foreground/70" />
                      </span>
                    </Button>
                  </div>
                ))}
              </section>
            </div>
          )}

          {data.kind === 'user' && (section === 'followers' || section === 'following') && (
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

          {section === 'repos' && (
            <CollaborationOwnerReposSection
              ownerSlug={slug}
              repos={data.repos}
              canCreate={canCreate}
              busy={busy}
              onCreate={(repo) =>
                void runGovernance({
                  op: 'repository',
                  kind: data.kind === 'organization' ? 'organization' : 'personal',
                  ownerId: data.kind === 'organization' ? data.org : slug,
                  name: repo,
                  action: 'create',
                })
              }
            />
          )}

          {section === 'projects' && (
            <ProjectOwnerSection
              ownerKind={data.kind}
              ownerSlug={data.kind === 'organization' ? data.org : slug}
              projects={data.projects}
              canCreate={canCreateProject}
              busy={busy}
              onCreate={({ title, description }) =>
                void run({ op: 'project', owner: slug, action: 'create', title, description })
              }
            />
          )}

          {data.kind === 'organization' && section === 'teams' && (
            <OrganizationOwnerTeamsSection
              org={data.org}
              teams={data.teams}
              canAdmin={data.canAdmin}
              busy={busy}
              onCreate={({ team, parent }) =>
                void runGovernance({
                  op: 'team',
                  org: data.org,
                  action: 'create',
                  team,
                  ...(parent ? { parent } : {}),
                })
              }
            />
          )}

          {section === 'settings' &&
            (data.kind === 'organization' && data.canAdmin ? (
              <>
                {desktop && (
                  <label className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-sm font-medium">
                    組織討論來源
                    <NativeSelect
                      aria-label="組織討論來源"
                      value={data.discussionSource ?? ''}
                      disabled={busy}
                      onChange={(e) =>
                        void runGovernance({
                          op: 'discussionSource',
                          org: data.org,
                          target: e.target.value,
                        })
                      }
                    >
                      <NativeSelectOption value="">未設定</NativeSelectOption>
                      {data.repos.map((repo) => (
                        <NativeSelectOption key={repo.name} value={repo.name}>
                          {repo.name}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </label>
                )}
                <section
                  aria-label="儲存庫預設權限"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/60 px-4 py-3"
                >
                  <div className="grid gap-0.5">
                    <h2 className="text-sm font-medium">成員預設儲存庫權限</h2>
                    <p className="text-xs text-muted-foreground">
                      套用於組織內所有有效成員；若隸屬企業，實際上限受企業政策約束。
                    </p>
                  </div>
                  <NativeSelect
                    aria-label="成員預設儲存庫權限"
                    value={data.basePermission ?? 'none'}
                    disabled={busy}
                    onChange={(event) => {
                      const next = event.target.value
                      if (next === 'none' || next === 'read' || next === 'write') {
                        void runGovernance({
                          op: 'basePermission',
                          org: data.org,
                          target: next,
                        })
                      }
                    }}
                  >
                    <NativeSelectOption value="none">無預設權限</NativeSelectOption>
                    <NativeSelectOption value="read">讀取</NativeSelectOption>
                    <NativeSelectOption value="write">寫入</NativeSelectOption>
                  </NativeSelect>
                </section>
              </>
            ) : (
              <p role="alert">僅組織管理員可存取組織設定。</p>
            ))}
          {data.kind === 'organization' && section === 'members' && (
            <div className="grid min-w-0 gap-5">
              <OrganizationMembersPanel
                org={data.org}
                canAdmin={data.canAdmin}
                onMutated={() => {
                  reload()
                  invalidateWorkspace('home')
                }}
                post={manageIdentity}
              />
            </div>
          )}

          {data.kind === 'organization' && isWorkforceSection(section) && (
            <OperationsWorkforce
              organizationId={data.org}
              section={section}
              canAdmin={data.canAdmin}
              repositories={data.repos}
              view={workforce.data}
              viewError={!!workforce.error}
              onReload={workforce.reload}
              post={postWorkforce}
            />
          )}
          {data.kind === 'organization' && section === 'audit' && (
            <OrganizationAuditPanel
              org={data.org}
              canAdmin={data.canAdmin}
              onLoad={() =>
                callWorkspace<Array<OrganizationAuditEntry>>({
                  op: 'audit',
                  scopeKind: 'organization',
                  scopeId: data.org,
                })
              }
            />
          )}
        </div>
      )}
    </PageLayout>
  )
}
