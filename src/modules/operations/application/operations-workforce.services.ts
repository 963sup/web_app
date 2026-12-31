import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'

export function workforcePermission(
  actor: string,
  access: OrganizationAccess,
  canAdmin: (org: string) => Promise<boolean>,
  eligible: (id: string) => Promise<boolean>,
) {
  return async function permitted(request: {
    actorAccountId: string
    organizationId: string
    accountId?: string
    membershipRevision?: string
  }) {
    return (
      request.actorAccountId === actor &&
      (await canAdmin(request.organizationId)) &&
      (!request.accountId ||
        ((await eligible(request.accountId)) &&
          (await access.membership(request.organizationId, request.accountId)) ===
            request.membershipRevision))
    )
  }
}
