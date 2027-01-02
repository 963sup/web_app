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
    purpose: 'Own pay policies and effective member rates',
    owns: ['pay-policy', 'compensation'],
    decides: ['compensation'],
    consumes: ['authorization', 'membership', 'workforce'],
  },
  scheduling: { purpose: 'Plan team shifts', owns: ['shift'], decides: ['shift'], consumes: [] },
  leave: {
    purpose: 'Review paid and unpaid absences',
    owns: ['absence'],
    decides: ['absence'],
    consumes: [],
  },
  timesheet: {
    purpose: 'Derive payable time and record only exceptions',
    owns: ['timesheet'],
    decides: ['timesheet'],
    consumes: [],
  },
  payroll: {
    purpose: 'Own settlement proposals, pay calculations, approvals, and atomic payout results',
    owns: ['settlement'],
    decides: ['settlement'],
    consumes: ['timesheet', 'compensation', 'finance'],
  },
  collaboration: {
    purpose: 'Own repository visibility and explicit access',
    owns: ['repository', 'collaborator', 'team-repository-grant'],
    decides: ['repository'],
    consumes: ['authorization', 'identity', 'membership'],
  },
  enterprise: {
    purpose: 'Own enterprise affiliation and policy',
    owns: ['enterprise', 'affiliation'],
    decides: ['enterprise'],
    consumes: ['authorization', 'identity', 'membership', 'team'],
  },
  team: {
    purpose: 'Manage nested organization teams, optional staffing and flat enterprise teams',
    owns: ['team', 'team-membership', 'enterprise-team'],
    decides: ['team'],
    consumes: ['authorization', 'membership'],
  },
  membership: {
    purpose: 'Resolve membership revisions and inherited team membership',
    owns: ['membership'],
    decides: ['membership'],
    consumes: [],
  },
  authorization: {
    purpose: 'Evaluate effective organization and repository permissions',
    owns: ['effective-permission', 'business-grants'],
    decides: ['access', 'repository-permission'],
    consumes: ['membership'],
  },
  organization: {
    purpose: 'Govern organizations and invitations',
    owns: ['organization', 'invitation'],
    decides: ['govern'],
    consumes: ['authorization', 'identity', 'membership', 'team'],
  },
  automation: {
    purpose: 'Own repository workflows, immutable revisions, independent grants, receipts and runs',
    owns: ['workflow', 'workflow-grant', 'workflow-run'],
    decides: ['workflow', 'workflow-grant', 'workflow-run'],
    consumes: ['authorization', 'issues'],
  },
  project: {
    purpose:
      'Own cross-repository numbered planning projects, custom fields, iterations and tracked items',
    owns: ['project', 'project-item', 'project-field'],
    decides: ['project', 'project-field'],
    consumes: ['authorization', 'identity', 'issues', 'membership'],
  },
  discussions: {
    purpose: 'Own repository-scoped numbered discussions, Q&A answers and replies',
    owns: ['discussion', 'discussion-comment'],
    decides: ['discussion'],
    consumes: ['authorization', 'identity'],
  },
  issues: {
    purpose:
      'Own repository-scoped numbered issues, milestones, assignees, sub-issues, dependencies and comments',
    owns: ['issue', 'issue-comment', 'milestone', 'issue-relation'],
    decides: ['issue', 'milestone', 'issue-relation'],
    consumes: ['authorization', 'identity'],
  },
  notifications: {
    purpose: 'Own user notification inbox, thread subscriptions and channel delivery preferences',
    owns: ['notification', 'subscription', 'notification-preference'],
    decides: ['notification', 'subscription'],
    consumes: ['authorization', 'discussions', 'identity', 'issues'],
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
    consumes: ['identity'],
  },
  achievements: {
    purpose: 'Project event-driven achievement badges, progress and idempotency receipts',
    owns: ['achievement-grant', 'achievement-progress', 'achievement-receipt'],
    decides: ['award'],
    consumes: ['identity', 'issues'],
  },
  'my-work': {
    purpose: 'Aggregate user-centric cross-repository issues and discussions for My Work views',
    owns: ['work-feed-view'],
    decides: ['work-feed'],
    consumes: ['authorization', 'discussions', 'identity', 'issues'],
  },
  workforce: {
    purpose: 'Manage organization positions and immediate primary assignments',
    owns: ['job-code', 'position', 'position-assignment'],
    decides: ['position'],
    consumes: ['authorization', 'identity', 'membership', 'team'],
  },
  documents: {
    purpose:
      'Own organization-scoped versioned documents, immutable revisions, and optimistic concurrency',
    owns: ['document', 'document-revision'],
    decides: ['document'],
    consumes: ['authorization', 'identity', 'membership'],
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
  messaging: 'bot(?:-command|-binding|-resources|-context|-account)?[.]server[.]ts',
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
export const guidance = new Set([
  'AGENTS.md',
  'src/modules/AGENTS.md',
  'src/interfaces/AGENTS.md',
  'src/infrastructure/AGENTS.md',
  'src/platform/AGENTS.md',
  'src/shared/AGENTS.md',
  'tests/AGENTS.md',
  'scripts/AGENTS.md',
  'tooling/AGENTS.md',
  '.github/workflows/AGENTS.md',
])

const domainRoles =
  'aggregates|entities|value-objects|policies|specifications|services|factories|repositories|events|exceptions'
const applicationRoles = 'commands|queries|sagas|event-handlers|mappers|services|validators'
const presentationRoles = 'components[.]tsx|(?:hooks|query-options|schemas)[.]ts'
const moduleInfraRoles = 'config|di|migrations'

export const trustedServerPattern =
  '(?:web/(?:ai|provider|notifications|identity|session|governance(?:-audit)?|operations|time|workspace(?:-access|-context|-directory|-overview|-resources|-tracking)?|activity|actions)|messaging/bot(?:-binding|-resources|-context|-account)?|(?:line|telegram)/webhook/[^/]+)[.]server[.]ts'
const wiringPattern =
  '(?:' +
  trustedServerPattern +
  '|web/workspace-contract[.]ts|(?:web|line/mini-app|telegram/mini-app)/[^/]+[.]client[.]ts)'

// [layer prefix, filename pattern, allowed local targets]. External imports are constrained separately.
export const layers = {
  policy: [root, 'policy[.]ts', ['domain']],
  contracts: [root, 'contracts[.]ts', ['ports', 'dtos', 'domain']],
  ui: [root, 'ui[.]ts', ['presentation']],
  server: [
    root,
    'server[.]ts',
    ['application', 'domain', 'inputAdapter', 'outputAdapter', 'moduleInfra', 'ports', 'dtos'],
  ],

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
    ['wiring', 'contracts', 'server', 'infrastructure', 'platform', 'shared'],
  ],
  shared: ['src/shared/', '(?:' + sharedAreas.join('|') + ')/' + name + '[.]ts', ['shared']],
  shadcn: ['src/interfaces/shadcn/', slug + '[.]tsx?', ['shadcn']],
  interfaces: [
    'src/interfaces/',
    areaPaths(interfaces),
    ['interfaces', 'wiring', 'ui', 'contracts', 'platform', 'shared', 'shadcn'],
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
  if (['policy', 'contracts', 'server', 'ui'].includes(id)) return root + id + '[.]ts$'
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
  if (
    ['domain', 'application', 'inputAdapter', 'outputAdapter', 'moduleInfra', 'ports'].includes(id)
  )
    targets.push(layerPath('contracts'), layerPath('policy'))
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
        !identifier.test(ref) ||
        targets.has(ref) ||
        !Object.hasOwn(registry, ref)
      )
        throw Error('Invalid interaction: ' + id + ' -> ' + ref)
      targets.add(ref)
    }
    graph.set(id, entry.consumes)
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

