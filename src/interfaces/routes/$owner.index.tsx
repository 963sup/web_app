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

export const Route = createFileRoute('/$owner/')({ component: OwnerPage })

function OwnerPage() {
  const { owner } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<OwnerView>('owner:' + owner, () =>
    callWorkspace<OwnerView>({ op: 'owner', owner }),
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
          <header className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h1 className="text-2xl font-bold">
                {data.kind === 'organization' ? data.name : '@' + data.handle}
              </h1>
              <p className="text-xs text-muted-foreground">
                {data.kind === 'organization' ? `組織 /${data.org} · ${data.role}` : '個人空間'}
              </p>
            </div>
          </header>
          {note && <p className="text-sm text-amber-300">{note}</p>}

          <CollaborationOwnerReposSection
            ownerSlug={slug}
            repos={data.repos}
            canCreate={canCreate}
            busy={busy}
            onCreate={(repo) => void run({ op: 'repoAction', owner: slug, action: 'create', repo })}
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

          {data.kind === 'organization' && (
            <OperationsWorkforce
              key={data.org}
              organizationId={data.org}
              canAdmin={data.canAdmin}
              repositories={data.repos}
              post={(action, operation) => callWorkspace(operation, action)}
            />
          )}
          {data.kind === 'organization' && (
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
