import {
  contexts,
  contractPath,
  infrastructure,
  layers,
  validateRegistry,
} from './architecture.config.mjs'

const packagePath = (pattern) => '(?:^|^node_modules/|/node_modules/)(?:' + pattern + ')(?:/|$)'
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
    ...Object.entries(infrastructure).flatMap(([area, { uses, sdk }]) => {
      const prefix = 'src/infrastructure/' + area + '/'
      const rules = [
        rule('infrastructure-' + area, '^' + prefix, {
          path: '^src/infrastructure/',
          pathNot: '^src/infrastructure/(?:' + [area, ...uses].join('|') + ')/',
        }),
      ]
      if (sdk)
        rules.push(
          rule('sdk-' + area, '^src/(?!infrastructure/' + area + '/)', {
            path: packagePath(sdk),
          }),
        )
      return rules
    }),
    rule('bot-server-only', '^src/infrastructure/.*[.]client[.]ts$', {
      path: packagePath('@line/bot-sdk|grammy|@grammyjs'),
    }),
    rule('liff-client-only', '^src/infrastructure/.*[.]server[.]ts$', {
      path: packagePath('@line/liff|@line/liff-mock'),
    }),
    rule('infrastructure-runtime', '^src/infrastructure/.*[.]server[.]ts$', {
      path: '[.]client[.]ts$',
    }),
    rule('server-sdk', '^src/(?!infrastructure/firebase/.*[.]server[.]ts$)', {
      path: '(?:^|/)firebase-admin(?:/|$)',
    }),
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
