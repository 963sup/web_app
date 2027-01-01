import type { Requests } from '../../../shared/primitives/schema'
import type { projectApi } from '../application/project-api.dtos'
import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import type { IssueLookup } from '../../issues/ports/issues-issue-access.ports'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'
import type { SequenceStore } from '../../../platform/execution/sequence.contract'
import { project } from '../application/project-project.commands'
import { projectField } from '../application/project-project-field.commands'
import { listRepositoryProjects } from '../application/project-project.queries'

type ProjectWorkspaceInput = Requests<typeof projectApi>

export async function handleProjectWorkspace(
  deps: {
    projects: Parameters<typeof project>[0]
    sequence: SequenceStore
    access: OrganizationAccess
    repoAccess: AnyRepositoryAccess
    lookupIssue: IssueLookup
    directory: UserDirectoryPort
  },
  actor: string,
  input: ProjectWorkspaceInput,
  now: number,
) {
  const { projects, sequence, access, repoAccess, lookupIssue, directory } = deps
  const resolved = await directory.resolveOwner(input.owner)

  if (input.op === 'repoProjects') {
    return listRepositoryProjects(
      projects,
      access,
      repoAccess,
      actor,
      resolved.kind,
      resolved.targetId,
      resolved.slug,
      input.repo,
    )
  }

  if (input.op === 'projectField') {
    return projectField(
      projects,
      access,
      actor,
      {
        ...input,
        ownerKind: resolved.kind,
        ownerId: resolved.targetId,
        kind: input.fieldKind,
      },
      now,
    )
  }

  const issueOwner =
    input.action === 'addIssue' && input.issueOwner
      ? await directory.resolveOwner(input.issueOwner)
      : undefined
  return project(
    projects,
    sequence,
    access,
    lookupIssue,
    actor,
    {
      ...input,
      ownerKind: resolved.kind,
      ownerId: resolved.targetId,
      issueOwnerKind: issueOwner?.kind,
      issueOwnerId: issueOwner?.targetId,
      issueOwnerHandle: issueOwner?.slug,
    },
    now,
  )
}
