import type { AnyRepositoryAccess } from '../../collaboration/application/collaboration-repository-access.ports'
import type { UserDirectoryPort } from '../../identity/application/identity-directory.ports'
import type { IssueLookup } from '../../issues/application/issues-issue-access.ports'
import type { OrganizationAccess } from '../../organization/application/organization-access.ports'
import type { SequenceStore } from '../../../platform/execution/sequence.contract'
import { project } from '../application/project-project.commands'
import { projectField } from '../application/project-project-field.commands'
import { listRepositoryProjects } from '../application/project-project.queries'

export type ProjectWorkspaceInput = {
  op: 'repoProjects' | 'project' | 'projectField'
  owner?: string
  repo?: string
  action?: string
  number?: number | string
  title?: string
  description?: string
  state?: string
  itemId?: string
  status?: string
  fieldId?: string
  value?: string | number | null
  issueOwner?: string
  issueRepo?: string
  issueNumber?: number | string
  name?: string
  fieldKind?: string
  options?: ReadonlyArray<string>
  optionName?: string
  iterationTitle?: string
  startDate?: number | string
  durationDays?: number | string
}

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
      sequence,
      access,
      repoAccess,
      lookupIssue,
      actor,
      resolved.kind,
      resolved.targetId,
      resolved.slug,
      input.repo ?? '',
      now,
    )
  }

  if (input.op === 'projectField') {
    return projectField(
      projects,
      access,
      actor,
      {
        action: input.action,
        ownerKind: resolved.kind,
        ownerId: resolved.targetId,
        number: input.number,
        fieldId: input.fieldId,
        name: input.name,
        kind: input.fieldKind,
        options: input.options,
        optionName: input.optionName,
        iterationTitle: input.iterationTitle,
        startDate: input.startDate,
        durationDays: input.durationDays,
      },
      now,
    )
  }

  let issueOwnerKind: string | undefined
  let issueOwnerId: string | undefined
  let issueOwnerHandle: string | undefined
  if (input.action === 'addIssue' && input.issueOwner) {
    const issueOwner = await directory.resolveOwner(input.issueOwner)
    issueOwnerKind = issueOwner.kind
    issueOwnerId = issueOwner.targetId
    issueOwnerHandle = issueOwner.slug
  }
  return project(
    projects,
    sequence,
    access,
    lookupIssue,
    actor,
    {
      action: input.action,
      ownerKind: resolved.kind,
      ownerId: resolved.targetId,
      number: input.number,
      title: input.title,
      description: input.description,
      state: input.state,
      itemId: input.itemId,
      status: input.status,
      fieldId: input.fieldId,
      value: input.value,
      issueOwnerKind,
      issueOwnerId,
      issueOwnerHandle,
      issueRepo: input.issueRepo,
      issueNumber: input.issueNumber,
    },
    now,
  )
}
