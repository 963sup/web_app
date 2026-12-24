// Only activated business contexts belong here. See ARCHITECTURE.md.
export const contexts = {
  operations: {
    purpose: 'Govern workforce, physical assets, budgets, documents and license seats',
    owns: [
      'worker',
      'engagement',
      'assignment',
      'asset',
      'allocation',
      'work-location',
      'attendance',
      'movement',
      'workforce',
      'physical',
      'finance',
      'budget',
      'information',
      'document',
      'intangible',
      'license',
    ],
    decides: [
      'schedule',
      'attendance',
      'workforce',
      'physical',
      'work-location',
      'budget',
      'document',
      'license',
    ],
    consumes: ['organization/access.query', 'collaboration/repository-access.query'],
  },
  collaboration: {
    purpose: 'Own repository visibility and explicit access',
    owns: ['repository', 'collaborator', 'team-repository-grant'],
    decides: ['repository'],
    consumes: ['organization/access.query', 'enterprise/scope.query'],
  },
  enterprise: {
    purpose: 'Own enterprise affiliation and cross-organization teams',
    owns: ['enterprise', 'affiliation', 'enterprise-team'],
    decides: ['enterprise'],
    consumes: ['organization/access.query'],
  },
  organization: {
    purpose: 'Govern organizations and invitations',
    owns: ['organization', 'membership', 'invitation', 'team', 'team-membership'],
    decides: ['govern', 'team'],
    consumes: [],
  },
  project: {
    purpose:
      'Own cross-repository numbered planning projects, custom fields, iterations and tracked items',
    owns: ['project', 'project-item', 'project-field'],
    decides: ['project', 'project-field'],
    consumes: ['organization/access.query', 'issues/issue-access.query'],
  },
  discussions: {
    purpose: 'Own repository-scoped numbered discussions, Q&A answers and replies',
    owns: ['discussion', 'discussion-comment'],
    decides: ['discussion'],
    consumes: ['collaboration/repository-access.query'],
  },
  issues: {
    purpose:
      'Own repository-scoped numbered issues, milestones, assignees, sub-issues, dependencies and comments',
    owns: ['issue', 'issue-comment', 'milestone', 'issue-relation'],
    decides: ['issue', 'milestone', 'issue-relation'],
    consumes: ['collaboration/repository-access.query'],
  },
  notifications: {
    purpose: 'Own user notification inbox, thread subscriptions and channel delivery preferences',
    owns: ['notification', 'subscription', 'notification-preference'],
    decides: ['notification', 'subscription'],
    consumes: [
      'issues/issue-activity.integration-event',
      'discussions/discussion-activity.integration-event',
      'collaboration/repository-access.query',
      'identity/channel-binding.query',
    ],
  },
  identity: {
    purpose: 'Own account eligibility and login methods',
    owns: ['account', 'identity-binding'],
    decides: ['exchange', 'lifecycle'],
    consumes: [],
  },
}
const slug = '[a-z][a-z0-9]*(?:-[a-z0-9]+)*'
const name = '(?!(?:utils|helpers|common|misc)[.])' + slug
const root = 'src/contexts/[^/]+/'
const role = (types) => name + '[.](?:' + types + ')[.]ts'
const ui = name + '(?:[.](?:client|server))?[.]tsx?'

// Only listed peer contracts may be used. Implementations stay in their own area.
export const platform = {
  request: [],
  session: ['request'],
  authorization: ['request'],
  tenancy: ['request'],
  execution: ['request'],
  audit: ['request'],
  storage: ['request'],
}

// An area can always use its own files. List only additional technical dependencies.
export const infrastructure = {
  config: { uses: [], serverOnly: true },
  firebase: { uses: [], sdk: 'firebase|@firebase|firebase-admin|@vercel/oidc|google-auth-library' },
  redis: { uses: [], serverOnly: true, sdk: '@upstash/redis' },
  line: { uses: ['http'], sdk: '@line' },
  telegram: { uses: ['http'], sdk: 'grammy|@grammyjs' },
  http: { uses: [] },
  messaging: { uses: ['http'], serverOnly: true, sdk: '@upstash/qstash' },
  observability: { uses: [], sdk: '@opentelemetry' },
}
// Each fixed directory declares the filenames it owns. Dynamic segments stay local.
const runtimes = ['server', 'client']
const sharedAreas = ['kernel', 'primitives']
const hook = 'use-' + slug + '[.]ts'
const component = name + '[.]tsx?'
const interfaces = {
  routes: '(?:__root|[a-z0-9_$-]+(?:[.][a-z0-9_$-]+)*)[.]tsx?',
  app: ui,
  'app/styles': name + '[.]css',
  'app/i18n':
    'generated/(?:[.](?:gitignore|prettierignore)|README[.]md|messages/package[.]json|(?:messages|registry|runtime|server|messages/[a-zA-Z0-9_-]+)(?:[.]d[.]ts|[.]js))',
  components: component,
  'components/ui': '(?:' + component + '|utils[.]ts)',
  hooks: hook,
  features: slug + '/(?:' + ui + '|components/' + component + '|hooks/' + hook + ')',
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
  'src/contexts': Object.keys(contexts),
  'src/platform': Object.keys(platform),
  'src/composition': runtimes,
  'src/shared': sharedAreas,
  'src/interfaces': Object.keys(interfaces),
  'src/infrastructure': Object.keys(infrastructure),
  tests: Object.keys(suites),
}
export const guidance = new Set([
  'AGENTS.md',
  ...[
    'scripts',
    'tooling',
    'tooling/oracle-lint',
    '.github/workflows',
    'src',
    ...Object.entries(areas).flatMap(([dir, children]) => [
      dir,
      ...children.map((child) => dir + '/' + child),
    ]),
  ].map((dir) => dir + '/AGENTS.md'),
])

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
    slug +
      '-' +
      name +
      '[.](?:aggregates|entities|value-objects|policies|specifications|services|factories|repositories|events|exceptions)[.]ts',
    ['domain', 'shared'],
  ],
  application: [
    root + 'application/',
    role('command|query|handler|workflow'),
    ['application', 'domain', 'contracts', 'inbound', 'outbound', 'platform', 'shared'],
  ],
  contracts: [
    root + 'contracts/',
    role('contract|(?:command|query|projection)[.]contract|integration-event'),
    ['contracts', 'shared'],
  ],
  inbound: [root + 'ports/inbound/', role('port'), ['inbound', 'contracts', 'shared']],
  outbound: [root + 'ports/outbound/', role('port'), ['outbound', 'domain', 'contracts', 'shared']],
  inputAdapter: [
    root + 'adapters/inbound/',
    role('adapter|mapper'),
    ['inputAdapter', 'inbound', 'application', 'contracts', 'platform', 'shared'],
  ],
  outputAdapter: [
    root + 'adapters/outbound/',
    role('adapter|mapper|repository'),
    ['outputAdapter', 'outbound', 'domain', 'contracts', 'infrastructure', 'platform', 'shared'],
  ],
  infrastructure: [
    'src/infrastructure/',
    areaPaths(infrastructurePaths),
    ['infrastructure', 'platform', 'shared'],
  ],
  composition: [
    'src/composition/',
    areaPaths(
      Object.fromEntries(runtimes.map((runtime) => [runtime, name + '[.]' + runtime + '[.]ts'])),
    ),
    [
      'composition',
      'application',
      'domain',
      'contracts',
      'inbound',
      'outbound',
      'inputAdapter',
      'outputAdapter',
      'infrastructure',
      'platform',
      'shared',
    ],
  ],
  shared: ['src/shared/', '(?:' + sharedAreas.join('|') + ')/' + name + '[.]ts', ['shared']],
  interfaces: [
    'src/interfaces/',
    areaPaths(interfaces),
    ['interfaces', 'contracts', 'composition', 'platform', 'shared'],
  ],
}

