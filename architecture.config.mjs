// Only activated business contexts belong here. See ARCHITECTURE.md.
export const contexts = {}
const slug = '[a-z][a-z0-9]*(?:-[a-z0-9]+)*'
const name = '(?!(?:utils|helpers|common|misc)[.])' + slug
const root = 'src/contexts/[^/]+/'
const role = (types) => name + '[.](?:' + types + ')[.]ts'
const ui = name + '(?:[.](?:client|server))?[.]tsx?'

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
  contracts: [root + 'contracts/', role('contract|integration-event'), ['contracts', 'shared']],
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
    '(?:(?:config|firebase|redis|line|telegram|http|messaging|observability)/' +
      name +
      '|config|firebase|logging)[.](?:server|client)[.]ts',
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
    ['interfaces', 'contracts', 'inbound', 'composition', 'shared'],
  ],
}

export function validateRegistry(registry) {
  const owners = new Set()
  for (const [id, entry] of Object.entries(registry)) {
    if (
      !new RegExp('^' + slug + '$').test(id) ||
      !entry?.purpose?.trim() ||
      !Array.isArray(entry.owns) ||
      !entry.owns.length ||
      !Array.isArray(entry.dependsOn)
    )
      throw Error('Invalid context: ' + id)
    for (const fact of entry.owns) {
      if (typeof fact !== 'string' || !new RegExp('^' + slug + '$').test(fact) || owners.has(fact))
        throw Error('Invalid or duplicate ownership: ' + fact)
      owners.add(fact)
    }
    for (const target of entry.dependsOn)
      if (typeof target !== 'string' || target === id || !Object.hasOwn(registry, target))
        throw Error('Invalid dependency: ' + id + ' -> ' + target)
  }
}

export function allowed(path, registry = contexts) {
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
  return Object.values(layers).some(([prefix, pattern]) =>
    new RegExp('^' + prefix + pattern + '$').test(path),
  )
}
