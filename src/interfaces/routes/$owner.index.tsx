import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/interfaces/shadcn/tabs'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { CollaborationOwnerReposSection } from '../../modules/collaboration/presentation/collaboration-repository-overview.components'
import type { OwnerRepoItem } from '../../modules/collaboration/presentation/collaboration-repository-overview.components'
import { OperationsWorkforce } from '../../modules/operations/presentation/operations-workforce.components'
import type { WorkforceView } from '../../modules/operations/presentation/operations-workforce.components'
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

export const Route = createFileRoute('/$owner/')({ component: OwnerPage })

const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)

function OwnerPage() {
  const { owner } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<OwnerView>('owner:' + owner, () =>
    callWorkspace<OwnerView>({ op: 'owner', owner }),
  )
  const orgSlug = data?.kind === 'organization' ? data.org : ''
  const workforce = useWorkspace<WorkforceView>(
    'workforce:' + orgSlug,
    () => callWorkspace<WorkforceView>({ action: 'view', organizationId: orgSlug }, 'workforce'),
    !!orgSlug,
  )
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function run(op: Record<string, string | number | undefined>) {
    setBusy(true)
    setNote('')
    try {
      await callWorkspace(op)
      reload()
    } catch {
      setNote('操作失敗，請確認名稱格式及存取權限。')
    } finally {
      setBusy(false)
    }
  }

  const slug = data ? (data.kind === 'user' ? data.handle : data.org) : owner
  const displaySlug = isUuid(slug) ? '我的帳號' : slug
  const canCreate = data ? (data.kind === 'user' ? data.isSelf : data.canAdmin) : false
  const canCreateProject = data ? (data.kind === 'user' ? data.isSelf : true) : false
  const postWorkforce = (operation: Record<string, unknown>) =>
    callWorkspace(operation, 'workforce')

  return (
    <PageLayout
      crumbs={[{ label: data?.kind === 'organization' ? '組織' : '個人' }, { label: displaySlug }]}
      loading={loading}
      error={error}
    >
      {data && (
        <>
          <header className="grid gap-1 border-b border-border pb-4">
            <h1 className="text-2xl font-semibold tracking-tight">
              {data.kind === 'organization'
                ? data.name
                : isUuid(data.handle)
                  ? '我的個人空間'
                  : '@' + data.handle}
            </h1>
            <p className="text-xs text-muted-foreground tabular-nums">
              {data.kind === 'organization'
                ? `組織空間 /${data.org} · ${data.role === 'owner' ? '擁有者' : '成員'}`
                : '個人空間'}
            </p>
          </header>
          {note && <p className="text-sm text-destructive">{note}</p>}

          {data.kind === 'organization' ? (
            <Tabs defaultValue="attendance" className="gap-5">
              <TabsList className="flex h-10 w-full justify-start overflow-x-auto p-1 sm:w-fit">
                <TabsTrigger value="attendance" className="shrink-0 px-3">
                  出勤
                </TabsTrigger>
                {data.canAdmin && (
                  <>
                    <TabsTrigger value="salaryBand" className="shrink-0 px-3">
                      薪資帶
                    </TabsTrigger>
                    <TabsTrigger value="compensation" className="shrink-0 px-3">
                      薪酬
                    </TabsTrigger>
                    <TabsTrigger value="settlement" className="shrink-0 px-3">
                      結算
                    </TabsTrigger>
                  </>
                )}
                <TabsTrigger value="repos" className="shrink-0 px-3">
                  儲存庫
                </TabsTrigger>
                <TabsTrigger value="projects" className="shrink-0 px-3">
                  專案
                </TabsTrigger>
                <TabsTrigger value="teams" className="shrink-0 px-3">
                  團隊
                </TabsTrigger>
              </TabsList>

              <TabsContent value="attendance">
                <OperationsWorkforce
                  organizationId={data.org}
                  section="attendance"
                  canAdmin={data.canAdmin}
                  repositories={data.repos}
                  view={workforce.data}
                  viewError={!!workforce.error}
                  onReload={workforce.reload}
                  post={postWorkforce}
                />
              </TabsContent>

              {data.canAdmin && (
                <>
                  <TabsContent value="salaryBand">
                    <OperationsWorkforce
                      organizationId={data.org}
                      section="salaryBand"
                      canAdmin={data.canAdmin}
                      repositories={data.repos}
                      view={workforce.data}
                      viewError={!!workforce.error}
                      onReload={workforce.reload}
                      post={postWorkforce}
                    />
                  </TabsContent>

                  <TabsContent value="compensation">
                    <OperationsWorkforce
                      organizationId={data.org}
                      section="compensation"
                      canAdmin={data.canAdmin}
                      repositories={data.repos}
                      view={workforce.data}
                      viewError={!!workforce.error}
                      onReload={workforce.reload}
                      post={postWorkforce}
                    />
                  </TabsContent>

                  <TabsContent value="settlement">
                    <OperationsWorkforce
                      organizationId={data.org}
                      section="settlement"
                      canAdmin={data.canAdmin}
                      repositories={data.repos}
                      view={workforce.data}
                      viewError={!!workforce.error}
                      onReload={workforce.reload}
                      post={postWorkforce}
                    />
                  </TabsContent>
                </>
              )}

              <TabsContent value="repos">
                <CollaborationOwnerReposSection
                  ownerSlug={slug}
                  repos={data.repos}
                  canCreate={canCreate}
                  busy={busy}
                  onCreate={(repo) =>
                    void run({ op: 'repoAction', owner: slug, action: 'create', repo })
                  }
                />
              </TabsContent>

              <TabsContent value="projects">
                <ProjectOwnerSection
                  ownerKind={data.kind}
                  ownerSlug={data.org}
                  projects={data.projects}
                  canCreate={canCreateProject}
                  busy={busy}
                  onCreate={({ title, description }) =>
                    void run({ op: 'project', owner: slug, action: 'create', title, description })
                  }
                />
              </TabsContent>

              <TabsContent value="teams">
                <OrganizationOwnerTeamsSection
                  org={data.org}
                  teams={data.teams}
                  canAdmin={data.canAdmin}
                  busy={busy}
                  onCreate={({ team, parent }) =>
                    void run({ op: 'team', org: data.org, action: 'create', team, parent })
                  }
                />
              </TabsContent>
            </Tabs>
          ) : (
            <Tabs defaultValue="repos" className="gap-5">
              <TabsList className="grid h-10 w-full grid-cols-2 p-1 sm:inline-flex sm:w-fit">
                <TabsTrigger value="repos">儲存庫</TabsTrigger>
                <TabsTrigger value="projects">專案</TabsTrigger>
              </TabsList>

              <TabsContent value="repos">
                <CollaborationOwnerReposSection
                  ownerSlug={slug}
                  repos={data.repos}
                  canCreate={canCreate}
                  busy={busy}
                  onCreate={(repo) =>
                    void run({ op: 'repoAction', owner: slug, action: 'create', repo })
                  }
                />
              </TabsContent>

              <TabsContent value="projects">
                <ProjectOwnerSection
                  ownerKind={data.kind}
                  ownerSlug={slug}
                  projects={data.projects}
                  canCreate={canCreateProject}
                  busy={busy}
                  onCreate={({ title, description }) =>
                    void run({ op: 'project', owner: slug, action: 'create', title, description })
                  }
                />
              </TabsContent>
            </Tabs>
          )}
        </>
      )}
    </PageLayout>
  )
}
