// Draft contexts permit documentation only; activation requires an explicit registry entry.
export const draftContexts = []

// Only activated business contexts belong here. See ARCHITECTURE.md.
export const contexts = {
  finance: {
    purpose: 'Own contribution wallets, budgets, transactions, issuance, and atomic transfers',
    owns: ['wallet', 'transaction', 'budget'],
    decides: ['issuance', 'transfer'],
    consumes: [],
  },
  attendance: {
    purpose:
      'Own active and completed attendance records, repository segments, location policies, and location evidence',
    owns: ['attendance', 'attendance-segment', 'location-policy', 'location-evidence'],
    decides: ['attendance'],
    consumes: [],
  },
  compensation: {
    purpose: 'Own salary bands, version proposals, and approved member compensation rates',
    owns: ['salary-policy', 'salary-band', 'salary-band-version', 'compensation'],
    decides: ['salary-band', 'compensation'],
    consumes: ['organization/access.ports', 'workforce/grade.ports'],
  },
  payroll: {
    purpose: 'Own settlement proposals, pay calculations, approvals, and atomic payout results',
    owns: ['settlement'],
    decides: ['settlement'],
    consumes: [
      'attendance/settlement-source.ports',
      'compensation/rate.ports',
      'finance/transfer.ports',
    ],
  },
  collaboration: {
    purpose: 'Own repository visibility and explicit access',
    owns: ['repository', 'collaborator', 'team-repository-grant'],
    decides: ['repository'],
    consumes: ['organization/access.ports', 'enterprise/scope.ports', 'identity/directory.ports'],
  },
  enterprise: {
    purpose: 'Own enterprise affiliation and cross-organization teams',
    owns: ['enterprise', 'affiliation', 'enterprise-team'],
    decides: ['enterprise'],
    consumes: ['organization/access.ports', 'identity/directory.ports'],
  },
  organization: {
    purpose: 'Govern organizations and invitations',
    owns: ['organization', 'membership', 'invitation', 'team', 'team-membership'],
    decides: ['govern', 'team'],
    consumes: ['identity/directory.ports'],
  },
  automation: {
    purpose: 'Own repository workflows, immutable revisions, independent grants, receipts and runs',
    owns: ['workflow', 'workflow-grant', 'workflow-run'],
    decides: ['workflow', 'workflow-grant', 'workflow-run'],
    consumes: ['collaboration/repository-access.ports', 'issues/milestone-tracking.ports'],
  },
  project: {
    purpose:
      'Own cross-repository numbered planning projects, custom fields, iterations and tracked items',
    owns: ['project', 'project-item', 'project-field'],
    decides: ['project', 'project-field'],
    consumes: [
      'organization/access.ports',
      'issues/issue-access.ports',
      'collaboration/repository-access.ports',
      'identity/directory.ports',
    ],
  },
  discussions: {
    purpose: 'Own repository-scoped numbered discussions, Q&A answers and replies',
    owns: ['discussion', 'discussion-comment'],
    decides: ['discussion'],
    consumes: ['collaboration/repository-access.ports', 'identity/directory.ports'],
  },
  issues: {
    purpose:
      'Own repository-scoped numbered issues, milestones, assignees, sub-issues, dependencies and comments',
    owns: ['issue', 'issue-comment', 'milestone', 'issue-relation'],
    decides: ['issue', 'milestone', 'issue-relation'],
    consumes: ['collaboration/repository-access.ports', 'identity/directory.ports'],
  },
  notifications: {
    purpose: 'Own user notification inbox, thread subscriptions and channel delivery preferences',
    owns: ['notification', 'subscription', 'notification-preference'],
    decides: ['notification', 'subscription'],
    consumes: [
      'issues/issue-activity.events',
      'discussions/discussion-activity.events',
      'collaboration/repository-access.ports',
      'identity/channel-binding.ports',
      'identity/directory.ports',
    ],
  },
  identity: {
    purpose: 'Own account eligibility and login methods',
    owns: ['account', 'identity-binding', 'handle'],
    decides: ['exchange', 'lifecycle'],
    consumes: [],
  },
  social: {
    purpose: 'Own personal account follow graph and materialized follower/following counts',
    owns: ['follow', 'social-counter'],
    decides: ['follow'],
    consumes: ['identity/directory.ports'],
  },
  achievements: {
    purpose: 'Project event-driven achievement badges, progress and idempotency receipts',
    owns: ['achievement-grant', 'achievement-progress', 'achievement-receipt'],
    decides: ['award'],
    consumes: ['issues/issue-activity.events', 'identity/directory.ports'],
  },
  'my-work': {
    purpose: 'Aggregate user-centric cross-repository issues and discussions for My Work views',
    owns: ['work-feed-view'],
    decides: ['work-feed'],
    consumes: [
      'collaboration/repository-access.ports',
      'issues/issue-access.ports',
      'discussions/discussion-access.ports',
      'identity/directory.ports',
    ],
  },
  workforce: {
    purpose: 'Manage organization positions and immediate primary assignments',
    owns: ['job-family', 'job-grade', 'position', 'position-assignment'],
    decides: ['position'],
    consumes: ['organization/access.ports', 'identity/directory.ports'],
  },
  documents: {
    purpose:
      'Own organization-scoped versioned documents, immutable revisions, and optimistic concurrency',
    owns: ['document', 'document-revision'],
    decides: ['document'],
    consumes: ['organization/access.ports', 'identity/directory.ports'],
  },
  ai: {
    purpose: 'Present single-turn AI prompt drafting and assistant conversation views',
    owns: ['assistant-draft'],
    decides: ['assistant-session'],
    consumes: [],
  },
}
const slug = '[a-z][a-z0-9]*(?:-[a-z0-9]+)*'
const name = '(?!(?:utils|helpers|common|misc)[.])' + slug
const root = 'src/modules/[^/]+/'
const role = (types) => name + '[.](?:' + types + ')[.]ts'
const ui = name + '(?:[.](?:client|server))?[.]tsx?'

