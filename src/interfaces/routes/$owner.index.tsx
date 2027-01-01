import { BusinessGrants } from '../../modules/authorization/ui'
import { OrganizationOwnerTeamsSection } from '../../modules/team/ui'
import { PublicDetails, UserHeading } from '../../modules/identity/ui'
import {
  OrganizationAuditPanel,
  OrganizationHeading,
  OrganizationMembersPanel,
  OrganizationSettings,
} from '../../modules/organization/ui'
import { useOwnerSocial } from '../../modules/social/ui'
import { OwnerBadges } from '../../modules/achievements/ui'
import {
  CollaborationOwnerReposSection,
  FeaturedRepositories,
} from '../../modules/collaboration/ui'
import { ApprovalQueue, OwnerNavigation, sectionTitles } from '../../modules/my-work/ui'
import { MemberTitles, PositionsPanel } from '../../modules/workforce/ui'
import { DocumentsPanel } from '../../modules/documents/ui'
import { TimePanel } from '../../modules/timesheet/ui'
import { AttendancePanel } from '../../modules/attendance/ui'
import { CompensationPanel } from '../../modules/compensation/ui'
import { PayrollSettlementPanel } from '../../modules/payroll/ui'
import { ProjectOwnerSection } from '../../modules/project/ui'
import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import { Link, createFileRoute } from '@tanstack/react-router'
import { callWorkspace, loadApprovalQueue, postIdentity, sendWorkforce } from '../web/workspace-api'
import { useInvalidateWorkspace, useWorkspace } from './-workspace'
import { useDesktop } from './-appearance'
import { isUuid } from '../../shared/primitives/values'
import { PageLayout } from './-shell'

const clockActions = { in: 'clockIn', out: 'clockOut' } as const
type OwnerSection = keyof typeof sectionTitles
function isTimeSection(s: OwnerSection | null) {
  return s === 'scheduling' || s === 'leave' || s === 'timesheet'
}
const validSections = new Set(Object.keys(sectionTitles))

const manageIdentity = (operation: Record<string, string | number>) =>
  postIdentity({ action: 'manage', operation })

export const Route = createFileRoute('/$owner/')({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    section?: OwnerSection
    achievement?: string
    team?: string
    source?: 'home' | 'inbox'
    review?: boolean
    clock?: 'in' | 'out'
  } => {
    const value = typeof search.section === 'string' ? search.section : undefined
    const achievement =
      typeof search.achievement === 'string' && search.achievement.trim()
        ? search.achievement.trim()
        : undefined
    return {
      ...(value && validSections.has(value) ? { section: value as OwnerSection } : {}),
      ...(value === 'positions' && typeof search.team === 'string' ? { team: search.team } : {}),
      ...((value === 'leave' || value === 'timesheet') && search.review === true
        ? { review: true }
        : {}),
      ...(value === 'attendance' && (search.clock === 'in' || search.clock === 'out')
        ? { clock: search.clock }
        : {}),
      ...(value &&
      ['leave', 'timesheet', 'compensation', 'settlement'].includes(value) &&
      (search.source === 'home' || search.source === 'inbox')
        ? { source: search.source }
        : {}),
      ...(achievement ? { achievement } : {}),
    }
  },
  component: OwnerPage,
})

