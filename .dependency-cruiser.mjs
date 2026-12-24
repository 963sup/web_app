import {
  contexts,
  contractPath,
  grants,
  infrastructure,
  layerPath,
  layers,
  platform,
  validateRegistry,
} from './architecture.config.mjs'

const packagePath = (pattern) => '(?:^|^node_modules/|/node_modules/)(?:' + pattern + ')(?:/|$)'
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
    ...Object.keys(layers).map((layer) =>
      rule(layer + '-boundary', match(layerPath(layer)), { pathNot: grants(layer) }),
    ),
    ...Object.entries(registry).map(([id, { consumes }]) =>
      rule('context-' + id, '^src/modules/' + id + '/', {
        path: '^src/modules/',
        pathNot:
          '^src/modules/(?:' +
          id +
          '/' +
          consumes
            .map(
              (ref) =>
                '|' + contractPath(ref).slice('src/modules/'.length).replaceAll('.', '[.]') + '$',
            )
            .join('') +
          ')',
      }),
    ),
    ...Object.entries(platform).map(([area, peers]) =>
      rule('platform-' + area, '^src/platform/' + area + '/', {
        path: '^src/platform/',
        pathNot:
          '^src/platform/(?:' +
          area +
          '/' +
          peers.map((peer) => '|' + peer + '/[^/]+[.]contract[.]ts$').join('') +
          ')',
      }),
    ),
    rule('platform-contract', '^src/platform/.*[.]contract[.]ts$', {
      path: '^src/platform/.*[.](?:port|server)[.]ts$',
    }),
    rule('platform-port', '^src/platform/.*[.]port[.]ts$', {
      path: '^src/platform/.*[.]server[.]ts$',
    }),
    rule('platform-public', '^src/(?:modules/|interfaces/(?!app/server/)|router[.]|routeTree[.])', {
      path: '^src/platform/',
      pathNot: '[.]contract[.]ts$',
    }),
    rule('platform-data-only', '^src/', {
      path: '^src/platform/.*[.]contract[.]ts$',
      dependencyTypesNot: ['type-only'],
    }),
    rule('internal-request', '^src/interfaces/(?!app/server/)', {
      path: '^src/interfaces/app/server/request[.]server[.]ts$',
    }),
    rule('platform-port-only', '^src/infrastructure/', {
      path: '^src/platform/',
      pathNot: '[.]port[.]ts$',
    }),
    rule('platform-port-type', '^src/infrastructure/', {
      path: '^src/platform/.*[.]port[.]ts$',
      dependencyTypesNot: ['type-only'],
    }),
    rule('client-wiring', '^src/interfaces/app/[^/]+[.]client[.]ts$', {
      path: '^src/(?:interfaces/app/server/|modules/|platform/|infrastructure/.*[.]server[.])',
    }),
    rule('server-wiring', '^src/interfaces/app/server/', {
      path: '^src/(?:interfaces/app/[^/]+[.]client[.]ts$|infrastructure/.*[.]client[.])',
    }),
    rule('primitive-isolation', '^src/shared/primitives/', { path: '^src/shared/kernel/' }),
    rule('ui-isolation', '^src/interfaces/components/ui/', {
      path: '^src/interfaces/(?!components/ui/)',
    }),
    rule('route-direction', '^src/interfaces/(?!routes/)', {
      path: '^src/(?:interfaces/routes/|router[.]tsx|routeTree[.]gen[.]ts)',
    }),
    rule('test-suite-isolation', '^tests/([^/]+)/', { path: '^tests/(?!$1/)' }),
    rule('no-module-tests-in-prod', '^src/(?!modules/[^/]+/tests/)', {
      path: '^src/modules/[^/]+/tests/',
    }),
    rule('e2e-public-surface', '^tests/e2e/', {
      path: '^src/(?:modules|platform|infrastructure|interfaces/app/server)/',
    }),
    rule('shared-reach', '^src/shared/', { reachable: true, path: '^src/(?!shared/)' }),
    rule('client-reach', '^src/(?:interfaces/.*[.]client[.]|modules/[^/]+/presentation/)', {
      reachable: true,
      path: '[.]server[.]',
    }),
    rule(
      'contract-owner',
      '^src/modules/([^/]+)/(?:ports/[^/]+[.]ports[.]ts$|application/[^/]+[.]dtos[.]ts$|domain/[^/]+[.]events[.]ts$)',
      { path: '^src/modules/(?!$1/)' },
    ),
    rule('presentation-only', '^src/interfaces/(?:components|hooks)/', {
      path: '^src/(?:modules|platform|infrastructure|interfaces/(?:routes|app/server)/|interfaces/app/[^/]+[.]client[.]ts$)',
    }),
    rule(
      'thin-client',
      '^src/interfaces/(?!routes/|app/server/|app/[^/]+[.]client[.]ts$|.*[.]server[.])',
      {
        path: '^src/interfaces/app/(?:server/|[^/]+[.]client[.]ts$)',
      },
    ),
    rule('no-raw-services', '^src/interfaces/(?!app/server/)', {
      path: '^src/interfaces/app/server/root[.]server[.]ts$',
    }),
    rule('ui-contract', '^src/(?:interfaces/(?!app/server/)|modules/[^/]+/presentation/)', {
      path: '^src/modules/[^/]+/domain/.*[.]events[.]ts$',
    }),
    rule('routes-only-modules', '^src/interfaces/(?!routes/|app/server/)', {
      path: '^src/modules/',
    }),
    rule('routes-only-presentation-reach', '^src/interfaces/(?!routes/)', {
      reachable: true,
      path: '^src/modules/[^/]+/presentation/',
    }),
    rule('presentation-isolation', '^src/modules/([^/]+)/presentation/', {
      path: '^src/modules/(?!$1/)',
    }),
    rule('private-context', '^src/modules/([^/]+)/', {
      path: '^src/modules/(?!$1/)[^/]+/(?!ports/[^/]+[.]ports[.]ts$|domain/[^/]+[.]events[.]ts$)',
    }),
    rule('domain-value-objects', '^src/modules/[^/]+/domain/.*[.]value-objects[.]ts$', {
      path: '^src/modules/[^/]+/domain/.*[.](?:aggregates|entities|policies|specifications|services|factories|repositories|events)[.]ts$',
    }),
    rule('domain-exceptions', '^src/modules/[^/]+/domain/.*[.]exceptions[.]ts$', {
      path: '^src/modules/[^/]+/domain/.*[.](?!exceptions[.]ts$)[^/]+[.]ts$',
    }),
    rule('domain-repositories-type-only', '^src/modules/[^/]+/domain/.*[.]repositories[.]ts$', {
      dependencyTypesNot: ['type-only'],
    }),
    rule('domain-events', '^src/modules/[^/]+/domain/.*[.]events[.]ts$', {
      path: '^src/modules/[^/]+/domain/.*[.](?:policies|specifications|services|factories|repositories)[.]ts$',
    }),
    rule('presentation-schemas', '^src/modules/[^/]+/presentation/.*[.]schemas[.]ts$', {
      path: '^src/modules/[^/]+/presentation/.*[.](?:components[.]tsx|(?:hooks|query-options)[.]ts)$',
    }),
    rule('presentation-query-options', '^src/modules/[^/]+/presentation/.*[.]query-options[.]ts$', {
      path: '^src/modules/[^/]+/presentation/.*[.](?:components[.]tsx|hooks[.]ts)$',
    }),
    rule('presentation-hooks', '^src/modules/[^/]+/presentation/.*[.]hooks[.]ts$', {
      path: '^src/modules/[^/]+/presentation/.*[.]components[.]tsx$',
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
      path: '(?:^|/)(?:firebase-admin|@vercel/oidc|google-auth-library)(?:/|$)',
    }),
    rule(
      'server-only',
      '^src/(?:interfaces/(?!.*[.]server[.])|modules/[^/]+/presentation/|router[.]|.*[.]client[.])',
      {
        path: '[.]server[.]|(?:^|/)(?:firebase-admin|@vercel/oidc|google-auth-library)(?:/|$)',
      },
    ),
    rule('no-unresolved', '^src/', { couldNotResolve: true }),
  ]
}
export default {
  forbidden: boundaries(),
  options: {
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'node', 'default'],
    },
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
  },
}
