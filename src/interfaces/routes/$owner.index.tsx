import { UserHeading } from '../../modules/identity/presentation/identity-owner.components'
import { OrganizationHeading } from '../../modules/organization/presentation/organization-links.components'
import { useOwnerSocial } from '../../modules/social/presentation/social-owner.components'
import { OwnerBadges } from '../../modules/achievements/presentation/achievements-owner.components'
import { FeaturedRepositories } from '../../modules/collaboration/presentation/collaboration-featured.components'
import { OrganizationSettings } from '../../modules/organization/presentation/organization-settings.components'
import { Button } from '@/interfaces/shadcn/button'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import type { IconName, IconTone } from '@/interfaces/shadcn/icon'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link, createFileRoute } from '@tanstack/react-router'
import { callWorkspace, postIdentity, sendWorkforce } from '../web/workspace-api'
import { useInvalidateWorkspace, useWorkspace } from './-workspace'
import { OrganizationAuditPanel } from '../../modules/organization/presentation/organization-audit.components'
import { useDesktop } from './-appearance'
import { CollaborationOwnerReposSection } from '../../modules/collaboration/presentation/collaboration-repository-list.components'
import { PositionsPanel } from '../../modules/workforce/presentation/workforce-positions.components'
import { DocumentsPanel } from '../../modules/documents/presentation/documents-panel.components'
import { AttendancePanel } from '../../modules/attendance/presentation/attendance-panel.components'
import { CompensationPanel } from '../../modules/compensation/presentation/compensation-panel.components'
import { PayrollSettlementPanel } from '../../modules/payroll/presentation/payroll-settlement.components'
import { OrganizationMembersPanel } from '../../modules/organization/presentation/organization-governance.components'
import { OrganizationOwnerTeamsSection } from '../../modules/organization/presentation/organization-team-detail.components'
import { ProjectOwnerSection } from '../../modules/project/presentation/project-list.components'
import { PublicDetails } from '../../modules/identity/presentation/identity-public.components'
import { isUuid } from '../../shared/primitives/values'
import { PageLayout } from './-shell'

type OwnerSection =
  | 'repos'
  | 'projects'
  | 'teams'
  | 'members'
  | 'positions'
  | 'documents'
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
  positions: '人力編制',
  documents: '文件',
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