// Only listed peer contracts may be used. Implementations stay in their own area.
export const platform = {
  request: [],
  session: ['request'],
  authorization: ['request'],
  execution: ['request'],
  audit: ['request'],
}

// An area can always use its own files. List only additional technical dependencies.
export const infrastructure = {
  config: { uses: [], serverOnly: true },
  firebase: {
    uses: ['config', 'observability'],
    sdk: 'firebase|@firebase|firebase-admin|@vercel/oidc|google-auth-library',
  },
  redis: { uses: [], serverOnly: true, sdk: '@upstash/redis' },
  line: { uses: ['http'], sdk: '@line' },
  telegram: { uses: ['http'], sdk: 'grammy|@grammyjs' },
  ai: { uses: [], serverOnly: true, sdk: '@tanstack/ai|@tanstack/ai-openai' },
  http: { uses: [] },
  messaging: { uses: ['http'], serverOnly: true, sdk: '@upstash/qstash' },
  observability: { uses: [], sdk: '@opentelemetry' },
}
// Each fixed directory declares the filenames it owns. Dynamic segments stay local.
const sharedAreas = ['kernel', 'primitives']
const interfaces = {
  routes: '(?:__root|[a-z0-9_$-]+(?:[.][a-z0-9_$-]+)*)[.]tsx?',
  web: ui,
  'line/mini-app': name + '[.]client[.]ts',
  'telegram/mini-app': name + '[.]client[.]ts',
  'line/webhook': name + '[.]server[.]ts',
  'telegram/webhook': name + '[.]server[.]ts',
  messaging: 'bot(?:-command|-account)?[.]server[.]ts',
  styles: name + '[.]css',
  shadcn: slug + '[.]tsx?',
  i18n: 'generated/(?:[.](?:gitignore|prettierignore)|README[.]md|messages/package[.]json|(?:messages|registry|runtime|server|messages/[a-zA-Z0-9_-]+)(?:[.]d[.]ts|[.]js))',
}
const areaPaths = (areas) =>
  '(?:' +
  Object.entries(areas)
    .map(([dir, files]) => dir + '/' + files)
    .join('|') +
  ')'
const infrastructurePaths = Object.fromEntries(
  Object.entries(infrastructure).map(([area, { serverOnly }]) => [
    area,
    name + '[.]' + (serverOnly ? 'server' : '(?:server|client)') + '[.]ts',
  ]),
)
export const suites = {
  unit: 'vitest',
  contracts: 'vitest',
  oracles: 'vitest',
  integration: 'emulator',
  e2e: 'playwright',
}
const testName = '(?:' + slug + '/)?' + slug
const testFiles = new RegExp(
  '^tests/' +
    areaPaths(
      Object.fromEntries(
        Object.entries(suites).map(([dir, runner]) => [
          dir,
          testName + (runner === 'playwright' ? '[.]spec[.]ts' : '[.]test[.]tsx?'),
        ]),
      ),
    ) +
    '$',
)
const areas = {
  'src/modules': Object.keys(contexts),
  'src/platform': Object.keys(platform),
  'src/shared': sharedAreas,
  'src/interfaces': Object.keys(interfaces),
  'src/infrastructure': Object.keys(infrastructure),
  tests: Object.keys(suites),
}
export const guidance = new Set([
  'AGENTS.md',
  ...draftContexts.map((id) => 'src/modules/' + id + '/AGENTS.md'),
  ...[
    'scripts',
    'tooling',
    '.github/workflows',
    'src',
    ...Object.entries(areas).flatMap(([dir, children]) => [
      dir,
      ...children.map((child) => dir + '/' + child),
    ]),
  ].map((dir) => dir + '/AGENTS.md'),
])

const domainRoles =
  'aggregates|entities|value-objects|policies|specifications|services|factories|repositories|events|exceptions'
const applicationRoles = 'commands|queries|sagas|event-handlers|mappers|services|validators'
const presentationRoles = 'components[.]tsx|(?:hooks|query-options|schemas)[.]ts'
const moduleInfraRoles = 'config|di|migrations'

