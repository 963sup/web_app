// Fail-closed semantic allowlists: read-only governance queries are never audited.
const ENTERPRISE_AUDIT_EVENTS: Readonly<Record<string, string>> = {
  create: 'enterprise.create',
  request: 'enterprise.org-requested',
  approve: 'enterprise.org-approved',
  detach: 'enterprise.org-detached',
  createTeam: 'enterprise.team-created',
  add: 'enterprise.team-member-added',
  drop: 'enterprise.team-member-removed',
  addOwner: 'enterprise.owner-added',
  removeOwner: 'enterprise.owner-removed',
  policy: 'enterprise.policy-updated',
}

const REPOSITORY_AUDIT_EVENTS: Readonly<Record<string, string>> = {
  create: 'repository.create',
  edit: 'repository.edit',
  visibility: 'repository.visibility-changed',
  archive: 'repository.archived',
  unarchive: 'repository.unarchived',
  transfer: 'repository.transferred',
  grant: 'repository.access-granted',
  revoke: 'repository.access-revoked',
  team: 'repository.team-granted',
  unteam: 'repository.team-revoked',
  enterpriseTeam: 'repository.enterprise-team-granted',
  unenterprise: 'repository.enterprise-team-revoked',
}

const ORGANIZATION_AUDIT_EVENTS: Readonly<Record<string, string>> = {
  create: 'organization.create',
  invite: 'organization.member-invited',
  revoke: 'organization.invitation-revoked',
  accept: 'organization.invitation-accepted',
  decline: 'organization.invitation-declined',
  owner: 'organization.member-promoted',
  member: 'organization.member-demoted',
  remove: 'organization.member-removed',
  discussionSource: 'organization.discussion-source-changed',
  basePermission: 'organization.base-permission-changed',
  roleAssignment: 'organization.role-assigned',
}

const ORGANIZATION_TEAM_AUDIT_EVENTS: Readonly<Record<string, string>> = {
  create: 'organization.team-created',
  move: 'organization.team-moved',
  delete: 'organization.team-deleted',
  add: 'organization.team-member-added',
  drop: 'organization.team-member-removed',
  promote: 'organization.team-member-promoted',
  demote: 'organization.team-member-demoted',
}

export function resolveGovernanceAuditAction(
  op: string,
  rawAction: string | undefined,
): string | null {
  if (op === 'enterprise') {
    return rawAction && Object.hasOwn(ENTERPRISE_AUDIT_EVENTS, rawAction)
      ? ENTERPRISE_AUDIT_EVENTS[rawAction]
      : null
  }
  if (op === 'repository') {
    return rawAction && Object.hasOwn(REPOSITORY_AUDIT_EVENTS, rawAction)
      ? REPOSITORY_AUDIT_EVENTS[rawAction]
      : null
  }
  if (op === 'team') {
    return rawAction && Object.hasOwn(ORGANIZATION_TEAM_AUDIT_EVENTS, rawAction)
      ? ORGANIZATION_TEAM_AUDIT_EVENTS[rawAction]
      : null
  }
  return Object.hasOwn(ORGANIZATION_AUDIT_EVENTS, op) ? ORGANIZATION_AUDIT_EVENTS[op] : null
}
