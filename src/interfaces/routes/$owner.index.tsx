import { Button } from '@/interfaces/shadcn/button'
import { OperationsWorkforce } from '../../modules/operations/presentation/operations-workforce.components'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { CollaborationOwnerReposSection } from '../../modules/collaboration/presentation/collaboration-repository-overview.components'
import type { OwnerRepoItem } from '../../modules/collaboration/presentation/collaboration-repository-overview.components'
import { OrganizationOwnerTeamsSection } from '../../modules/organization/presentation/organization-team-detail.components'
import type { OwnerTeamItem } from '../../modules/organization/presentation/organization-team-detail.components'
import { ProjectOwnerSection } from '../../modules/project/presentation/project-list.components'
import type { OwnerProjectItem } from '../../modules/project/presentation/project-list.components'
import { callWorkspace } from '../web/workspace-api'
import { PageLayout } from './-shell'
import { useWorkspace } from './-workspace'

type OwnerView =
  | {
      kind: 'user'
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
      repos: Array<OwnerRepoItem>
      teams: Array<OwnerTeamItem>
      projects: Array<OwnerProjectItem>
    }

type OrgSection = 'workforce' | 'collaboration' | 'teams'

const orgSections: ReadonlyArray<readonly [OrgSection, string]> = [
  ['workforce', '出勤與薪資帶'],
  ['collaboration', '儲存庫與專案'],
  ['teams', '團隊'],
]

export const Route = createFileRoute('/$owner/')({ component: OwnerPage })

function OwnerPage() {
  const { owner } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<OwnerView>('owner:' + owner, () =>
    callWorkspace<OwnerView>({ op: 'owner', owner }),
  )
  const [section, setSection] = useState<OrgSection>('workforce')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function run(op: Record<string, string | number | undefined>) {
    setBusy(true)
    setNote('')
    try {
      await callWorkspace(op)
      reload()
    } catch {
      setNote('操作失敗，請確認名稱格式與存取權限。')
    } finally {
      setBusy(false)
    }
  }

  const slug = data ? (data.kind === 'user' ? data.handle : data.org) : owner
  const canCreate = data ? (data.kind === 'user' ? data.isSelf : data.canAdmin) : false
  const canCreateProject = data ? (data.kind === 'user' ? data.isSelf : true) : false

  return (
    <PageLayout crumbs={[{ label: slug }]} loading={loading} error={error}>
      {data && (
        <>
          <header className="grid gap-3 border-b border-border pb-4">
            <div className="grid gap-1">
              <h1 className="text-2xl font-semibold tracking-tight">
                {data.kind === 'organization' ? data.name : '@' + data.handle}
              </h1>
              <p className="text-xs text-muted-foreground tabular-nums">
                {data.kind === 'organization'
                  ? `組織 /${data.org} · ${data.role === 'owner' ? '擁有者' : '成員'}`
                  : '個人空間'}
              </p>
            </div>
            {data.kind === 'organization' && (
              <nav
                aria-label="組織區塊切換"
                className="flex items-center gap-1 overflow-x-auto rounded-lg bg-muted/60 p-1"
              >
                {orgSections.map(([key, label]) => (
                  <Button
                    key={key}
                    type="button"
                    size="sm"
                    variant={section === key ? 'default' : 'ghost'}
                    aria-pressed={section === key}
                    className="h-9 shrink-0 whitespace-nowrap px-3"
                    onClick={() => setSection(key)}
                  >
                    {label}
                  </Button>
                ))}
              </nav>
            )}
          </header>
          {note && <p className="text-sm text-destructive">{note}</p>}

          {data.kind === 'organization' && section === 'workforce' && (
            <OperationsWorkforce
              key={data.org}
              organizationId={data.org}
              canAdmin={data.canAdmin}
              repositories={data.repos}
              post={(operation) => callWorkspace(operation, 'workforce')}
            />
          )}

          {(data.kind === 'user' || section === 'collaboration') && (
            <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
              <CollaborationOwnerReposSection
                ownerSlug={slug}
                repos={data.repos}
                canCreate={canCreate}
                busy={busy}
                onCreate={(repo) =>
                  void run({ op: 'repoAction', owner: slug, action: 'create', repo })
                }
              />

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
            </div>
          )}

          {data.kind === 'organization' && section === 'teams' && (
            <OrganizationOwnerTeamsSection
              org={data.org}
              teams={data.teams}
              canAdmin={data.canAdmin}
              busy={busy}
              onCreate={({ team, parent }) =>
                void run({ op: 'team', org: data.org, action: 'create', team, parent })
              }
            />
          )}
        </>
      )}
    </PageLayout>
  )
}