// Explicit use-case composition grants; new dependencies require review.
export const serverScopes = {
  'src/interfaces/web/ai.server.ts': [
    'src/infrastructure/ai/chat.server.ts',
    'src/infrastructure/firebase/ai-usage.server.ts',
  ],
  'src/interfaces/web/identity.server.ts': [
    'src/infrastructure/firebase/rate-limit.server.ts',
    'src/infrastructure/firebase/runtime.server.ts',
    'src/interfaces/web/session.server.ts',
    'src/modules/identity/application/identity-account.services.ts',
    'src/modules/identity/infrastructure/identity-store.di.ts',
    'src/modules/identity/ports/identity-exchange.ports.ts',
    'src/platform/authorization/gate.server.ts',
    'src/platform/execution/rate-limit.contract.ts',
    'src/platform/execution/rate-limit.server.ts',
    'src/platform/session/principal.server.ts',
    'src/platform/session/session.server.ts',
  ],
  'src/interfaces/web/session.server.ts': [
    'src/modules/identity/adapters/identity-session.outbound.ts',
    'src/modules/identity/ports/identity-session.ports.ts',
    'src/platform/session/principal.server.ts',
    'src/platform/session/session.server.ts',
    'src/platform/session/store.port.ts',
  ],
  'src/interfaces/web/governance-audit.server.ts': [],
  'src/interfaces/web/governance.server.ts': [
    'src/interfaces/web/governance-audit.server.ts',
    'src/interfaces/web/workspace-contract.ts',
    'src/infrastructure/firebase/audit.server.ts',
    'src/infrastructure/firebase/runtime.server.ts',
    'src/infrastructure/firebase/session.server.ts',
    'src/interfaces/web/session.server.ts',
    'src/modules/collaboration/adapters/collaboration-catalog.outbound.ts',
    'src/modules/collaboration/adapters/collaboration-governance.inbound.ts',
    'src/modules/collaboration/application/collaboration-repository.queries.ts',
    'src/modules/collaboration/application/collaboration-repository.commands.ts',
    'src/modules/enterprise/adapters/enterprise-enterprise.outbound.ts',
    'src/modules/enterprise/adapters/enterprise-governance.inbound.ts',
    'src/modules/enterprise/application/enterprise-scope.queries.ts',
    'src/modules/identity/adapters/identity-account.outbound.ts',
    'src/modules/identity/application/identity-account.services.ts',
    'src/modules/identity/application/identity-directory.services.ts',
    'src/modules/organization/adapters/organization-governance.inbound.ts',
    'src/modules/organization/adapters/organization-organization.outbound.ts',
    'src/modules/organization/application/organization-access.queries.ts',
    'src/modules/organization/domain/organization-login.value-objects.ts',
    'src/platform/audit/record.server.ts',
    'src/platform/audit/sink.contract.ts',
    'src/platform/authorization/gate.server.ts',
    'src/platform/session/principal.server.ts',
    'src/platform/session/session.server.ts',
  ],
  'src/interfaces/web/operations.server.ts': [
    'src/infrastructure/firebase/audit.server.ts',
    'src/infrastructure/firebase/runtime.server.ts',
    'src/infrastructure/firebase/session.server.ts',
    'src/interfaces/web/workspace-contract.ts',
    'src/modules/attendance/adapters/attendance-record.outbound.ts',
    'src/modules/attendance/application/attendance-record.services.ts',
    'src/modules/collaboration/adapters/collaboration-catalog.outbound.ts',
    'src/modules/collaboration/application/collaboration-repository.queries.ts',
    'src/modules/workforce/adapters/workforce-position.outbound.ts',
    'src/modules/compensation/adapters/compensation-record.outbound.ts',
    'src/modules/compensation/adapters/compensation-salary-band-version.outbound.ts',
    'src/modules/compensation/adapters/compensation-salary-band.outbound.ts',
    'src/modules/compensation/application/compensation-compensation.commands.ts',
    'src/modules/compensation/application/compensation-record.services.ts',
    'src/modules/compensation/application/compensation-salary-band.commands.ts',
    'src/modules/enterprise/adapters/enterprise-enterprise.outbound.ts',
    'src/modules/enterprise/application/enterprise-scope.queries.ts',
    'src/modules/finance/adapters/finance-wallet.outbound.ts',
    'src/modules/finance/application/finance-wallet.services.ts',
    'src/modules/finance/domain/finance-issuance.policies.ts',
    'src/modules/identity/adapters/identity-account.outbound.ts',
    'src/modules/identity/application/identity-account.services.ts',
    'src/modules/organization/adapters/organization-organization.outbound.ts',
    'src/modules/organization/application/organization-access.queries.ts',
    'src/modules/payroll/adapters/payroll-settlement.outbound.ts',
    'src/modules/payroll/application/payroll-settlement.commands.ts',
    'src/platform/audit/record.server.ts',
    'src/platform/audit/sink.contract.ts',
    'src/platform/session/principal.server.ts',
    'src/platform/session/session.server.ts',
  ],
  'src/interfaces/web/actions.server.ts': [
    'src/infrastructure/firebase/audit.server.ts',
    'src/infrastructure/firebase/outbox.server.ts',
    'src/infrastructure/firebase/runtime.server.ts',
    'src/infrastructure/firebase/sequence.server.ts',
    'src/interfaces/web/activity.server.ts',
    'src/modules/automation/adapters/automation-workflow.outbound.ts',
    'src/modules/automation/application/automation-workflow.services.ts',
    'src/modules/automation/domain/automation-workflow.aggregates.ts',
    'src/modules/collaboration/adapters/collaboration-catalog.outbound.ts',
    'src/modules/collaboration/application/collaboration-repository.queries.ts',
    'src/modules/enterprise/adapters/enterprise-enterprise.outbound.ts',
    'src/modules/enterprise/application/enterprise-scope.queries.ts',
    'src/modules/identity/adapters/identity-account.outbound.ts',
    'src/modules/identity/application/identity-account.services.ts',
    'src/modules/issues/adapters/issues-issue.outbound.ts',
    'src/modules/issues/application/issues-milestone-tracking.services.ts',
    'src/modules/issues/domain/issues-issue-activity.events.ts',
    'src/modules/organization/adapters/organization-organization.outbound.ts',
    'src/modules/organization/application/organization-access.queries.ts',
    'src/platform/audit/record.server.ts',
    'src/platform/execution/outbox.contract.ts',
    'src/platform/execution/outbox.server.ts',
  ],
  'src/interfaces/web/workspace.server.ts': [
    'src/infrastructure/firebase/runtime.server.ts',
    'src/interfaces/web/workspace-context.server.ts',
    'src/interfaces/web/workspace-contract.ts',
    'src/interfaces/web/workspace-directory.server.ts',
    'src/interfaces/web/workspace-overview.server.ts',
    'src/interfaces/web/workspace-resources.server.ts',
    'src/interfaces/web/workspace-tracking.server.ts',
    'src/platform/session/session.server.ts',
  ],
  'src/interfaces/web/workspace-contract.ts': [
    'src/modules/attendance/application/attendance-api.dtos.ts',
    'src/modules/compensation/application/compensation-api.dtos.ts',
    'src/modules/payroll/application/payroll-api.dtos.ts',
    'src/modules/identity/application/identity-governance.dtos.ts',
    'src/modules/organization/application/organization-governance.dtos.ts',
    'src/modules/collaboration/application/collaboration-governance.dtos.ts',
    'src/modules/enterprise/application/enterprise-governance.dtos.ts',
    'src/modules/achievements/application/achievements-api.dtos.ts',
    'src/modules/automation/application/automation-api.dtos.ts',
    'src/modules/collaboration/application/collaboration-api.dtos.ts',
    'src/modules/collaboration/application/collaboration-workspace.dtos.ts',
    'src/modules/discussions/application/discussions-api.dtos.ts',
    'src/modules/workforce/application/workforce-api.dtos.ts',
    'src/modules/documents/application/documents-api.dtos.ts',
    'src/modules/enterprise/application/enterprise-api.dtos.ts',
    'src/modules/enterprise/application/enterprise-workspace.dtos.ts',
    'src/modules/identity/application/identity-api.dtos.ts',
    'src/modules/identity/application/identity-workspace.dtos.ts',
    'src/modules/issues/application/issues-api.dtos.ts',
    'src/modules/my-work/application/my-work-api.dtos.ts',
    'src/modules/notifications/application/notifications-api.dtos.ts',
    'src/modules/organization/application/organization-api.dtos.ts',
    'src/modules/project/application/project-api.dtos.ts',
    'src/modules/social/application/social-api.dtos.ts',
    'src/shared/primitives/schema.ts',
  ],
  'src/interfaces/web/workspace-context.server.ts': [
    'src/infrastructure/firebase/session.server.ts',
    'src/modules/identity/adapters/identity-account.outbound.ts',
    'src/modules/identity/application/identity-account.services.ts',
    'src/platform/authorization/gate.server.ts',
    'src/platform/session/principal.server.ts',
  ],
  'src/interfaces/web/workspace-access.server.ts': [
    'src/interfaces/web/workspace-context.server.ts',
    'src/modules/collaboration/adapters/collaboration-catalog.outbound.ts',
    'src/modules/collaboration/application/collaboration-repository.queries.ts',
    'src/modules/enterprise/adapters/enterprise-enterprise.outbound.ts',
    'src/modules/enterprise/application/enterprise-scope.queries.ts',
    'src/modules/identity/adapters/identity-account.outbound.ts',
    'src/modules/identity/application/identity-account.services.ts',
    'src/modules/identity/application/identity-directory.services.ts',
    'src/modules/identity/domain/identity-account-id.value-objects.ts',
    'src/modules/organization/adapters/organization-organization.outbound.ts',
    'src/modules/organization/application/organization-access.queries.ts',
    'src/modules/organization/domain/organization-login.value-objects.ts',
  ],
  'src/interfaces/web/workspace-directory.server.ts': [
    'src/infrastructure/firebase/audit.server.ts',
    'src/interfaces/web/workspace-access.server.ts',
    'src/interfaces/web/workspace-context.server.ts',
    'src/interfaces/web/workspace-contract.ts',
    'src/modules/achievements/adapters/achievements-grant.outbound.ts',
    'src/modules/achievements/adapters/achievements-workspace.inbound.ts',
    'src/modules/collaboration/adapters/collaboration-catalog.outbound.ts',
    'src/modules/collaboration/application/collaboration-repository.queries.ts',
    'src/modules/enterprise/adapters/enterprise-enterprise.outbound.ts',
    'src/modules/enterprise/adapters/enterprise-workspace.inbound.ts',
    'src/modules/enterprise/application/enterprise-scope.queries.ts',
    'src/modules/identity/adapters/identity-account.outbound.ts',
    'src/modules/identity/application/identity-account.services.ts',
    'src/modules/identity/application/identity-directory.services.ts',
    'src/modules/organization/adapters/organization-workspace.inbound.ts',
    'src/modules/organization/application/organization-access.queries.ts',
    'src/modules/organization/domain/organization-login.value-objects.ts',
    'src/modules/social/adapters/social-follow.outbound.ts',
    'src/modules/social/adapters/social-workspace.inbound.ts',
  ],
  'src/interfaces/web/workspace-overview.server.ts': [
    'src/interfaces/web/workspace-access.server.ts',
    'src/interfaces/web/workspace-context.server.ts',
    'src/interfaces/web/workspace-contract.ts',
    'src/modules/collaboration/application/collaboration-repository.queries.ts',
    'src/modules/discussions/adapters/discussions-discussion.outbound.ts',
    'src/modules/enterprise/application/enterprise-enterprise.commands.ts',
    'src/modules/identity/domain/identity-account-id.value-objects.ts',
    'src/modules/notifications/adapters/notifications-notification.outbound.ts',
    'src/modules/notifications/application/notifications-notification.queries.ts',
    'src/modules/organization/application/organization-access.queries.ts',
    'src/modules/organization/application/organization-team.commands.ts',
    'src/modules/organization/domain/organization-login.value-objects.ts',
    'src/modules/project/adapters/project-project.outbound.ts',
    'src/modules/project/application/project-project.queries.ts',
    'src/modules/social/adapters/social-follow.outbound.ts',
  ],
  'src/interfaces/web/workspace-resources.server.ts': [
    'src/modules/compensation/adapters/compensation-salary-band.outbound.ts',
    'src/modules/collaboration/application/collaboration-repository.commands.ts',
    'src/modules/collaboration/application/collaboration-overview.queries.ts',
    'src/infrastructure/firebase/audit.server.ts',
    'src/infrastructure/firebase/sequence.server.ts',
    'src/interfaces/web/workspace-access.server.ts',
    'src/interfaces/web/workspace-context.server.ts',
    'src/interfaces/web/workspace-contract.ts',
    'src/modules/collaboration/adapters/collaboration-workspace.inbound.ts',
    'src/modules/collaboration/application/collaboration-repository.queries.ts',
    'src/modules/discussions/adapters/discussions-discussion.outbound.ts',
    'src/modules/discussions/application/discussions-discussion-access.queries.ts',
    'src/modules/workforce/adapters/workforce-position.outbound.ts',
    'src/modules/documents/adapters/documents-document.outbound.ts',
    'src/modules/workforce/adapters/workforce-workspace.inbound.ts',
    'src/modules/documents/adapters/documents-workspace.inbound.ts',
    'src/modules/enterprise/application/enterprise-scope.queries.ts',
    'src/modules/issues/adapters/issues-issue.outbound.ts',
    'src/modules/issues/application/issues-issue-access.queries.ts',
    'src/modules/my-work/adapters/my-work-workspace.inbound.ts',
    'src/modules/notifications/adapters/notifications-notification.outbound.ts',
    'src/modules/notifications/adapters/notifications-workspace.inbound.ts',
    'src/modules/notifications/application/notifications-notification.queries.ts',
    'src/modules/organization/application/organization-access.queries.ts',
    'src/modules/project/adapters/project-project.outbound.ts',
    'src/modules/project/adapters/project-workspace.inbound.ts',
    'src/platform/audit/record.server.ts',
  ],
  'src/interfaces/web/workspace-tracking.server.ts': [
    'src/infrastructure/firebase/sequence.server.ts',
    'src/interfaces/web/actions.server.ts',
    'src/interfaces/web/activity.server.ts',
    'src/interfaces/web/notifications.server.ts',
    'src/interfaces/web/workspace-access.server.ts',
    'src/interfaces/web/workspace-context.server.ts',
    'src/interfaces/web/workspace-contract.ts',
    'src/modules/automation/application/automation-workflow.queries.ts',
    'src/modules/automation/application/automation-workflow.services.ts',
    'src/modules/collaboration/application/collaboration-repository.queries.ts',
    'src/modules/discussions/adapters/discussions-discussion.outbound.ts',
    'src/modules/discussions/adapters/discussions-workspace.inbound.ts',
    'src/modules/issues/adapters/issues-issue.outbound.ts',
    'src/modules/issues/adapters/issues-workspace.inbound.ts',
    'src/modules/issues/application/issues-milestone-tracking.services.ts',
    'src/platform/execution/outbox.contract.ts',
  ],
  'src/interfaces/web/activity.server.ts': [
    'src/infrastructure/firebase/outbox.server.ts',
    'src/infrastructure/firebase/runtime.server.ts',
    'src/modules/collaboration/adapters/collaboration-catalog.outbound.ts',
    'src/modules/collaboration/application/collaboration-repository.queries.ts',
    'src/modules/discussions/domain/discussions-discussion-activity.events.ts',
    'src/modules/enterprise/adapters/enterprise-enterprise.outbound.ts',
    'src/modules/enterprise/application/enterprise-scope.queries.ts',
    'src/modules/identity/adapters/identity-account.outbound.ts',
    'src/modules/identity/application/identity-account.services.ts',
    'src/modules/identity/application/identity-channel-binding.queries.ts',
    'src/modules/issues/domain/issues-issue-activity.events.ts',
    'src/modules/notifications/adapters/notifications-fanout.inbound.ts',
    'src/modules/notifications/adapters/notifications-notification.outbound.ts',
    'src/modules/achievements/adapters/achievements-fanout.inbound.ts',
    'src/modules/achievements/adapters/achievements-grant.outbound.ts',
    'src/modules/organization/adapters/organization-organization.outbound.ts',
    'src/modules/organization/application/organization-access.queries.ts',
    'src/platform/execution/outbox.contract.ts',
    'src/platform/execution/outbox.server.ts',
  ],
  'src/interfaces/messaging/bot.server.ts': [
    'src/modules/project/application/project-project.queries.ts',
    'src/interfaces/web/workspace-access.server.ts',
    'src/interfaces/web/activity.server.ts',
    'src/interfaces/web/notifications.server.ts',
    'src/infrastructure/firebase/bot.server.ts',
    'src/infrastructure/firebase/runtime.server.ts',
    'src/infrastructure/firebase/sequence.server.ts',
    'src/interfaces/messaging/bot-command.server.ts',
    'src/modules/collaboration/application/collaboration-repository.queries.ts',
    'src/modules/discussions/adapters/discussions-discussion.outbound.ts',
    'src/modules/discussions/application/discussions-discussion.commands.ts',
    'src/modules/enterprise/application/enterprise-scope.queries.ts',
    'src/modules/identity/application/identity-account.services.ts',
    'src/modules/identity/domain/identity-external-identity.value-objects.ts',
    'src/modules/issues/adapters/issues-issue.outbound.ts',
    'src/modules/issues/application/issues-issue-access.queries.ts',
    'src/modules/issues/application/issues-issue.commands.ts',
    'src/modules/organization/application/organization-access.queries.ts',
    'src/modules/project/adapters/project-project.outbound.ts',
    'src/modules/project/application/project-project.commands.ts',
    'src/platform/execution/bot.port.ts',
    'src/platform/session/session.server.ts',
  ],
  'src/interfaces/messaging/bot-account.server.ts': [
    'src/modules/identity/application/identity-account.services.ts',
    'src/modules/identity/infrastructure/identity-store.di.ts',
    'src/platform/session/session.server.ts',
  ],
}

