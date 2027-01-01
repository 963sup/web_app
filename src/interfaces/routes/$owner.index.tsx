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
import { OwnerNavigation, sectionTitles } from '../../modules/my-work/ui'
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
import { callWorkspace, postIdentity, sendWorkforce } from '../web/workspace-api'
import { useInvalidateWorkspace, useWorkspace } from './-workspace'
import { useDesktop } from './-appearance'
import { isUuid } from '../../shared/primitives/values'
import { PageLayout } from './-shell'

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
  ): { section?: OwnerSection; achievement?: string; team?: string } => {
    const value = typeof search.section === 'string' ? search.section : undefined
    const achievement =
      typeof search.achievement === 'string' && search.achievement.trim()
        ? search.achievement.trim()
        : undefined
    return {
      ...(value && validSections.has(value) ? { section: value as OwnerSection } : {}),
      ...(value === 'positions' && typeof search.team === 'string' ? { team: search.team } : {}),
      ...(achievement ? { achievement } : {}),
    }
  },
  component: OwnerPage,
})

function OwnerPage() {
  const navigate = Route.useNavigate()
  const desktop = useDesktop()
  const { owner } = Route.useParams()
  const { section = null, achievement, team } = Route.useSearch()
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
              <OwnerNavigation owner={owner} data={data} />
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
                  initialCode={data.teams.find((t) => t.team === team)?.code ?? ''}
                  onConfigured={onSaved}

                  key={data.org}
                  org={data.org}
                  submit={callWorkspace}
                  matrix={(grid) =>
                    data.salaries ? (
                      <CompensationPanel
                        mode="matrix"
                        grid={grid}
                        canAdmin={Boolean(data.salaries)}
                        organizationId={data.org}
                        loadView={loadWorkforce}
                        submitAction={sendWorkforce}
                      />
                    ) : (
                      grid.render()
                    )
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
              {section === 'compensation' && (
                <CompensationPanel
                  mode="personal"
                  key={data.org}
                  organizationId={data.org}
                  canAdmin={Boolean(data.salaries)}
                  loadView={loadWorkforce}
                />
              )}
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