const manageIdentity = (operation: Record<string, string | number>) =>
  postIdentity({ action: 'manage', operation })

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
  const invalidateWorkspace = useInvalidateWorkspace()
  const { data, loading, error, reload } = useWorkspace('owner:' + owner, () =>
    callWorkspace({ op: 'owner', owner }),
  )

  const orgSlug = data?.kind === 'organization' ? data.org : ''
  const userSlug = data?.kind === 'user' ? data.handle : ''
  function onSaved() {
    reload()
    invalidateWorkspace('home')
  }
  const social = useOwnerSocial(
    userSlug,
    orgSlug,
    section,
    { summary: callWorkspace, list: callWorkspace, change: callWorkspace },
    (organization) => {
      if (organization) reload()
      invalidateWorkspace('activityFeed')
    },
  )
  const slug = data ? (data.kind === 'user' ? data.handle : data.org) : owner
  const displaySlug = isUuid(slug)
    ? data?.kind === 'user' && data.isSelf
      ? '我的帳號'
      : '使用者'
    : slug
  const canCreate = !!data?.canCreateRepository
  const canCreateProject = !!data?.canCreateProject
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
          { key: 'positions', label: '人力編制', icon: 'users', tone: 'emerald' },
          { key: 'documents', label: '文件', icon: 'file-text', tone: 'amber' },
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
                {data.kind === 'user' ? (
                  <UserHeading data={data} displaySlug={displaySlug} />
                ) : (
                  <OrganizationHeading data={data} />
                )}
                {social.button(data)}
              </div>
              {data.kind === 'user' && <PublicDetails profile={data.profile} />}

              {data.kind === 'user' && (
                <div className="grid gap-2.5">
                  {social.stats}
                  <OwnerBadges slug={slug} achievement={achievement} load={callWorkspace} />
                </div>
              )}
            </header>
          )}

          {social.note && (
            <p role="alert" className="text-sm text-destructive">
              {social.note}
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
              <FeaturedRepositories slug={slug} repos={data.repos} />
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

          {social.list}
          {section === 'repos' && (
            <CollaborationOwnerReposSection
              ownerSlug={slug}
              repos={data.repos}
              canCreate={canCreate}
              kind={data.kind === 'user' ? 'personal' : 'organization'}
              submit={manageIdentity}
              onSaved={onSaved}
            />
          )}

          {section === 'projects' && (
            <ProjectOwnerSection
              ownerKind={data.kind}
              ownerSlug={slug}
              projects={data.projects}
              canCreate={canCreateProject}
              submit={callWorkspace}
              onSaved={onSaved}
            />
          )}

          {data.kind === 'organization' && section === 'teams' && (
            <OrganizationOwnerTeamsSection
              org={data.org}
              teams={data.teams}
              canAdmin={data.canAdmin}
              submit={manageIdentity}
              onSaved={onSaved}
            />
          )}
          {section === 'settings' &&
            (data.kind === 'organization' ? (
              <OrganizationSettings
                key={data.org}
                desktop={desktop}
                data={data}
                postIdentity={postIdentity}
                onSaved={onSaved}
              />
            ) : (
              <p role="alert">僅組織管理員可存取組織設定。</p>
            ))}
          {data.kind === 'organization' && section === 'members' && (
            <div className="grid min-w-0 gap-5">
              <PositionsPanel
                key={data.org}
                org={data.org}
                submit={callWorkspace}
                members={(titles) => (
                  <OrganizationMembersPanel
                    titles={titles}
                    org={data.org}
                    canAdmin={data.canAdmin}
                    onMutated={onSaved}
                    post={manageIdentity}
                  />
                )}
              />
            </div>
          )}
          {data.kind === 'organization' && section === 'positions' && (
            <PositionsPanel
              key={data.org}
              org={data.org}
              submit={callWorkspace}
              salaryLink={
                <Link
                  className="text-sm underline"
                  to="/$owner"
                  params={{ owner }}
                  search={{ section: 'salaryBand' }}
                >
                  管理薪資帶
                </Link>
              }
            />
          )}
          {data.kind === 'organization' && section === 'documents' && (
            <DocumentsPanel
              org={data.org}
              submit={(input) => callWorkspace(input as Parameters<typeof callWorkspace>[0])}
            />
          )}

          {data.kind === 'organization' && section === 'attendance' && (
            <AttendancePanel
              organizationId={data.org}
              canAdmin={data.canAdmin}
              repositories={data.repos}
              loadView={() => sendWorkforce({ action: 'view', organizationId: data.org })}
              loadPolicy={(repositoryName) =>
                sendWorkforce({
                  action: 'locationPolicy',
                  organizationId: data.org,
                  repositoryName,
                })
              }
              configurePolicy={(repositoryName, policy) =>
                sendWorkforce({
                  action: 'configureLocationPolicy',
                  organizationId: data.org,
                  repositoryName,
                  policy,
                })
              }
              submitAction={(request) =>
                sendWorkforce(
                  request.action === 'clockOut'
                    ? {
                        action: 'clockOut',
                        organizationId: data.org,
                        ...(request.location ? { location: request.location } : {}),
                      }
                    : {
                        action: request.action,
                        organizationId: data.org,
                        repositoryName: request.repositoryName,
                        ...(request.location ? { location: request.location } : {}),
                      },
                )
              }
            />
          )}
          {data.kind === 'organization' &&
            (section === 'salaryBand' || section === 'compensation') && (
              <>
                {section === 'salaryBand' && data.canAdmin && (
                  <Link
                    className="text-sm underline"
                    to="/$owner"
                    params={{ owner }}
                    search={{ section: 'positions' }}
                  >
                    前往人力編制建立職等
                  </Link>
                )}
                <CompensationPanel
                  organizationId={data.org}
                  section={section}
                  canAdmin={data.canAdmin}
                  loadView={() => sendWorkforce({ action: 'view', organizationId: data.org })}
                  submitAction={(payload) =>
                    sendWorkforce(payload as Parameters<typeof sendWorkforce>[0])
                  }
                />
              </>
            )}
          {data.kind === 'organization' && section === 'settlement' && (
            <PayrollSettlementPanel
              organizationId={data.org}
              canAdmin={data.canAdmin}
              loadView={() => sendWorkforce({ action: 'view', organizationId: data.org })}
              submitAction={(payload) =>
                sendWorkforce(payload as Parameters<typeof sendWorkforce>[0])
              }
            />
          )}
          {data.kind === 'organization' && section === 'audit' && (
            <OrganizationAuditPanel
              org={data.org}
              canAdmin={data.canAdmin}
              onLoad={callWorkspace}
            />
          )}
        </div>
      )}
    </PageLayout>
  )
}