export const trustedServerPattern =
  '(?:web/(?:ai|provider|notifications|identity|session|governance(?:-audit)?|operations|workspace(?:-access|-context|-directory|-overview|-resources|-tracking)?|activity|actions)|messaging/bot(?:-account)?|(?:line|telegram)/webhook/[^/]+)[.]server[.]ts'
const wiringPattern =
  '(?:' +
  trustedServerPattern +
  '|web/workspace-contract[.]ts|(?:web|line/mini-app|telegram/mini-app)/[^/]+[.]client[.]ts)'

// [layer prefix, filename pattern, allowed local targets]. External imports are constrained separately.
export const layers = {
  platform: [
    'src/platform/',
    areaPaths(
      Object.fromEntries(Object.keys(platform).map((area) => [area, role('contract|port|server')])),
    ),
    ['platform', 'shared'],
  ],
  domain: [
    root + 'domain/',
    slug + '-' + name + '[.](?:' + domainRoles + ')[.]ts',
    ['domain', 'shared'],
  ],
  dtos: [root + 'application/', slug + '-' + name + '[.]dtos[.]ts', ['dtos', 'shared']],
  ports: [
    root + 'ports/',
    slug + '-' + name + '[.]ports[.]ts',
    ['ports', 'domain', 'dtos', 'shared'],
  ],
  application: [
    root + 'application/',
    slug + '-' + name + '[.](?:' + applicationRoles + ')[.]ts',
    ['application', 'domain', 'dtos', 'ports', 'platform', 'shared'],
  ],
  inputAdapter: [
    root + 'adapters/',
    slug + '-' + name + '[.]inbound[.]ts',
    ['inputAdapter', 'ports', 'application', 'dtos', 'platform', 'shared'],
  ],
  outputAdapter: [
    root + 'adapters/',
    slug + '-' + name + '[.]outbound[.]ts',
    ['outputAdapter', 'ports', 'domain', 'dtos', 'infrastructure', 'platform', 'shared'],
  ],
  presentation: [
    root + 'presentation/',
    slug + '-' + name + '[.](?:' + presentationRoles + ')',
    ['presentation', 'dtos', 'platform', 'shared', 'shadcn'],
  ],
  moduleInfra: [
    root + 'infrastructure/',
    slug + '-' + name + '[.](?:' + moduleInfraRoles + ')[.]ts',
    [
      'moduleInfra',
      'domain',
      'application',
      'ports',
      'dtos',
      'inputAdapter',
      'outputAdapter',
      'infrastructure',
      'platform',
      'shared',
    ],
  ],
  infrastructure: [
    'src/infrastructure/',
    areaPaths(infrastructurePaths),
    ['infrastructure', 'platform', 'shared'],
  ],
  wiring: [
    'src/interfaces/',
    wiringPattern,
    [
      'wiring',
      'application',
      'domain',
      'dtos',
      'ports',
      'inputAdapter',
      'outputAdapter',
      'moduleInfra',
      'infrastructure',
      'platform',
      'shared',
    ],
  ],
  shared: ['src/shared/', '(?:' + sharedAreas.join('|') + ')/' + name + '[.]ts', ['shared']],
  shadcn: ['src/interfaces/shadcn/', slug + '[.]tsx?', ['shadcn']],
  interfaces: [
    'src/interfaces/',
    areaPaths(interfaces),
    ['interfaces', 'wiring', 'presentation', 'dtos', 'platform', 'shared', 'shadcn'],
  ],
}

