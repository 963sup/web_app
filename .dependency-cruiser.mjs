import {
  contexts,
  grants,
  infrastructure,
  layerPath,
  layers,
  platform,
  trustedServerPattern,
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
          '^src/modules/(?:' + id + '/|(?:' + consumes.join('|') + ')/(?:contracts|policy)[.]ts$)',
      }),
    ),
    rule('module-contract-types', '^src/modules/([^/]+)/', {
      path: '^src/modules/(?!$1/)[^/]+/contracts[.]ts$',
      dependencyTypesNot: ['type-only'],
    }),
    rule('contracts-surface', '^src/modules/[^/]+/contracts[.]ts$', {
      pathNot:
        '^src/modules/[^/]+/(?:ports/[^/]+[.]ports|domain/[^/]+[.]events|application/[^/]+[.]dtos)[.]ts$',
    }),
    rule('module-internals', '^src/modules/[^/]+/[^/]+/', {
      path: '^src/modules/[^/]+/(?:ui|server)[.]ts$',
    }),
    rule('server-entry', '^src/(?!interfaces/' + trustedServerPattern + '$)', {
      path: '^src/modules/[^/]+/server[.]ts$',
    }),
    rule('ui-entry', '^src/(?!interfaces/routes/)', { path: '^src/modules/[^/]+/ui[.]ts$' }),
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
    rule(
      'outbox-writers',
      '^src/interfaces/(?!web/(?:notifications|actions|activity)[.]server[.]ts$)',
      { path: '^src/infrastructure/firebase/outbox[.]server[.]ts$' },
    ),
    rule('ai-isolation', '^src/interfaces/web/ai[.]server[.]ts$', {
      pathNot: '^src/infrastructure/(?:ai/chat|firebase/ai-usage)[.]server[.]ts$',
    }),
    rule('workspace-dispatch', '^src/interfaces/web/workspace[.]server[.]ts$', {
      path: '^src/(?:modules/|interfaces/web/(?!workspace-))',
    }),
    rule('audit-pure', '^src/interfaces/web/governance-audit[.]server[.]ts$', {
      path: '^src/interfaces/.*[.]server[.]ts$',
    }),
    rule(
      'firebase-runtime-scope',
      '^src/(?!interfaces/(?:web/(?:ai|provider|notifications|identity|governance|operations|workspace|activity|actions)|messaging/bot(?:-account)?)[.]server[.]ts$|modules/identity/infrastructure/identity-store[.]di[.]ts$|infrastructure/firebase/)',
      {
        path: '^src/infrastructure/firebase/runtime[.]server[.]ts$',
      },
    ),
    rule('web-provider-scope', '^src/interfaces/web/provider[.]server[.]ts$', {
      path: '^src/',
      pathNot:
        '^src/infrastructure/(?:firebase/runtime|config/identity|line/identity|telegram/identity)[.]server[.]ts$',
    }),
    rule('web-notification-scope', '^src/interfaces/web/notifications[.]server[.]ts$', {
      path: '^src/',
      pathNot:
        '^(?:src/interfaces/web/(?:activity|actions)[.]server[.]ts|src/modules/notifications/server[.]ts|src/platform/execution/outbox[.]server[.]ts|src/infrastructure/firebase/(?:runtime|outbox)[.]server[.]ts|src/infrastructure/observability/logging[.]server[.]ts)$',
    }),
    rule(
      'platform-public',
      '^src/(?:modules/|interfaces/(?!' + trustedServerPattern + '$)|router[.]|routeTree[.])',
      {
        path: '^src/platform/',
        pathNot: '[.]contract[.]ts$',
      },
    ),
    rule('platform-data-only', '^src/', {
      path: '^src/platform/.*[.]contract[.]ts$',
      dependencyTypesNot: ['type-only'],
    }),
    rule('platform-port-only', '^src/infrastructure/', {
      path: '^src/platform/',
      pathNot: '[.]port[.]ts$',
    }),
    rule('platform-port-type', '^src/infrastructure/', {
      path: '^src/platform/.*[.]port[.]ts$',
      dependencyTypesNot: ['type-only'],
    }),
    rule(
      'client-wiring',
      '^src/interfaces/(?:web|line/mini-app|telegram/mini-app)/[^/]+[.]client[.]ts$',
      {
        path: '^src/(?:interfaces/.*[.]server[.]ts$|modules/|platform/|infrastructure/.*[.]server[.])',
      },
    ),
    rule('server-wiring', '^src/interfaces/' + trustedServerPattern + '$', {
      path: '^src/(?:interfaces/.*[.]client[.]ts$|infrastructure/.*[.]client[.])',
    }),
    rule('messaging-parser-pure', '^src/interfaces/messaging/bot-command[.]server[.]ts$', {
      path: '.',
    }),
    rule('primitive-isolation', '^src/shared/primitives/', { path: '^src/shared/kernel/' }),
    rule('route-direction', '^src/interfaces/(?!routes/)', {
      path: '^src/(?:interfaces/routes/|router[.]tsx|routeTree[.]gen[.]ts)',
    }),
    rule('test-suite-isolation', '^tests/([^/]+)/', { path: '^tests/(?!$1/)' }),
    rule('no-module-tests-in-prod', '^src/(?!modules/[^/]+/tests/)', {
      path: '^src/modules/[^/]+/tests/',
    }),
    rule('e2e-public-surface', '^tests/e2e/', {
      path:
        '^src/(?:(?:modules|platform|infrastructure)/|interfaces/' + trustedServerPattern + '$)',
    }),
    rule('shared-reach', '^src/shared/', { reachable: true, path: '^src/(?!shared/)' }),
    rule('client-reach', '^src/(?:interfaces/.*[.]client[.]|modules/[^/]+/presentation/)', {
      reachable: true,
      path: '[.]server[.]',
    }),
    rule(
      'contract-owner',
      '^src/modules/([^/]+)/(?:contracts[.]ts$|ports/[^/]+[.]ports[.]ts$|application/[^/]+[.]dtos[.]ts$|domain/[^/]+[.]events[.]ts$)',
      { path: '^src/modules/(?!$1/)' },
    ),
    rule('presentation-only', '^src/interfaces/routes/-', {
      path:
        '^src/(?:modules|platform|infrastructure|interfaces/(?:routes/(?!-)|' +
        trustedServerPattern +
        '$)|interfaces/.*[.]client[.]ts$)',
    }),
    rule(
      'ui-contract',
      '^src/(?:interfaces/(?!' + trustedServerPattern + '$)|modules/[^/]+/presentation/)',
      {
        path: '^src/modules/[^/]+/domain/.*[.]events[.]ts$',
      },
    ),
    rule(
      'routes-only-modules',
      '^src/interfaces/(?!routes/(?!-)|web/workspace-contract[.]ts$|' + trustedServerPattern + '$)',
      {
        path: '^src/modules/',
      },
    ),
    rule('routes-only-presentation-reach', '^src/interfaces/(?!routes/(?!-))', {
      reachable: true,
      path: '^src/modules/[^/]+/presentation/',
    }),
    rule('query-command-isolation', '^src/modules/[^/]+/application/.*[.]queries[.]ts$', {
      path: '^src/modules/[^/]+/application/.*[.]commands[.]ts$',
    }),
    rule('presentation-isolation', '^src/modules/([^/]+)/presentation/', {
      path: '^src/modules/(?!$1/)',
    }),
    rule('private-context', '^src/modules/([^/]+)/', {
      path: '^src/modules/(?!$1/)[^/]+/(?!(?:contracts|policy)[.]ts$)',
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
