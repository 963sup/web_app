import type { Requests } from '../../../shared/primitives/schema'
import type { collaborationApi } from '../application/collaboration-api.dtos'
import type { RepoDetailView } from '../application/collaboration-workspace.dtos'
import type { EnterpriseScope } from '../../enterprise/ports/enterprise-scope.ports'
import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'
import { repositoryOverview } from '../application/collaboration-repository.queries'

type RepoId = Awaited<ReturnType<typeof repositoryOverview>>['detail']['repositoryId']

type CollaborationWorkspaceInput = Extract<Requests<typeof collaborationApi>, { op: 'repo' }>

export async function handleCollaborationWorkspace(
  deps: {
    repositories: Parameters<typeof repositoryOverview>[0]
    members: (
      org: string,
      excluded: ReadonlySet<string>,
    ) => Promise<Array<{ userId: string; label: string }>>
    subscriptions: (
      id: RepoId,
    ) => Promise<{ subscription: RepoDetailView['subscription']; watchers: number }>
    openIssues: (id: RepoId) => Promise<number>
    discussionCount: (id: RepoId) => Promise<number>
    projectCount: (kind: 'personal' | 'organization', owner: string) => Promise<number>
    access: OrganizationAccess
    enterpriseScope: EnterpriseScope
    directory: UserDirectoryPort
    organizationTeams: (org: string) => Promise<Array<string>>
    enterpriseTeams: (org: string) => Promise<Array<string>>
  },
  actor: string,
  input: CollaborationWorkspaceInput,
) {
  const { repositories, access, enterpriseScope, directory } = deps
  const resolved = await directory.resolveOwner(input.owner)

  const { detail, rawGrants, stars, actions, canViewProjects } = await repositoryOverview(
    repositories,
    access,
    actor,
    enterpriseScope,
    resolved,
    input.repo,
  )
  const grants = await Promise.all(
    rawGrants.map(async (g) => ({
      ...g,
      label:
        g.type === 'user' || g.type === 'outside'
          ? await directory.displayUser(g.target)
          : g.target,
    })),
  )
  const { kind, targetId } = resolved
  const { repositoryId, abilities } = detail
  const canChoose = kind === 'organization' && abilities.admin
  const direct = new Set(grants.map((g) => g.type + ':' + g.target))
  const excluded = new Set(grants.filter((g) => g.type === 'user').map((g) => g.target))
  const [members, teams, enterpriseTeams, subscriptions, issues, discussions, projects] =
    await Promise.all([
      canChoose && canViewProjects && !detail.archived ? deps.members(targetId, excluded) : [],
      canChoose ? deps.organizationTeams(targetId) : [],
      canChoose ? deps.enterpriseTeams(targetId) : [],

      deps.subscriptions(repositoryId),
      deps.openIssues(repositoryId),
      deps.discussionCount(repositoryId),
      canViewProjects ? deps.projectCount(kind, targetId) : null,
    ])
  return {
    ...(abilities.admin ? { repositoryId } : {}),
    ...stars,
    subscription: subscriptions.subscription,
    counts: {
      issues,
      discussions,
      ...(projects !== null ? { projects } : {}),
      watchers: subscriptions.watchers,
    },
    ownerHandle: resolved.slug,
    ownerKind: resolved.kind,
    name: detail.name,
    description: detail.description,
    permission: detail.permission,
    affiliated: detail.affiliated,
    archived: detail.archived,
    visibility: detail.visibility,
    allowInternalRepositories: detail.allowInternalRepositories,
    allowOutsideCollaborators: detail.controls.outside,
    grants,
    grantChoices: {
      members,
      teams: teams.filter((t) => !direct.has('team:' + t)),
      enterpriseTeams: enterpriseTeams.filter((t) => !direct.has('enterprise:' + t)),
    },
    revision: detail.revision,
    base: detail.base,
    sources: await Promise.all(
      detail.sources.map(async (s) => ({
        ...s,
        target: s.kind === 'user' ? await directory.displayUser(s.target) : s.target,
      })),
    ),
    ...actions,
  } satisfies RepoDetailView
}
