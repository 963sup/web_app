// Only activated business contexts belong here. See ARCHITECTURE.md.
export const contexts = {}
const slug = '[a-z][a-z0-9]*(?:-[a-z0-9]+)*'
const name = '(?!(?:utils|helpers|common|misc)[.])' + slug
const root = 'src/contexts/[^/]+/'
const role = (types) => name + '[.](?:' + types + ')[.]ts'
const ui = name + '(?:[.](?:client|server))?[.]tsx?'

// An area can always use its own files. List only additional technical dependencies.
export const infrastructure = {
  config: { uses: [], serverOnly: true },
  firebase: { uses: [], sdk: 'firebase|@firebase' },
  redis: { uses: [], serverOnly: true, sdk: '@upstash/redis' },
  line: { uses: ['http'], sdk: '@line' },
  telegram: { uses: ['http'], sdk: 'grammy|@grammyjs' },
  http: { uses: [] },
  messaging: { uses: ['http'], serverOnly: true, sdk: '@upstash/qstash' },
  observability: { uses: [], sdk: '@opentelemetry' },
}
const infrastructurePaths = Object.entries(infrastructure)
  .map(
    ([area, { serverOnly }]) =>
      area +
      '/(?:AGENTS[.]md|' +
      name +
      '[.]' +
      (serverOnly ? 'server' : '(?:server|client)') +
      '[.]ts)',
  )
  .join('|')

// [layer prefix, filename pattern, allowed local targets]. External imports are constrained separately.
export const layers = {
  domain: [
    root + 'domain/',
    role('aggregate|entity|vo|event|service|policy|specification|factory|repository'),
    ['domain', 'shared'],
  ],
  application: [
    root + 'application/',
    role('command|query|handler|workflow'),
    ['application', 'domain', 'contracts', 'inbound', 'outbound', 'shared'],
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
    ['inputAdapter', 'inbound', 'application', 'contracts', 'shared'],
  ],
  outputAdapter: [
    root + 'adapters/outbound/',
    role('adapter|mapper|repository'),
    ['outputAdapter', 'outbound', 'domain', 'contracts', 'infrastructure', 'shared'],
  ],
  infrastructure: [
    'src/infrastructure/',
    '(?:' + infrastructurePaths + ')',
    ['infrastructure', 'shared'],
  ],
  composition: [
    'src/composition/',
    '(?:root|' + name + ')[.](?:server|client)[.]ts',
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
      'shared',
    ],
  ],
  shared: ['src/shared/', '(?:kernel|primitives)/' + name + '[.]ts', ['shared']],
  interfaces: [
    'src/interfaces/',
    '(?:routes/(?:__root|[a-z0-9_$-]+(?:[.][a-z0-9_$-]+)*)[.]tsx?|components/(?:ui/)?' +
      ui +
      '|components/ui/utils[.]ts|features/' +
      slug +
      '/' +
      ui +
      '|hooks/use-' +
      slug +
      '[.]ts|app/' +
      ui +
      '|(?:app/)?styles/' +
      name +
      '[.]css|app/i18n/generated/(?:[.](?:gitignore|prettierignore)|README[.]md|messages/package[.]json|(?:messages|registry|runtime|server|messages/[a-zA-Z0-9_-]+)(?:[.]d[.]ts|[.]js)))',
    ['interfaces', 'contracts', 'composition', 'shared'],
  ],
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

// Count direct consumers by business owner, never by number of files.
export function validateUsage(modules, registry = contexts) {
  const imports = new Map()
  for (const { source, dependencies } of modules) {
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
  if (
    /^src\/(?:(?:contexts|interfaces|infrastructure|composition|shared)\/)?AGENTS\.md$/.test(path)
  )
    return true
  if (
    /^tests\/(?:AGENTS\.md|(?:unit|integration|contracts|oracles)\/[a-z][a-z0-9-]*\.test\.(?:tsx?|mjs)|e2e\/[a-z][a-z0-9-]*\.spec\.ts)$/.test(
      path,
    )
  )
    return true
  if (path === 'src/router.tsx' || path === 'src/routeTree.gen.ts') return true
  if (top === 'src' && area === 'contexts') {
    const parts = path.split('/')
    if (['domain', 'application'].includes(parts[3]) && parts.length === 6) {
      if (!registry[id]?.owns.includes(parts[4])) return false
      parts.splice(4, 1)
      path = parts.join('/')
    }
    if (
      parts[3] === 'application' &&
      path.endsWith('.command.ts') &&
      !registry[id]?.decides.includes(parts.at(-1).split('.')[0])
    )
      return false
  }
  return Object.values(layers).some(([prefix, pattern]) =>
    new RegExp('^' + prefix + pattern + '$').test(path),
  )
}