function OwnerPage() {
  const navigate = Route.useNavigate()
  const desktop = useDesktop()
  const { owner } = Route.useParams()
  const { section = null, achievement, team, review, clock, source } = Route.useSearch()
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
  const loadWorkforce = () => sendWorkforce({ action: 'view', organizationId: orgSlug })
  const pay = {
    organizationId: orgSlug,
    canAdmin: data?.kind === 'organization' && !!data.salaries,
    loadView: loadWorkforce,
    submitAction: sendWorkforce,
  }
  const crumbs = [
    ...(data?.kind === 'organization' ? [{ label: '組織', to: '/organizations' }] : []),
    ...(section ? [{ label: displaySlug, to: '/' + slug }] : []),
  ]

  return (
    <PageLayout {...{ crumbs, loading, error }}>
      {data && (
        <div className="grid min-w-0 gap-5">
          {section ? (
            <OwnerSectionHeading {...{ owner, section, source }} />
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
                  <OwnerBadges
                    slug={slug}
                    achievement={achievement}
                    onSelect={(value) =>
                      void navigate({ search: (prev) => ({ ...prev, achievement: value }) })
                    }
                    load={callWorkspace}
                  />
                </div>
              )}
            </header>
          )}

          {social.note && (
            <p role="alert" className="text-sm text-destructive">
              {social.note}
            </p>
          )}

          <OwnerNavigation {...{ owner, data, section }} />
          {!section && <FeaturedRepositories slug={slug} repos={data.repos} />}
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

          {section === 'settings' && (
            <OrganizationSettings
              grants={
                <BusinessGrants
                  org={orgSlug}
                  load={() => sendWorkforce({ action: 'grantView', organizationId: orgSlug })}
                  submit={sendWorkforce}
                />
              }
              key={orgSlug}
              desktop={desktop}
              data={data.kind === 'organization' ? data : null}
              postIdentity={postIdentity}
              onSaved={onSaved}
            />
          )}
          {data.kind === 'organization' && (
            <>
              <PendingLinks source={source} org={data.org} section={section} />
              {section === 'teams' && (
                <OrganizationOwnerTeamsSection
                  org={data.org}
                  teams={data.teams}
                  canAdmin={data.canAdmin}
                  submit={manageIdentity}
                  onSaved={onSaved}
                />
              )}
              {section === 'members' && (
                <MemberTitles key={data.org} org={data.org} submit={callWorkspace}>
                  {(titles) => (
                    <OrganizationMembersPanel
                      titles={titles}
                      org={data.org}
                      canAdmin={data.canAdmin}
                      onMutated={onSaved}
                      post={manageIdentity}
                    />
                  )}
                </MemberTitles>
              )}
              {section === 'positions' && (
                <PositionsPanel
                  initialTeam={team ?? ''}
                  onConfigured={onSaved}
                  key={data.org + ':' + (team ?? '')}
                  org={data.org}
                  submit={callWorkspace}
                  matrix={(grid) =>
                    pay.canAdmin ? <CompensationPanel {...pay} grid={grid} /> : grid.render()
                  }
                />
              )}
              {section === 'documents' && (
                <DocumentsPanel
                  org={data.org}
                  key={data.org}
                  submit={{
                    list: callWorkspace,
                    view: callWorkspace,
                    revision: callWorkspace,
                    revisions: callWorkspace,
                    create: callWorkspace,
                    update: callWorkspace,
                  }}
                />
              )}

              {isTimeSection(section) && (
                <TimePanel
                  key={data.org + section}
                  review={review === true}
                  setReview={(next) =>
                    void navigate({
                      search: (prev) => ({
                        ...prev,
                        source: next ? prev.source : undefined,
                        review: next || undefined,
                      }),
                    })
                  }
                  organizationId={data.org}
                  section={section}
                  load={() =>
                    sendWorkforce({ action: 'timeView', section, organizationId: data.org })
                  }
                  submit={sendWorkforce}
                />
              )}
              {section === 'attendance' && (
                <AttendancePanel
                  key={data.org + ':' + clock}
                  initialAction={clock && clockActions[clock]}
                  organizationId={data.org}
                  canAdmin={data.canAdmin}
                  repositories={data.repos}
                  loadView={loadWorkforce}
                  loadPolicy={(repositoryName) =>
                    sendWorkforce({
                      action: 'locationPolicy',
                      organizationId: data.org,
                      repositoryName,
                    })
                  }
                  resolveAddress={(repositoryName, address) =>
                    sendWorkforce({
                      action: 'resolveWorkplace',
                      organizationId: data.org,
                      repositoryName,
                      address,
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
                    sendWorkforce({ organizationId: data.org, ...request })
                  }
                />
              )}
              {section === 'compensation' && <CompensationPanel key={data.org} {...pay} />}
              {section === 'settlement' && (
                <PayrollSettlementPanel
                  organizationId={data.org}
                  canAdmin={Boolean(data.payroll)}
                  loadView={() =>
                    sendWorkforce({ action: 'payrollView', organizationId: data.org })
                  }
                  key={data.org}
                  submitAction={sendWorkforce}
                />
              )}
              {section === 'audit' && (
                <OrganizationAuditPanel
                  org={data.org}
                  canAdmin={data.canAdmin}
                  onLoad={callWorkspace}
                />
              )}
            </>
          )}
        </div>
      )}
    </PageLayout>
  )
}

type Source = 'home' | 'inbox' | undefined
function OwnerSectionHeading({
  owner,
  section,
  source,
}: {
  owner: string
  section: OwnerSection
  source: Source
}) {
  return (
    <header className="flex items-center gap-2 border-b pb-3">
      <Link
        {...(source
          ? { to: source === 'home' ? ('/' as const) : ('/notifications' as const) }
          : { to: '/$owner' as const, params: { owner } })}
        className="grid size-11 place-items-center rounded-lg hover:bg-muted"
        aria-label={
          source === 'home' ? '返回首頁' : source === 'inbox' ? '返回收件匣' : '返回空間總覽'
        }
      >
        <Icon name="arrow-left" className="size-5" />
      </Link>
      <h1 className="text-xl font-semibold tracking-tight">{sectionTitles[section]}</h1>
    </header>
  )
}
function PendingLinks({
  org,
  section,
  source,
}: {
  org: string
  section: OwnerSection | null
  source: Source
}) {
  const pending = useWorkspace('approvalQueue', loadApprovalQueue, !!source)
  if (!source || !section) return null
  return pending.error ? (
    <Button variant="outline" onClick={pending.reload}>
      重新載入待辦
    </Button>
  ) : pending.loading ? (
    <p role="status">更新待辦中…</p>
  ) : (
    <ApprovalQueue tasks={pending.data?.approvals} source={source} current={{ org, section }} />
  )
}