// Positive grants only. All unlisted layers and packages are closed.
export const external = {
  shadcn: [
    'react',
    'react-dom',
    '@base-ui/react',
    'class-variance-authority',
    'cn',
    'lucide-react',
    'shadcn',
    '@tanstack/markdown',
    '@tanstack/highlight',
  ],
  presentation: [
    'react',
    'react-dom',
    '@tanstack/react-router',
    '@tanstack/react-start',
    '@tanstack/react-query',
    '@tanstack/react-form',
    '@tanstack/react-table',
    '@tanstack/react-pacer',
    '@tanstack/react-hotkeys',
  ],
  interfaces: [
    '@tanstack/ai-react',
    '@tanstack/react-ai-devtools',
    '@tanstack/react-devtools',
    'react',
    'react-dom',
    '@tanstack/react-router',
    '@tanstack/react-start',
    '@tanstack/react-query',
  ],
  infrastructure: Object.values(infrastructure).flatMap((area) => area.sdk?.split('|') ?? []),
}
export const providerPattern =
  '^(?:' + [...external.infrastructure, '@google-cloud'].join('|') + ')(?:/|$)'
export const frameworkFiles = ['src/router.tsx', 'src/routeTree.gen.ts']
export const layerPath = (id) => {
  if (id === 'wiring') return 'src/interfaces/' + wiringPattern + '$'
  if (id === 'interfaces')
    return (
      '(?:src/interfaces/(?!' +
      wiringPattern +
      '$|shadcn/)|' +
      frameworkFiles.map((file) => file.replaceAll('.', '[.]') + '$').join('|') +
      ')'
    )
  if (id === 'dtos') return root + 'application/[^/]+[.]dtos[.]ts$'
  if (id === 'ports') return root + 'ports/[^/]+[.]ports[.]ts$'
  if (id === 'application') return root + 'application/[^/]+[.](?:' + applicationRoles + ')[.]ts$'
  if (id === 'inputAdapter') return root + 'adapters/[^/]+[.]inbound[.]ts$'
  if (id === 'outputAdapter') return root + 'adapters/[^/]+[.]outbound[.]ts$'
  return layers[id][0]
}
export function grants(id) {
  const targets = layers[id][2].map(layerPath)
  if (id === 'wiring') targets.push('src/interfaces/messaging/bot-command[.]server[.]ts$')
  if (external[id])
    targets.push(
      '(?:node_modules/|node_modules/[.](?:pnpm|bun)/[^/]+/node_modules/)(?:' +
        external[id].join('|') +
        ')(?:/|$)',
    )
  return '^(?:' + targets.join('|') + ')'
}

