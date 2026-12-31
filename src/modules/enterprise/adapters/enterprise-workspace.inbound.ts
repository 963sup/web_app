import type { EnterpriseDetailView } from '../application/enterprise-workspace.dtos'
import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'
import { enterpriseDetails } from '../application/enterprise-scope.queries'
import { enterprise } from '../application/enterprise-enterprise.commands'

export type EnterpriseWorkspaceInput = {
  enterprise?: string
  action?: string
  name?: string
  org?: string
  team?: string
  target?: string
  id?: string
}

const readOnlyEnterpriseActions = new Set([
  'mine',
  'details',
  'roster',
  'affiliationCandidates',
  'teamCandidates',
])

export async function handleEnterpriseWorkspace(
  deps: {
    enterprises: Parameters<typeof enterprise>[0]
    access: OrganizationAccess
    eligible: Parameters<typeof enterprise>[4]
    directory: UserDirectoryPort
    internalRepositories: (
      org: string,
      id: string,
    ) => Promise<Array<{ owner: string; name: string; description: string }>>
  },
  actor: string,
  input: EnterpriseWorkspaceInput,
) {
  const { enterprises, access, eligible, directory } = deps
  const action = typeof input.action === 'string' ? input.action : ''
  if (!readOnlyEnterpriseActions.has(action)) throw Error('Denied')
  if (action === 'details') {
    const { detail, internalLinks } = await enterpriseDetails(
      enterprises,
      access,
      actor,
      eligible,
      input.enterprise,
    )
    const [owners, groups] = await Promise.all([
      Promise.all(
        detail.owners.map(async (user) => ({ user, label: await directory.displayUser(user) })),
      ),
      Promise.all(internalLinks.map(({ org, id }) => deps.internalRepositories(org, id))),
    ])
    return { ...detail, owners, internalRepos: groups.flat() } satisfies EnterpriseDetailView
  }
  const result = await enterprise(
    enterprises,
    access,
    actor,
    {
      enterprise: input.enterprise,
      action,
      name: input.name,
      org: input.org,
      team: input.team,
      id: input.id,
    },
    eligible,
  )
  if (action === 'roster' && Array.isArray(result)) {
    return Promise.all(
      (result as Array<{ org: string; user: string }>).map(async (row) => ({
        ...row,
        label: await directory.displayUser(row.user),
      })),
    )
  }
  return result
}
