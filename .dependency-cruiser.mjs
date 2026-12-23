import { contexts, layers, validateRegistry } from './architecture.config.mjs'

const layerPath = (id) =>
  id === 'interfaces' ? 'src/(?:interfaces/|router[.]tsx$|routeTree[.]gen[.]ts$)' : layers[id][0]
const rule = (name, path, to) => ({ name, severity: 'error', from: { path }, to })
const match = (pattern) => '^(?:' + pattern + ')'
export function boundaries(registry = contexts) {
  validateRegistry(registry)
  return [
    {
      name: 'no-cycles',
      severity: 'error',
      from: {},
      to: { circular: true, viaOnly: { dependencyTypesNot: ['type-only'] } },
    },
    ...Object.entries(layers).map(([layer, [, , targets]]) =>
      rule(layer + '-boundary', match(layerPath(layer)), {
        path: ['domain', 'shared', 'contracts', 'inbound', 'outbound', 'application'].includes(
          layer,
        )
          ? '.*'
          : '^(?:src|tests|scripts|tooling)/',
        pathNot: match(targets.map(layerPath).join('|')),
      }),
    ),
    ...Object.entries(registry).map(([id, { dependsOn }]) =>
      rule('context-' + id, '^src/contexts/' + id + '/', {
        path: '^src/contexts/',
        pathNot:
          '^src/contexts/(?:' +
          id +
          '/' +
          dependsOn.map((target) => '|' + target + '/contracts/').join('') +
          ')',
      }),
    ),
    rule('private-context', '^src/contexts/([^/]+)/', {
      path: '^src/contexts/(?!$1/)[^/]+/(?!contracts/)',
    }),
    rule('server-sdk', '^src/(?!infrastructure/)', { path: '(?:^|/)firebase-admin(?:/|$)' }),
    rule('server-only', '^src/(?:interfaces/(?!.*[.]server[.])|router[.]|.*[.]client[.])', {
      path: '[.]server[.]|(?:^|/)firebase-admin(?:/|$)',
    }),
    rule('no-unresolved-local', '^src/', { couldNotResolve: true, path: '^(?:[.]|@/)' }),
  ]
}
export default {
  forbidden: boundaries(),
  options: {
    tsPreCompilationDeps: true,
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
  },
}