const identifier = new RegExp('^' + slug + '$')
const interaction = new RegExp('^' + slug + '/' + slug + '[.](?:ports|events)$')
export function contractPath(ref) {
  const [provider, operation] = ref.split('/')
  return (
    'src/modules/' +
    provider +
    (operation.endsWith('.events') ? '/domain/' : '/ports/') +
    provider +
    '-' +
    operation +
    '.ts'
  )
}

export function validateRegistry(registry) {
  const facts = new Set(),
    decisions = new Set()
  const graph = new Map()
  for (const [id, entry] of Object.entries(registry)) {
    if (
      !identifier.test(id) ||
      !entry?.purpose?.trim() ||
      'dependsOn' in entry ||
      !Array.isArray(entry.consumes)
    )
      throw Error('Invalid context: ' + id)
    for (const [keys, seen] of [
      [entry.owns, facts],
      [entry.decides, decisions],
    ]) {
      if (!Array.isArray(keys) || !keys.length) throw Error('Missing ownership: ' + id)
      for (const key of keys) {
        if (typeof key !== 'string' || !identifier.test(key) || seen.has(key))
          throw Error('Invalid or duplicate ownership: ' + key)
        seen.add(key)
      }
    }
    const targets = new Set()
    for (const ref of entry.consumes) {
      if (
        typeof ref !== 'string' ||
        !interaction.test(ref) ||
        targets.has(ref) ||
        !Object.hasOwn(registry, ref.split('/')[0])
      )
        throw Error('Invalid interaction: ' + id + ' -> ' + ref)
      targets.add(ref)
    }
    graph.set(
      id,
      entry.consumes.map((ref) => ref.split('/')[0]),
    )
  }
  const active = new Set(),
    done = new Set()
  function visit(id) {
    if (active.has(id)) throw Error('Context cycle at ' + id)
    if (done.has(id)) return
    active.add(id)
    for (const target of graph.get(id)) visit(target)
    active.delete(id)
    done.add(id)
  }
  for (const id of graph.keys()) visit(id)
}