// Positive grants only. All unlisted layers and packages are closed.
export const external = {
  interfaces: ['react', 'react-dom', '@tanstack/react-router', '@tanstack/react-start'],
  infrastructure: Object.values(infrastructure).flatMap((area) => area.sdk?.split('|') ?? []),
}
export const providerPattern =
  '^(?:' + [...external.infrastructure, '@google-cloud', '@tanstack/ai'].join('|') + ')(?:/|$)'
export const frameworkFiles = ['src/router.tsx', 'src/routeTree.gen.ts']
export const layerPath = (id) =>
  id === 'interfaces'
    ? '(?:src/interfaces/|' +
      frameworkFiles.map((file) => file.replaceAll('.', '[.]') + '$').join('|') +
      ')'
    : layers[id][0]
export function grants(id) {
  const targets = layers[id][2].map(layerPath)
  if (external[id])
    targets.push(
      '(?:node_modules/|node_modules/[.](?:pnpm|bun)/[^/]+/node_modules/)(?:' +
        external[id].join('|') +
        ')(?:/|$)',
    )
  return '^(?:' + targets.join('|') + ')'
}

const identifier = new RegExp('^' + slug + '$')
const interaction = new RegExp(
  '^' + slug + '/' + slug + '[.](?:query|command|projection|integration-event)$',
)
export function contractPath(ref) {
  const [provider, operation] = ref.split('/')
  return (
    'src/contexts/' +
    provider +
    '/contracts/' +
    operation +
    (operation.endsWith('.integration-event') ? '' : '.contract') +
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

const domainRoles =
  'aggregates|entities|value-objects|policies|specifications|services|factories|repositories|events|exceptions'
const domainDecisionFile = /^src\/contexts\/([^/]+)\/domain\/([^/]+)[.]policies[.]ts$/
const applicationDecisionFile = /^src\/contexts\/([^/]+)\/application\/([^/]+)[.]command[.]ts$/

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
    const [, id, decision] = applicationMatch
    return { id, decision, role: 'command' }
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
      imports.get(resolved).add(area === 'contexts' ? 'contexts/' + id : area)
    }
  }
  for (const [id, { consumes }] of Object.entries(registry)) {
    for (const ref of consumes)
      if (!imports.get(contractPath(ref))?.has('contexts/' + id))
        throw Error('Unused interaction: ' + id + ' -> ' + ref)
  }
  for (const { source } of modules) {
    if (source.startsWith('src/shared/') && (imports.get(source)?.size ?? 0) < 2)
      throw Error('Shared needs two independent consumers: ' + source)
  }
}

export function allowed(path, registry = contexts) {
  if (path === 'src/infrastructure/firebase/admin.client.ts') return false
  const [top, area, id] = path.split('/')
  if (
    top === 'src' &&
    area === 'contexts' &&
    id &&
    id !== 'AGENTS.md' &&
    !Object.hasOwn(registry, id)
  )
    return false
  if (guidance.has(path)) return true
  if (top === 'tests')
    return (
      testFiles.test(path) ||
      ['tests/contracts/architecture.test.mjs', 'tests/contracts/matrix.test.mjs'].includes(path)
    )
  if (frameworkFiles.includes(path)) return true
  if (top === 'src' && area === 'contexts') {
    const parts = path.split('/')
    if (parts.length === 4 && parts[3] === 'AGENTS.md') return true
    if (parts[3] === 'domain') {
      if (
        parts.length !== 5 ||
        !new RegExp('^' + id + '-' + name + '[.](?:' + domainRoles + ')[.]ts$').test(parts[4])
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