const decisionFile =
  /^src\/modules\/([^/]+)\/(domain|application)\/([^/]+)[.](policies|commands)[.]ts$/
function parseDecision(path) {
  const match = decisionFile.exec(path)
  if (!match) return null
  const [, id, layer, stem, kind] = match
  if ((layer === 'domain') !== (kind === 'policies') || !stem.startsWith(id + '-')) return null
  return { decision: stem.slice(id.length + 1), role: kind }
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
      if (
        !['contracts', 'policy'].some((entry) =>
          imports.get('src/modules/' + ref + '/' + entry + '.ts')?.has('modules/' + id),
        )
      )
        throw Error('Unused interaction: ' + id + ' -> ' + ref)
  }
  for (const { source } of modules) {
    if (source.startsWith('src/shared/') && (imports.get(source)?.size ?? 0) < 2)
      throw Error('Shared needs two independent consumers: ' + source)
  }
}

// Layer patterns own file suffixes. Module files also need the exact owner prefix.
const moduleName = new RegExp('^' + name + '[.]')
const registeredPaths = Object.values(layers).map(
  ([prefix, pattern]) => new RegExp('^' + prefix + pattern + '$'),
)
export function allowed(path, registry = contexts) {
  if (path === 'src/infrastructure/firebase/admin.client.ts') return false
  if (guidance.has(path) || frameworkFiles.includes(path)) return true
  if (path.startsWith('tests/'))
    return (
      testFiles.test(path) ||
      [
        'tests/contracts/architecture.test.mjs',
        'tests/contracts/matrix.test.mjs',
        'tests/e2e/fixtures.ts',
        'tests/integration/fixtures.ts',
      ].includes(path)
    )
  if (path.startsWith('src/modules/')) {
    const parts = path.split('/')
    const [, , id, layer, file] = parts
    if (parts.length === 4)
      return (
        Object.hasOwn(registry, id) &&
        ['server.ts', 'ui.ts', 'policy.ts', 'contracts.ts'].includes(layer)
      )
    if (parts.length !== 5 || !Object.hasOwn(registry, id) || !file.startsWith(id + '-'))
      return false
    const local = file.slice(id.length + 1)
    if (layer === 'tests')
      return new RegExp('^' + name + '[.](?:unit|integration|contract)[.]test[.]ts$').test(local)
    if (!moduleName.test(local)) return false
    const parsed = parseDecision(path)
    if (parsed && !registry[id]?.decides.includes(parsed.decision)) return false
  }
  return registeredPaths.some((pattern) => pattern.test(path))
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
        regex:
          '^([A-Za-z_][A-Za-z_0-9]*[.])?(useMutation|useReducer|useState|useInfiniteQuery|useForm|useTable|useReactTable|useDebouncedValue|useStore)[<(]',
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
        regex:
          '^([A-Za-z_][A-Za-z_0-9]*[.])?(useMutation|useReducer|useState|useInfiniteQuery|useForm|useTable|useReactTable|useDebouncedValue|useStore)[<(]',
      },
      { kind: 'member_expression', regex: '^(window[.])?(localStorage|sessionStorage)[.]' },
    ],
  },
}

