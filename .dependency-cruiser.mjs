import { contexts, contractPath, layers, validateRegistry } from './architecture.config.mjs'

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
    ...Object.entries(registry).map(([id, { consumes }]) =>
      rule('context-' + id, '^src/contexts/' + id + '/', {
        path: '^src/contexts/',
        pathNot:
          '^src/contexts/(?:' +
          id +
          '/' +
          consumes
            .map(
              (ref) =>
                '|' + contractPath(ref).slice('src/contexts/'.length).replaceAll('.', '[.]') + '$',
            )
            .join('') +
          ')',
      }),
    ),
    rule('feature-isolation', '^src/interfaces/features/([^/]+)/', {
      path: '^src/interfaces/features/(?!$1/)',
    }),
    rule('presentation-only', '^src/interfaces/(?:components|hooks)/', {
      path: '^src/(?:contexts|composition|interfaces/(?:features|routes))/',
    }),
    rule('thin-client', '^src/interfaces/(?!.*[.]server[.])', { path: '^src/composition/' }),
    rule('no-raw-services', '^src/interfaces/', { path: '^src/composition/root[.]server[.]ts$' }),
    rule('ui-contract', '^src/interfaces/', {
      path: '^src/contexts/[^/]+/contracts/.*[.]integration-event[.]ts$',
    }),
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