const domainDecisionFile = /^src\/modules\/([^/]+)\/domain\/([^/]+)[.]policies[.]ts$/
const applicationDecisionFile = /^src\/modules\/([^/]+)\/application\/([^/]+)[.]commands[.]ts$/

function parseDecision(path) {
  const domainMatch = domainDecisionFile.exec(path)
  if (domainMatch) {
    const [, id, stem] = domainMatch
    const prefix = id + '-'
    if (!stem.startsWith(prefix)) return null
    return { id, decision: stem.slice(prefix.length), role: 'policies' }
  }
  const applicationMatch = applicationDecisionFile.exec(path)
  if (applicationMatch) {
    const [, id, stem] = applicationMatch
    const prefix = id + '-'
    if (!stem.startsWith(prefix)) return null
    return { id, decision: stem.slice(prefix.length), role: 'commands' }
  }
  return null
}

// Count direct consumers by business owner, never by number of files.
export function validateUsage(modules, registry = contexts) {
  const implementations = new Map()
  const imports = new Map()
  for (const { source, dependencies } of modules) {
    const parsed = parseDecision(source)
    if (parsed) {
      const key = parsed.decision + '.' + parsed.role
      if (implementations.has(key))
        throw Error('Duplicate decision: ' + implementations.get(key) + ' and ' + source)
      implementations.set(key, source)
    }
    const [, area, id] = source.split('/')
    if (!source.startsWith('src/') || area === 'shared') continue
    for (const { resolved } of dependencies) {
      if (!imports.has(resolved)) imports.set(resolved, new Set())
      imports.get(resolved).add(area === 'modules' ? 'modules/' + id : area)
    }
  }
  for (const [id, { consumes }] of Object.entries(registry)) {
    for (const ref of consumes)
      if (!imports.get(contractPath(ref))?.has('modules/' + id))
        throw Error('Unused interaction: ' + id + ' -> ' + ref)
  }
  for (const { source } of modules) {
    if (source.startsWith('src/shared/') && (imports.get(source)?.size ?? 0) < 2)
      throw Error('Shared needs two independent consumers: ' + source)
  }
}

const moduleScopedPatterns = {
  domain: '[.](?:' + domainRoles + ')[.]ts$',
  ports: '[.]ports[.]ts$',
  application: '[.](?:' + applicationRoles + '|dtos)[.]ts$',
  adapters: '[.](?:inbound|outbound)[.]ts$',
  presentation: '[.](?:' + presentationRoles + ')$',
  infrastructure: '[.](?:' + moduleInfraRoles + ')[.]ts$',
}

const areaDocuments = new Set([
  'SPEC.md',
  'DESIGN.md',
  'src/platform/SPEC.md',
  'src/platform/DESIGN.md',
  'src/interfaces/SPEC.md',
  'src/interfaces/DESIGN.md',
  'src/infrastructure/SPEC.md',
  'src/infrastructure/DESIGN.md',
  'src/shared/DESIGN.md',
  'tests/SPEC.md',
  'tests/DESIGN.md',
  'tooling/DESIGN.md',
])

export function allowed(path, registry = contexts) {
  if (path === 'src/infrastructure/firebase/admin.client.ts') return false
  if (
    draftContexts.some((id) =>
      ['AGENTS.md', 'SPEC.md', 'DESIGN.md'].some(
        (file) => path === 'src/modules/' + id + '/' + file,
      ),
    )
  )
    return true
  const [top, area, id] = path.split('/')
  if (
    top === 'src' &&
    area === 'modules' &&
    id &&
    id !== 'AGENTS.md' &&
    !Object.hasOwn(registry, id)
  )
    return false
  if (areaDocuments.has(path) || guidance.has(path)) return true
  if (top === 'tests')
    return (
      testFiles.test(path) ||
      ['tests/contracts/architecture.test.mjs', 'tests/contracts/matrix.test.mjs'].includes(path)
    )
  if (frameworkFiles.includes(path)) return true
  if (top === 'src' && area === 'modules') {
    const parts = path.split('/')
    if (parts.length === 4 && ['AGENTS.md', 'SPEC.md', 'DESIGN.md'].includes(parts[3])) return true
    if (parts[3] === 'tests') {
      return (
        parts.length === 5 &&
        new RegExp('^' + id + '-' + name + '[.](?:unit|integration|contract)[.]test[.]ts$').test(
          parts[4],
        )
      )
    }
    if (Object.hasOwn(moduleScopedPatterns, parts[3])) {
      if (
        parts.length !== 5 ||
        !new RegExp('^' + id + '-' + name + moduleScopedPatterns[parts[3]]).test(parts[4])
      )
        return false
    }
    const parsed = parseDecision(path)
    if (parsed && !registry[id]?.decides.includes(parsed.decision)) return false
  }
  return Object.values(layers).some(([prefix, pattern]) =>
    new RegExp('^' + prefix + pattern + '$').test(path),
  )
}