const protectedCollections = new Map()
function protect(owner, ...collections) {
  for (const collection of collections) {
    if (protectedCollections.has(collection))
      throw Error('Duplicate collection owner: ' + collection)
    protectedCollections.set(collection, owner)
  }
}
protect('src/modules/scheduling/adapters/scheduling-shift.outbound.ts', 'plannedShifts')
protect('src/modules/leave/adapters/leave-absence.outbound.ts', 'leaveRequests')
protect(
  'src/modules/timesheet/adapters/timesheet-record.outbound.ts',
  'timeExceptions',
  'calendarVersions',
)
protect('src/modules/payroll/adapters/payroll-settlement.outbound.ts', 'operationsSettlements')
protect(
  'src/modules/finance/adapters/finance-wallet.outbound.ts',
  'operationsWallets',
  'operationsTransactions',
)
protect(
  'src/modules/attendance/adapters/attendance-record.outbound.ts',
  'operationsAttendances',
  'operationsActiveAttendances',
  'operationsAttendanceLocationPolicies',
  'operationsAttendanceLocationEvidence',
)
protect(
  'src/modules/workforce/adapters/workforce-position.outbound.ts',
  'workforceCatalog',
  'workforceAssignments',
  'workforcePrimary',
  'workforceReceipts',
)
protect(
  'src/modules/compensation/adapters/compensation-record.outbound.ts',
  'operationsCompensations',
  'operationsPayPolicies',
)
protect(
  'src/modules/documents/adapters/documents-document.outbound.ts',
  'documents',
  'documentRevisions',
)
protect('src/modules/authorization/adapters/authorization-business.outbound.ts', 'businessGrants')
protect('src/modules/identity/adapters/identity-account.outbound.ts', 'handles')
protect('src/infrastructure/firebase/ai-usage.server.ts', 'aiUsage', 'aiReservations')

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