// Native controls are permitted only inside the shadcn primitive implementation.
export const shadcnControlRule = {
  id: 'shadcn-controls',
  language: 'Tsx',
  severity: 'error',
  message: 'Use shadcn controls from src/interfaces/shadcn/',
  rule: {
    any: [{ kind: 'jsx_opening_element' }, { kind: 'jsx_self_closing_element' }],
    regex: '^<(button|input|select|textarea|dialog)([[:space:]/>])',
  },
}

// These route roots coordinate navigation, transport and cross-module composition only.
export const compositionRouteRule = {
  id: 'route-composition',
  language: 'Tsx',
  severity: 'error',
  message: 'Keep feature state, mutations and form controls in module presentation.',
  rule: {
    any: [
      {
        any: [{ kind: 'jsx_opening_element' }, { kind: 'jsx_self_closing_element' }],
        regex: '^<(form|Input|NativeSelect|Checkbox|Textarea|Dialog)([[:space:]/>])',
      },
      {
        kind: 'call_expression',
        regex: '^(React[.])?(useMutation|useReducer|useState|useInfiniteQuery|useForm)[<(]',
      },
      { kind: 'member_expression', regex: '^(window[.])?(localStorage|sessionStorage)[.]' },
      {
        kind: 'pair',
        regex: '^op:[[:space:]]*[\'"]',
        not: { regex: '^op:[[:space:]]*[\'"](home|owner|activityFeed)[\'"]$' },
      },
    ],
  },
}

// Business routes may not own feature state, forms, mutations, or browser storage.
export const routeUiRule = {
  id: 'route-ui',
  language: 'Tsx',
  severity: 'error',
  message: 'Move forms, feature state, and browser storage out of routes into owning modules.',
  rule: {
    any: [
      {
        any: [{ kind: 'jsx_opening_element' }, { kind: 'jsx_self_closing_element' }],
        regex: '^<(form|Input|NativeSelect|Checkbox|Textarea|Dialog)([[:space:]/>])',
      },
      {
        kind: 'call_expression',
        regex: '^(React[.])?(useMutation|useReducer|useState|useInfiniteQuery|useForm)[<(]',
      },
      { kind: 'member_expression', regex: '^(window[.])?(localStorage|sessionStorage)[.]' },
    ],
  },
}

const protectedCollections = new Map([
  ['operationsWallets', 'src/modules/finance/adapters/finance-wallet.outbound.ts'],
  ['operationsTransactions', 'src/modules/finance/adapters/finance-wallet.outbound.ts'],
  ['operationsAttendances', 'src/modules/attendance/adapters/attendance-record.outbound.ts'],
  ['operationsActiveAttendances', 'src/modules/attendance/adapters/attendance-record.outbound.ts'],
  [
    'operationsAttendanceLocationPolicies',
    'src/modules/attendance/adapters/attendance-record.outbound.ts',
  ],
  [
    'operationsAttendanceLocationEvidence',
    'src/modules/attendance/adapters/attendance-record.outbound.ts',
  ],
  ['operationsJobGrades', 'src/modules/workforce/adapters/workforce-position.outbound.ts'],
  ['workforceFamilies', 'src/modules/workforce/adapters/workforce-position.outbound.ts'],
  ['operationsCompensations', 'src/modules/compensation/adapters/compensation-record.outbound.ts'],
  [
    'operationsSalaryPolicies',
    'src/modules/compensation/adapters/compensation-salary-band.outbound.ts',
  ],
  [
    'operationsSalaryBands',
    'src/modules/compensation/adapters/compensation-salary-band.outbound.ts',
  ],
  [
    'operationsSalaryBandVersions',
    'src/modules/compensation/adapters/compensation-salary-band-version.outbound.ts',
  ],
  ['operationsSettlements', 'src/modules/payroll/adapters/payroll-settlement.outbound.ts'],
  ['workforcePositions', 'src/modules/workforce/adapters/workforce-position.outbound.ts'],
  ['workforceAssignments', 'src/modules/workforce/adapters/workforce-position.outbound.ts'],
  ['workforcePrimary', 'src/modules/workforce/adapters/workforce-position.outbound.ts'],
  ['workforceReceipts', 'src/modules/workforce/adapters/workforce-position.outbound.ts'],
  ['documents', 'src/modules/documents/adapters/documents-document.outbound.ts'],
  ['documentRevisions', 'src/modules/documents/adapters/documents-document.outbound.ts'],
  ['handles', 'src/modules/identity/adapters/identity-account.outbound.ts'],
  ['aiUsage', 'src/infrastructure/firebase/ai-usage.server.ts'],
  ['aiReservations', 'src/infrastructure/firebase/ai-usage.server.ts'],
])
export function validateCollectionAccess(path, source) {
  for (const match of source.matchAll(/\.\s*(collection(?:Group)?|doc)\s*\(\s*([^)]*)/g)) {
    const collectionName = /^['"\x60]([^/'"\x60]+)(?:\/|['"\x60])/.exec(match[2])?.[1]
    if (
      match[1] !== 'doc' &&
      (!collectionName || collectionName.includes('$') || path.startsWith('src/interfaces/'))
    )
      throw Error('Direct or dynamic collection access: ' + path)
    const owner = protectedCollections.get(collectionName)
    if (owner && owner !== path)
      throw Error(collectionName + ' owned by ' + owner + ', found in ' + path)
  }
}
