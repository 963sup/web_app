import { pathToFileURL } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import {
  allowed,
  compositionRouteRule,
  contexts,
  draftContexts,
  guidance,
  routeUiRule,
  shadcnControlRule,
  suites,
  validateCollectionAccess,
  validateRegistry,
  validateUsage,
} from '../../architecture.config.mjs'
import config, { boundaries } from '../../.dependency-cruiser.mjs'

const registry = {
  orders: {
    purpose: 'Place orders',
    owns: ['order'],
    decides: ['place'],
    consumes: ['catalog/item.ports', 'catalog/price-changed.events'],
  },
  catalog: { purpose: 'List products', owns: ['product'], decides: ['publish'], consumes: [] },
}
await test('each governed area has local guidance', () => {
  for (const path of guidance) {
    if (/^(src|tests)\//.test(path)) assert.ok(allowed(path), path)
    assert.ok(readFileSync(path, 'utf8').trim(), path)
  }
})

await test('retired app paths are rejected', () => {
  assert.ok(guidance.has('src/interfaces/AGENTS.md'))
  for (const path of [
    'src/interfaces/app/AGENTS.md',
    'src/interfaces/app/server/AGENTS.md',
    'src/interfaces/app/server/root.server.ts',
    'src/interfaces/app/bootstrap.client.ts',
  ]) {
    assert.equal(guidance.has(path), false, path)
    assert.equal(allowed(path), false, path)
  }
})

await test('suite directories match the CI commands', () => {
  const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'))
  for (const [dir, runner] of Object.entries(suites)) {
    if (runner === 'playwright') {
      assert.match(readFileSync('playwright.config.ts', 'utf8'), /testDir: ['"]tests\/e2e['"]/)
      continue
    }
    const command = runner === 'vitest' ? scripts.test : scripts['test:integration']
    assert.ok(command.split(' ').includes('tests/' + dir), dir)
  }
})
await test('a decision has one policy owner and one implementation per role', () => {
  const map = {
    sales: { purpose: 'Sell', owns: ['order'], decides: ['place'], consumes: [] },
    billing: { purpose: 'Bill', owns: ['invoice'], decides: ['refund'], consumes: [] },
  }
  assert.equal(allowed('src/modules/sales/domain/sales-refund.policies.ts', map), false)
  assert.equal(allowed('src/modules/billing/domain/billing-refund.policies.ts', map), true)
  const files = [
    'billing/domain/billing-refund.policies',
    'billing/application/billing-refund.commands',
    'sales/domain/sales-refund.policies',
  ].map((path) => ({ source: 'src/modules/' + path + '.ts', dependencies: [] }))
  assert.doesNotThrow(() => validateUsage(files.slice(0, 2), map))
  assert.throws(() => validateUsage(files, map), /Duplicate decision/)
})
await test('paths and ownership fail closed', () => {
  validateRegistry(registry)
  for (const path of [
    'src/modules/orders/application/order/orders-place.commands.ts',
    'src/modules/orders/domain/order/orders-order-id.value-objects.ts',
    'src/modules/orders/application/product/orders-place.commands.ts',
    'src/modules/orders/application/orders-publish.commands.ts',
    'src/modules/orders/application/place.commands.ts',
    'src/modules/orders/application/catalog-place.commands.ts',
    'src/modules/orders/application/orders-place.command.ts',
    'src/modules/orders/ports/inbound/order.port.ts',
    'src/modules/orders/ports/outbound/order.port.ts',
    'src/modules/orders/adapters/inbound/orders-form.inbound.ts',
    'src/modules/orders/adapters/outbound/orders-store.outbound.ts',
    'src/modules/orders/adapters/store.outbound.ts',
    'src/modules/orders/presentation/order.components.tsx',
    'src/modules/orders/presentation/catalog-order.components.tsx',
    'src/modules/orders/presentation/orders-order.components.ts',
    'src/modules/orders/presentation/orders-order.hooks.tsx',
    'src/modules/orders/infrastructure/store.di.ts',
    'src/modules/orders/infrastructure/catalog-store.di.ts',
    'src/modules/orders/tests/order.unit.test.ts',
    'src/modules/orders/tests/catalog-order.unit.test.ts',
    'src/modules/orders/contracts/order.contract.ts',
    'src/modules/orders/domain/order/nested/orders-id.value-objects.ts',
    'src/modules/orders/domain/order.aggregates.ts',
    'src/modules/orders/domain/catalog-order.aggregates.ts',
    'src/modules/orders/domain/orders-order.aggregate.ts',
    'src/modules/orders/domain/orders-order-id.vo.ts',
    'src/infrastructure/firebase.server.ts',
    'src/infrastructure/other/client.server.ts',
    'src/infrastructure/redis/cache.client.ts',
    'src/infrastructure/config/env.client.ts',
    'src/infrastructure/firebase/admin.client.ts',
    'src/infrastructure/firebase/nested/store.server.ts',
    'src/infrastructure/line/bot.ts',
    'src/composition/server/root.server.ts',
    'src/composition/client/identity.client.ts',
    'src/interfaces/app/server/admin.client.ts',
    'src/interfaces/app/styles/other.css',
    'src/interfaces/routes/-ui/data.server.ts',
    'src/interfaces/routes/-ui/button.tsx',
    'src/interfaces/components/shell.tsx',
    'src/interfaces/hooks/use-items.ts',
    'src/interfaces/components/ui/button.tsx',
    'src/interfaces/shadcn/nested/button.tsx',
    'src/shared/helpers/date.ts',
    'tests/contracts/missing.test.mjs',
    'tests/e2e/home.test.ts',
    'tests/oracles/tmp/AGENTS.md',
    'src/interfaces/features/cart/view.tsx',
    'src/interfaces/features/cart/components/row.tsx',
    'src/interfaces/features/cart/hooks/use-items.ts',
    'tests/unit/cart/internal/items.test.ts',
    'src/platform/utils/helper.server.ts',
    'src/platform/session/store.ts',
    'src/platform/request/principal.client.ts',
    'src/platform/unknown/value.contract.ts',
    'src/utils/helper.ts',
    'src/services/user.ts',
    'src/modules/unknown/domain/unknown-user.entities.ts',
    'src/modules/orders/domain/foo.ts',
    'src/modules/orders/domain/orders-utils.entities.ts',
    'src/modules/orders/ports/order.port.ts',
    'src/interfaces/i18n/generated/backdoor.ts',
    'tests/unit/test.ts',
  ]) {
    assert.equal(allowed(path, registry), false, path)
  }
  for (const path of [
    'src/modules/orders/domain/orders-order.aggregates.ts',
    'src/modules/orders/domain/orders-line.entities.ts',
    'src/modules/orders/domain/orders-order-id.value-objects.ts',
    'src/modules/orders/domain/orders-place.policies.ts',
    'src/modules/orders/domain/orders-eligible.specifications.ts',
    'src/modules/orders/domain/orders-pricing.services.ts',
    'src/modules/orders/domain/orders-order.factories.ts',
    'src/modules/orders/domain/orders-order.repositories.ts',
    'src/modules/orders/domain/orders-placed.events.ts',
    'src/modules/orders/domain/orders-order.exceptions.ts',
    'src/modules/orders/application/orders-place.commands.ts',
    'src/modules/orders/application/orders-summary.queries.ts',
    'src/modules/orders/application/orders-checkout.sagas.ts',
    'src/modules/orders/application/orders-placed.event-handlers.ts',
    'src/modules/orders/application/orders-summary.dtos.ts',
    'src/modules/orders/application/orders-summary.mappers.ts',
    'src/modules/orders/application/orders-checkout.services.ts',
    'src/modules/orders/ports/orders-store.ports.ts',
    'src/modules/orders/application/orders-input.validators.ts',
    'src/modules/orders/adapters/orders-form.inbound.ts',
    'src/modules/orders/adapters/orders-store.outbound.ts',
    'src/modules/orders/presentation/orders-card.components.tsx',
    'src/modules/orders/presentation/orders-card.hooks.ts',
    'src/modules/orders/presentation/orders-card.query-options.ts',
    'src/modules/orders/presentation/orders-card.schemas.ts',
    'src/modules/orders/infrastructure/orders-settings.config.ts',
    'src/modules/orders/infrastructure/orders-store.di.ts',
    'src/modules/orders/infrastructure/orders-init.migrations.ts',
    'src/modules/orders/tests/orders-order.unit.test.ts',
    'src/modules/orders/tests/orders-order.integration.test.ts',
    'src/modules/orders/tests/orders-order.contract.test.ts',
    'src/infrastructure/line/liff.client.ts',
    'src/infrastructure/telegram/bot.server.ts',
    'src/interfaces/line/webhook/orders.server.ts',
    'src/interfaces/web/bootstrap.client.ts',
    'tests/oracles/order.test.ts',
    'tests/e2e/cart/checkout.spec.ts',
    'tests/unit/orders/place.test.ts',
    'src/modules/orders/AGENTS.md',
    'src/interfaces/routes/-shell.tsx',
    'src/interfaces/shadcn/button.tsx',
    'src/interfaces/shadcn/utils.ts',
    'src/interfaces/routes/-use-items.ts',
    'src/platform/request/context.contract.ts',
    'src/platform/session/store.port.ts',
    'src/platform/authorization/gate.server.ts',
    'src/platform/audit/sink.contract.ts',
    'src/platform/audit/sink.port.ts',
    'src/platform/audit/record.server.ts',
    'src/interfaces/routes/$id.tsx',
  ]) {
    assert.equal(allowed(path, registry), true, path)
  }
  for (const change of [
    { owns: ['product'] },
    { consumes: ['missing/item.ports'] },
    { consumes: ['orders/item.ports'] },
    { consumes: ['catalog/item.dtos'] },
    { consumes: ['catalog/*'] },
    { decides: ['publish'] },
    { consumes: ['catalog/item.ports', 'catalog/item.ports'] },
    { dependsOn: ['orders'] },
    { purpose: '' },
  ]) {
    assert.throws(() =>
      validateRegistry({ ...registry, orders: { ...registry.orders, ...change } }),
    )
  }
})

await test('context cycles and unused permissions fail even when files are acyclic', () => {
  assert.throws(
    () =>
      validateRegistry({
        ...registry,
        catalog: { ...registry.catalog, consumes: ['orders/place.ports'] },
      }),
    /cycle/,
  )
  assert.throws(() => validateUsage([], registry), /Unused/)
  const edge = (source) => ({ source, dependencies: [{ resolved: 'src/shared/kernel/key.ts' }] })
  const first = edge('src/modules/orders/domain/orders-order.entities.ts')
  assert.throws(
    () =>
      validateUsage(
        [
          { source: 'src/shared/kernel/key.ts', dependencies: [] },
          first,
          edge('src/modules/orders/application/orders-place.commands.ts'),
        ],
        {},
      ),
    /Shared/,
  )
  assert.doesNotThrow(() =>
    validateUsage(
      [
        { source: 'src/shared/kernel/key.ts', dependencies: [] },
        first,
        edge('src/modules/catalog/domain/catalog-item.entities.ts'),
      ],
      {},
    ),
  )
})

await test('real dependency graph rejects forbidden edges and accepts declared contracts', (t) => {
  const graphRegistry = {
    automation: {
      purpose: 'Workflow execution',
      owns: ['workflow'],
      decides: ['workflow'],
      consumes: [],
    },
    organization: {
      purpose: 'Organization access',
      owns: ['access'],
      decides: ['access'],
      consumes: [],
    },
    project: { purpose: 'Project listings', owns: ['project'], decides: ['project'], consumes: [] },
    achievements: {
      purpose: 'Achievement grants',
      owns: ['grant'],
      decides: ['grant'],
      consumes: [],
    },
    ...registry,
    issues: { purpose: 'Issue operations', owns: ['issue'], decides: ['issue'], consumes: [] },
    collaboration: {
      purpose: 'Repository access',
      owns: ['repository'],
      decides: ['repository'],
      consumes: [],
    },
  }
  const cwd = mkdtempSync(join(tmpdir(), 'web-architecture-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  copyFileSync('tsconfig.json', join(cwd, 'tsconfig.json'))
  writeFileSync(
    join(cwd, 'rules.mjs'),
    'export default ' + JSON.stringify({ ...config, forbidden: boundaries(graphRegistry) }),
  )
  const domain = 'modules/orders/domain/orders-order.aggregates'
  const domainVo = 'modules/orders/domain/orders-order-id.value-objects'
  const domainErr = 'modules/orders/domain/orders-order.exceptions'
  const domainErrBad = 'modules/orders/domain/orders-invalid.exceptions'
  const domainRepo = 'modules/orders/domain/orders-order.repositories'
  const domainEvent = 'modules/orders/domain/orders-placed.events'
  const domainPolicy = 'modules/orders/domain/orders-place.policies'
  const command = 'modules/orders/application/orders-place.commands'
  const port = 'modules/orders/ports/orders-store.ports'
  const inboundAdapter = 'modules/orders/adapters/orders-form.inbound'
  const adapter = 'modules/orders/adapters/orders-store.outbound'
  const uiComp = 'modules/orders/presentation/orders-card.components'
  const uiHook = 'modules/orders/presentation/orders-card.hooks'
  const uiQuery = 'modules/orders/presentation/orders-card.query-options'
  const uiSchema = 'modules/orders/presentation/orders-card.schemas'
  const uiSchemaBad = 'modules/orders/presentation/orders-bad.schemas'
  const uiQueryBad = 'modules/orders/presentation/orders-bad.query-options'
  const uiHookBad = 'modules/orders/presentation/orders-bad.hooks'
  const moduleDi = 'modules/orders/infrastructure/orders-store.di'
  const moduleTest = 'modules/orders/tests/orders-order.unit.test'
  const contract = 'modules/catalog/ports/catalog-item.ports'
  const reverse = 'modules/orders/application/orders-order.dtos'
  const target = 'modules/catalog/domain/catalog-item.entities'
  const context = 'platform/request/context.contract'
  const gate = 'platform/authorization/gate.server'
  const store = 'platform/session/store.port'
  const edges = [
    ['modules/orders/application/orders-list.queries', command, 'query-command-isolation'],
    ['modules/orders/application/orders-list.queries', contract, null],
    ['interfaces/messaging/bot.server', 'interfaces/web/workspace-access.server', null],
    [
      'interfaces/messaging/bot.server',
      'modules/collaboration/adapters/collaboration-catalog.outbound',
      'server-scope-bot',
    ],
    [domain, context, 'domain-boundary'],
    [reverse, context, 'dtos-boundary'],
    [command, context, null],
    ['interfaces/web/leak', context, 'platform-data-only'],
    ['interfaces/web/guard.server', 'interfaces/line/webhook/access.server', null],
    ['interfaces/line/webhook/access.server', 'interfaces/line/webhook/request.server', null],
    ['interfaces/line/webhook/bot.server', 'interfaces/messaging/bot-command.server', null],
    [
      'interfaces/messaging/bot-command.server',
      'interfaces/web/http.server',
      'messaging-parser-pure',
    ],
    ['interfaces/web/provider.server', 'infrastructure/firebase/runtime.server', null],
    [
      'interfaces/web/provider.server',
      'modules/orders/domain/orders-order.entities',
      'web-provider-scope',
    ],
    ['interfaces/web/actions.server', 'infrastructure/firebase/runtime.server', null],
    [
      'interfaces/web/actions.server',
      'modules/orders/domain/orders-order.entities',
      'server-scope-actions',
    ],
    ['interfaces/web/notifications.server', 'interfaces/web/actions.server', null],
    ['interfaces/web/notifications.server', 'infrastructure/firebase/runtime.server', null],
    ['interfaces/web/notifications.server', 'infrastructure/firebase/outbox.server', null],
    [
      'interfaces/web/workspace.server',
      'modules/automation/application/automation-workflow.services',
      'server-scope-workspace',
    ],
    [
      'interfaces/web/workspace.server',
      'interfaces/web/notifications.server',
      'server-scope-workspace',
    ],
    ['interfaces/web/workspace.server', 'interfaces/web/actions.server', 'server-scope-workspace'],
    [
      'interfaces/web/workspace-tracking.server',
      'modules/automation/application/automation-workflow.services',
      null,
    ],
    ['interfaces/web/workspace-tracking.server', 'interfaces/web/notifications.server', null],
    [
      'interfaces/web/workspace-tracking.server',
      'infrastructure/firebase/outbox.server',
      'server-scope-workspace-tracking',
    ],
    ['interfaces/messaging/bot.server', 'interfaces/web/notifications.server', null],
    [
      'interfaces/messaging/bot.server',
      'infrastructure/firebase/outbox.server',
      'server-scope-bot',
    ],
    [
      'interfaces/web/notifications.server',
      'modules/orders/domain/orders-order.entities',
      'web-notification-scope',
    ],
    [
      'interfaces/web/identity.server',
      'modules/orders/domain/orders-order.entities',
      'server-scope-identity',
    ],
    [
      'interfaces/web/session.server',
      'infrastructure/firebase/runtime.server',
      'firebase-runtime-scope',
    ],
    [
      'interfaces/web/governance.server',
      'modules/orders/domain/orders-order.entities',
      'server-scope-governance',
    ],
    ['interfaces/web/governance.server', 'interfaces/web/governance-audit.server', null],
    [
      'interfaces/web/governance-audit.server',
      'interfaces/web/session.server',
      'server-scope-governance-audit',
    ],
    [
      'interfaces/web/workspace-resources.server',
      'modules/collaboration/application/collaboration-repository.commands',
      null,
    ],
    [
      'interfaces/web/workspace.server',
      'modules/collaboration/application/collaboration-repository.commands',
      'server-scope-workspace',
    ],
    [
      'interfaces/web/workspace-resources.server',
      'modules/collaboration/application/collaboration-repository.queries',
      null,
    ],
    ['interfaces/web/workspace.server', 'interfaces/web/workspace-context.server', null],
    ['interfaces/web/workspace-context.server', 'platform/authorization/gate.server', null],
    [
      'interfaces/web/workspace-context.server',
      'modules/issues/adapters/issues-issue.outbound',
      'server-scope-workspace-context',
    ],
    [
      'interfaces/web/workspace-access.server',
      'modules/organization/application/organization-access.queries',
      null,
    ],
    [
      'interfaces/web/workspace-access.server',
      'infrastructure/firebase/outbox.server',
      'server-scope-workspace-access',
    ],
    [
      'interfaces/web/workspace-overview.server',
      'modules/project/application/project-project.queries',
      null,
    ],
    [
      'interfaces/web/workspace-overview.server',
      'modules/project/application/project-project.commands',
      'server-scope-workspace-overview',
    ],
    [
      'interfaces/web/workspace-overview.server',
      'infrastructure/firebase/sequence.server',
      'server-scope-workspace-overview',
    ],
    [
      'interfaces/web/workspace-directory.server',
      'modules/achievements/adapters/achievements-grant.outbound',
      null,
    ],
    [
      'interfaces/web/workspace-directory.server',
      'modules/project/adapters/project-project.outbound',
      'server-scope-workspace-directory',
    ],
    [
      'interfaces/web/workspace.server',
      'modules/collaboration/application/collaboration-repository.queries',
      'server-scope-workspace',
    ],
    ['interfaces/web/workspace-contract', 'modules/issues/application/issues-api.dtos', null],
    [
      'interfaces/web/workspace-contract',
      'modules/issues/application/issues-issue.commands',
      'server-scope-workspace-contract.ts',
    ],
    [
      'interfaces/web/workspace-tracking.server',
      'modules/issues/adapters/issues-workspace.inbound',
      null,
    ],
    [
      'interfaces/web/workspace-overview.server',
      'modules/issues/adapters/issues-workspace.inbound',
      'server-scope-workspace-overview',
    ],
    [
      'interfaces/web/workspace.server',
      'modules/collaboration/application/collaboration-repository.commands',
      'server-scope-workspace',
    ],
    [
      'interfaces/web/workspace.server',
      'modules/orders/domain/orders-order.entities',
      'server-scope-workspace',
    ],
    ['interfaces/messaging/bot.server', 'modules/issues/application/issues-issue.commands', null],
    [
      'interfaces/messaging/bot.server',
      'modules/issues/adapters/issues-workspace.inbound',
      'server-scope-bot',
    ],
    [
      'interfaces/messaging/bot.server',
      'modules/orders/domain/orders-order.entities',
      'server-scope-bot',
    ],
    [
      'interfaces/messaging/bot-account.server',
      'modules/orders/domain/orders-order.entities',
      'server-scope-bot-account',
    ],
    [gate, command, 'platform-boundary'],
    [store, 'platform/session/unsafe.server', 'platform-port'],
    [command, gate, 'platform-public'],
    [adapter, context, null],
    ['interfaces/web/start', context, null],
    ['interfaces/web/guard.server', gate, 'platform-public'],
    ['shared/kernel/id', context, 'shared-boundary'],
    ['interfaces/line/webhook/access.server', gate, null],
    [gate, context, null],
    [gate, store, 'platform-authorization'],
    [gate, 'firebase-admin/app', 'platform-boundary'],
    [gate, 'infrastructure/redis/cache.server', 'platform-boundary'],
    [gate, domain, 'platform-boundary'],
    [context, 'platform/request/build.server', 'platform-contract'],
    ['infrastructure/redis/cache.server', store, null],
    ['infrastructure/redis/value.server', store, 'platform-port-type'],
    ['infrastructure/redis/link.server', context, 'platform-port-only'],
    ['platform/session/resolve.server', store, null],
    ['platform/request/build.server', 'platform/session/state.contract', 'platform-request'],
    ['platform/audit/record.server', context, null],
    ['platform/audit/record.server', 'platform/execution/outbox.contract', 'platform-audit'],
    [command, 'platform/audit/sink.contract', null],
    [command, 'platform/audit/record.server', 'platform-public'],
    ['infrastructure/firebase/audit.server', 'platform/audit/sink.port', null],
    ['interfaces/routes/index', 'interfaces/web/bootstrap.client', null],
    ['interfaces/web/bootstrap.client', 'interfaces/line/webhook/start.server', 'server-only'],
    ['interfaces/routes/-use-items', contract, 'presentation-only'],
    ['interfaces/web/start.client', 'infrastructure/firebase/admin.server', 'client-wiring'],
    ['interfaces/web/start.client', 'infrastructure/line/liff.client', null],
    ['interfaces/line/webhook/start.server', 'interfaces/web/start.client', 'server-wiring'],
    ['shared/primitives/token', 'shared/kernel/id', 'primitive-isolation'],
    ['shared/kernel/id', 'shared/primitives/value', null],
    ['interfaces/web/view', 'interfaces/routes/details', 'route-direction'],
    ['infrastructure/ai/chat.server', '@tanstack/ai-openai', null],
    ['interfaces/web/ai.server', 'infrastructure/ai/chat.server', null],
    ['interfaces/web/ai.server', 'infrastructure/firebase/ai-usage.server', null],
    ['interfaces/web/ai.server', 'infrastructure/firebase/runtime.server', 'server-scope-ai'],
    ['interfaces/web/ai.server', 'infrastructure/firebase/admin.server', 'server-scope-ai'],
    ['infrastructure/telegram/bot.server', '@tanstack/ai-openai', 'sdk-ai'],
    ['infrastructure/telegram/bridge.client', 'grammy', 'bot-server-only'],
    ['infrastructure/line/liff.client', '@line/bot-sdk', 'bot-server-only'],
    ['infrastructure/line/bot.server', '@line/liff', 'liff-client-only'],
    ['infrastructure/line/liff.client', '@line/liff', null],
    ['infrastructure/line/bot.server', 'infrastructure/telegram/bot.server', 'infrastructure-line'],
    ['infrastructure/redis/cache.server', 'firebase-admin/app', 'server-sdk'],
    ['infrastructure/firebase/admin.server', 'firebase-admin/app', null],
    ['infrastructure/firebase/admin.server', '@vercel/oidc', null],
    ['infrastructure/firebase/admin.server', 'google-auth-library', null],
    ['infrastructure/firebase/web.client', '@vercel/oidc', 'server-only'],
    ['infrastructure/redis/cache.server', 'google-auth-library', 'server-sdk'],
    ['infrastructure/firebase/web.client', 'firebase-admin/app', 'server-only'],
    ['infrastructure/telegram/bot.server', '@line/bot-sdk', 'sdk-line'],
    ['infrastructure/line/bot.server', '@line/bot-sdk', null],
    ['infrastructure/line/bot.server', 'infrastructure/http/request.server', null],
    [
      'infrastructure/config/env.server',
      'infrastructure/firebase/admin.server',
      'infrastructure-config',
    ],
    ['infrastructure/line/bot.server', 'infrastructure/line/liff.client', 'infrastructure-runtime'],
    [port, command, 'ports-boundary'],
    [inboundAdapter, adapter, 'inputAdapter-boundary'],
    [adapter, command, 'outputAdapter-boundary'],
    ['infrastructure/observability/logging.server', domain, 'infrastructure-boundary'],
    ['interfaces/line/webhook/root.server', 'interfaces/routes/index', 'wiring-boundary'],
    ['interfaces/routes/index', domain, 'interfaces-boundary'],
    ['interfaces/routes/index', uiComp, null],
    ['interfaces/routes/index', 'modules/catalog/presentation/catalog-card.components', null],
    ['interfaces/routes/index', 'modules/orders/application/orders-cart.dtos', null],
    ['interfaces/routes/index', 'modules/orders/domain/orders-placed.events', 'ui-contract'],
    [domain, command, 'domain-boundary'],
    [domain, 'infrastructure/firebase/admin.server', 'domain-boundary'],
    [domain, 'firebase-admin/app', 'domain-boundary'],
    [command, adapter, 'application-boundary'],
    [command, target, 'private-context'],
    [command, 'modules/catalog/application/catalog-item.dtos', 'private-context'],
    [contract, reverse, 'context-catalog'],
    [command, contract, null],
    [command, 'modules/catalog/ports/catalog-other.ports', 'context-orders'],
    [command, 'modules/catalog/domain/catalog-price-changed.events', null],
    ['interfaces/routes/-button', 'interfaces/routes/details', 'presentation-only'],
    ['interfaces/routes/index', port, 'interfaces-boundary'],
    ['interfaces/web/start', 'modules/orders/application/orders-cart.dtos', 'routes-only-modules'],
    ['interfaces/web/start', uiComp, 'routes-only-modules'],
    ['interfaces/web/start', 'modules/orders/domain/orders-placed.events', 'ui-contract'],
    ['shared/kernel/amount', domain, 'shared-boundary'],
    ['interfaces/web/view.client', 'interfaces/line/webhook/root.server', 'server-only'],
    ['interfaces/web/view.client', 'firebase-admin/app', 'server-sdk'],
    ['shared/kernel/one', 'shared/kernel/two', 'no-cycles'],
    ['shared/kernel/two', 'shared/kernel/one', 'no-cycles'],
    [reverse, domain, 'dtos-boundary'],
    [adapter, 'infrastructure/firebase/admin.server', null],
    [domainVo, domain, 'domain-value-objects'],
    [domainVo, domainErr, null],
    [domainErrBad, domainVo, 'domain-exceptions'],
    [domainRepo, domain, 'domain-repositories-type-only'],
    [domainEvent, domainPolicy, 'domain-events'],
    [domainEvent, domainVo, null],
    [uiComp, uiHook, null],
    [uiHook, uiQuery, null],
    [uiQuery, uiSchema, null],
    [uiComp, 'modules/orders/application/orders-cart.dtos', null],
    [uiComp, 'modules/catalog/presentation/catalog-card.components', 'presentation-isolation'],
    [uiComp, 'modules/orders/domain/orders-placed.events', 'ui-contract'],
    [uiComp, domain, 'presentation-boundary'],
    [uiComp, command, 'presentation-boundary'],
    [uiComp, adapter, 'presentation-boundary'],
    [uiComp, 'infrastructure/firebase/admin.server', 'server-only'],
    [uiSchemaBad, uiHook, 'presentation-schemas'],
    [uiQueryBad, uiHook, 'presentation-query-options'],
    [uiHookBad, uiComp, 'presentation-hooks'],
    ['interfaces/line/webhook/orders.server', moduleDi, null],
    [moduleDi, adapter, null],
    [moduleDi, command, null],
    [uiComp, moduleDi, 'presentation-boundary'],
    [domain, moduleDi, 'domain-boundary'],
    [command, moduleTest, 'no-module-tests-in-prod'],
  ]
  const files = new Map()
  for (const [from, to] of edges) {
    const external = [
      'firebase-admin/app',
      '@vercel/oidc',
      'google-auth-library',
      '@line/bot-sdk',
      '@line/liff',
      '@tanstack/ai-openai',
      'grammy',
    ].includes(to)
    if (external) {
      const stub = join(cwd, 'node_modules', to, 'index.js')
      mkdirSync(dirname(stub), { recursive: true })
      writeFileSync(stub, 'export const stub = true')
    }
    if (!external && !files.has(to)) files.set(to, '')
    const specifier = external ? to : '@/' + to
    const statement =
      from === reverse ||
      (to.startsWith('platform/') && to.endsWith('.contract') && from !== 'interfaces/web/leak') ||
      (from.startsWith('infrastructure/') &&
        from !== 'infrastructure/redis/value.server' &&
        to.startsWith('platform/') &&
        to.endsWith('.port'))
        ? 'import type {Value} from '
        : 'import '
    files.set(from, (files.get(from) ?? '') + statement + JSON.stringify(specifier) + ';\n')
  }
  const ext = (path) => (path.endsWith('.components') ? '.tsx' : '.ts')
  for (const [path, source] of files) {
    const file = 'src/' + path + ext(path)
    assert.ok(allowed(file, graphRegistry), file)
    mkdirSync(dirname(join(cwd, file)), { recursive: true })
    writeFileSync(join(cwd, file), source + 'export type Value = string\n')
  }
  const run = spawnSync(
    resolve('node_modules/.bin/depcruise'),
    ['src', '--config', 'rules.mjs', '-T', 'json'],
    { cwd, encoding: 'utf8' },
  )
  assert.ok(run.stdout, run.stderr)
  const { modules } = JSON.parse(run.stdout)
  for (const [from, to, rule] of edges) {
    const dep = modules
      .find((m) => m.source === 'src/' + from + ext(from))
      .dependencies.find((d) => d.module === '@/' + to || d.module === to)
    assert.ok(dep, from + ' -> ' + to)
    const names = dep.rules?.map((r) => r.name) ?? []
    if (rule)
      assert.ok(names.includes(rule), from + ' -> ' + to + ' expected ' + rule + ' got ' + names)
    else assert.deepEqual(names, [])
  }
})

await test('the CI entry rejects raw services and accepts a clean boundary', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'web-ci-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  for (const path of ['tests', 'src/interfaces/web', 'src/interfaces/line/webhook', 'scripts'])
    mkdirSync(join(cwd, path), { recursive: true })
  for (const file of ['scripts/check-structure.mjs', '.dependency-cruiser.mjs', 'tsconfig.json'])
    copyFileSync(file, join(cwd, file))
  // Isolate the fixture from any contexts activated by the application later.
  writeFileSync(
    join(cwd, 'architecture.config.mjs'),
    [
      'import * as policy from ' +
        JSON.stringify(new URL('../../architecture.config.mjs', import.meta.url).href),
      'export * from ' +
        JSON.stringify(new URL('../../architecture.config.mjs', import.meta.url).href),
      'export const contexts = ' + JSON.stringify(registry),
      'export const allowed = path => policy.allowed(path,contexts)',
      'export const validateUsage = modules => policy.validateUsage(modules,contexts)',
    ].join('\n'),
  )
  for (const dir of ['orders/application', 'catalog/ports', 'catalog/domain'])
    mkdirSync(join(cwd, 'src/modules', dir), { recursive: true })
  writeFileSync(join(cwd, 'src/modules/catalog/ports/catalog-item.ports.ts'), 'export {}')
  writeFileSync(
    join(cwd, 'src/modules/catalog/domain/catalog-price-changed.events.ts'),
    'export {}',
  )
  writeFileSync(
    join(cwd, 'src/modules/orders/application/orders-place.commands.ts'),
    "import '../../catalog/ports/catalog-item.ports'; import '../../catalog/domain/catalog-price-changed.events'",
  )
  const check = () =>
    spawnSync(process.execPath, ['scripts/check-structure.mjs'], {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, PATH: resolve('node_modules/.bin') + ':' + process.env.PATH },
    })
  writeFileSync(join(cwd, 'src/interfaces/line/webhook/root.server.ts'), 'export {}')
  const handler = join(cwd, 'src/interfaces/web/handler.server.ts')
  writeFileSync(handler, "import '../../infrastructure/firebase/runtime.server'")
  mkdirSync(join(cwd, 'src/infrastructure/firebase'), { recursive: true })
  writeFileSync(join(cwd, 'src/infrastructure/firebase/runtime.server.ts'), 'export {}')
  const rejected = check()
  assert.equal(rejected.status, 1)
  assert.match(rejected.stderr, /interfaces-boundary/)
  writeFileSync(handler, 'export {}')
  const browser = join(cwd, 'tests/e2e')
  mkdirSync(browser)
  writeFileSync(
    join(browser, 'home.spec.ts'),
    "import '../../src/interfaces/line/webhook/root.server'",
  )
  const invalidTest = check()
  assert.equal(invalidTest.status, 1)
  assert.match(invalidTest.stderr, /e2e-public-surface/)
  rmSync(join(browser, 'home.spec.ts'))
  writeFileSync(
    handler,
    "import '../../../architecture.config.mjs';import 'node:fs';import 'unregistered-module'",
  )
  const outside = check()
  assert.equal(outside.status, 1)
  for (const target of ['architecture.config.mjs', 'fs', 'unregistered-module'])
    assert.ok(outside.stderr.includes('-> ' + target), outside.stderr)
  writeFileSync(handler, 'export {}')
  const accepted = check()
  assert.equal(accepted.status, 0, accepted.stderr)
})

await test('transitive isolation survives removal of direct boundary rules', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'web-transitive-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  copyFileSync('tsconfig.json', join(cwd, 'tsconfig.json'))
  const put = (path, code) => {
    const file = 'src/' + path + '.ts'
    assert.ok(allowed(file, registry), file)
    mkdirSync(dirname(join(cwd, file)), { recursive: true })
    writeFileSync(join(cwd, file), code)
  }
  const run = (disabled = '') => {
    const forbidden = boundaries(registry).filter((r) => r.name !== disabled)
    writeFileSync(
      join(cwd, 'rules.mjs'),
      'export default ' + JSON.stringify({ ...config, forbidden }),
    )
    const result = spawnSync(
      resolve('node_modules/.bin/depcruise'),
      ['src', '--config', 'rules.mjs', '-T', 'json'],
      { cwd, encoding: 'utf8' },
    )
    assert.ok(result.stdout, result.stderr)
    return JSON.parse(result.stdout).summary.violations.map((v) => v.rule.name)
  }
  put('modules/orders/presentation/orders-card.schemas', 'export const schema=1')
  put('modules/catalog/presentation/catalog-card.schemas', 'export const item=1')
  put(
    'interfaces/routes/index',
    "import '../../modules/orders/presentation/orders-card.schemas';import '../../modules/catalog/presentation/catalog-card.schemas'",
  )
  assert.deepEqual(run(), [])
  put('shared/kernel/key', "export * from '../primitives/token'")
  put('interfaces/web/sink.server', 'export const secret=1')
  put('interfaces/web/indirect', "export * from './sink.server'")
  put('interfaces/web/read.client', "import './indirect'")
  put('shared/primitives/token', "export * from '../../interfaces/web/indirect'")
  const failures = run()
  assert.ok(failures.includes('shared-reach'))
  assert.ok(failures.includes('client-reach'))
  put(
    'interfaces/web/module-relay',
    "export {schema} from '../../modules/orders/presentation/orders-card.schemas'",
  )
  put('interfaces/routes/-card', "export {schema} from '../web/module-relay'")
  assert.ok(run('routes-only-modules').includes('routes-only-presentation-reach'))
})

function lint(input, filename = 'src/interfaces/line/webhook/access.server.ts') {
  const cwd = mkdtempSync(join(tmpdir(), 'web-oxlint-'))
  try {
    const file = join(cwd, filename)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, input)
    writeFileSync(
      join(cwd, 'rules.mjs'),
      'export {default} from ' +
        JSON.stringify(pathToFileURL(resolve('oxlint.architecture.mjs')).href),
    )
    const result = spawnSync(
      resolve('node_modules/.bin/oxlint'),
      ['-c', 'rules.mjs', '-f', 'json', filename],
      { cwd, encoding: 'utf8' },
    )
    assert.ifError(result.error)
    const report = JSON.parse(result.stdout)
    assert.equal(report.number_of_files, 1, result.stdout)
    const diagnostics = report.diagnostics
    for (const d of diagnostics) assert.ok(d.code, d.message)
    return { ...result, diagnostics }
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}
function lines(result, code) {
  return result.diagnostics
    .filter((d) => !code || d.code === code)
    .map((d) => d.labels[0].span.line)
    .sort((a, b) => a - b)
}
await test('Oxlint checks actual Oracle test names, decision owners, server scopes and probes', () => {
  const suite = 'tests/oracles/automation.test.ts'
  assert.deepEqual(
    lines(
      lint("import {test} from 'vitest'; test.only('x',()=>{})", suite),
      'vitest(no-focused-tests)',
    ),
    [1],
  )
  assert.deepEqual(
    lines(
      lint("import {test} from 'vitest'; test.skip('x',()=>{})", suite),
      'vitest(no-disabled-tests)',
    ),
    [1],
  )
  assert.equal(lint("import {test} from 'vitest'; test('x',()=>{})", suite).status, 0)
  const app = 'src/modules/issues/application/issues-issue.commands.ts'
  assert.deepEqual(lines(lint('function canTransfer(){}', app), 'architecture(decision)'), [1])
  assert.deepEqual(
    lines(
      lint('export default 1', 'src/interfaces/web/operations.server.ts'),
      'architecture(wiring)',
    ),
    [1],
  )
  assert.deepEqual(
    lines(lint('globalThis.__oracleProbe?.("web#state",true)', app), 'architecture(probe-form)'),
    [1],
  )
  const valid = lint(
    "function run(){const probing=typeof process === 'undefined' ? false : process.env.NODE_ENV !== 'production'; probing && globalThis.__oracleProbe?.('web#state',true)}",
    app,
  )
  assert.equal(valid.status, 0, valid.stdout)
})
await test('runtime paths must reduce to literal module edges', () => {
  const file = 'src/interfaces/routes/orders.tsx'
  const rejected = lint(
    [
      "const target='../'+area+'/view.ts'",
      'import(target)',
      'import(`../${area}/view.ts`)',
      'require(target)',
      "import.meta.glob('../*/view.ts')",
    ].join('\n'),
    file,
  )
  assert.equal(rejected.status, 1, rejected.stderr)
  assert.deepEqual(lines(rejected), [2, 3, 4, 5])
  const accepted = lint(
    "const loaders={details:()=>import('./details')}; export const load=key=>loaders[key]()",
    file,
  )
  assert.equal(accepted.status, 0, accepted.stdout)
})
await test('service aliases, destructuring and nested wrappers fail closed', () => {
  const rejected = lint(
    [
      "import {getServices as resolveClients} from './root.server.ts'",
      'export function access(){const {auth:provider}=resolveClients();return {nested:{provider}}}',
      'export function box(){const clients=resolveClients();return {clients}}',
      'export function closure(){return ()=>resolveClients().auth}',
      'export function relay(){const get=resolveClients;return get()}',
    ].join('\n'),
  )
  assert.equal(rejected.status, 1, rejected.stderr)
  assert.deepEqual(lines(rejected), [2, 3, 4, 5])
  const accepted = lint(
    "import {getServices as get} from './root.server'; export async function find(id:string){const user=await get().auth.getUser(id);return {id:user.uid}}",
  )
  assert.equal(accepted.status, 0, accepted.stdout)
})
await test('server wiring rejects service forwarding and allows an operation', () => {
  const rejected = lint(
    [
      "import {getServices} from './root.server'",
      "export * from './root.server'",
      'export {getServices as access}',
      'export function raw(){return getServices()}',
      'export function db(){return getServices().firestore}',
    ].join('\n'),
  )
  assert.equal(rejected.status, 1, rejected.stderr)
  assert.deepEqual(lines(rejected, 'architecture(wiring)'), [2, 3, 4, 5])
  const accepted = lint('export function lookup(id:string){return getServices().auth.getUser(id)}')
  assert.equal(accepted.status, 0, accepted.stdout + accepted.stderr)
})

await test('Identity eligibility drives a membership command through a public contract', async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'web-membership-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const map = {
    identity: { purpose: 'Verify eligibility', owns: ['user'], decides: ['disable'], consumes: [] },
    organization: {
      purpose: 'Manage membership',
      owns: ['membership'],
      decides: ['join'],
      consumes: ['identity/eligible.ports'],
    },
  }
  const put = (path, code) => {
    assert.ok(allowed(path, map), path)
    mkdirSync(dirname(join(cwd, path)), { recursive: true })
    writeFileSync(join(cwd, path), code)
  }
  copyFileSync('tsconfig.json', join(cwd, 'tsconfig.json'))
  writeFileSync(join(cwd, 'package.json'), '{"type":"module"}')
  writeFileSync(
    join(cwd, 'rules.mjs'),
    'export default ' + JSON.stringify({ ...config, forbidden: boundaries(map) }),
  )
  put(
    'src/modules/identity/ports/identity-eligible.ports.ts',
    'export type Eligible = (id:string)=>boolean',
  )
  put(
    'src/modules/identity/application/identity-eligible.queries.ts',
    "export function eligible(id:string){return id==='active'}",
  )
  put(
    'src/modules/organization/application/organization-join.commands.ts',
    [
      "import type {Eligible} from '../../identity/ports/identity-eligible.ports.ts'",
      'export function join(id:string,eligible:Eligible,members:Set<string>){',
      'if(!eligible(id))return false',
      'members.add(id);return true}',
    ].join('\n'),
  )
  put(
    'src/interfaces/line/webhook/membership.server.ts',
    [
      "import {eligible} from '../../../modules/identity/application/identity-eligible.queries.ts'",
      "import {join} from '../../../modules/organization/application/organization-join.commands.ts'",
      'export function request(id:string,members:Set<string>){return join(id,eligible,members)}',
    ].join('\n'),
  )
  const graph = () =>
    spawnSync(
      resolve('node_modules/.bin/depcruise'),
      ['src', '--config', 'rules.mjs', '-T', 'json'],
      { cwd, encoding: 'utf8' },
    )
  const valid = graph()
  assert.equal(valid.status, 0, valid.stderr + valid.stdout.slice(-400))
  validateUsage(JSON.parse(valid.stdout).modules, map)
  const { request } = await import(join(cwd, 'src/interfaces/line/webhook/membership.server.ts'))
  const members = new Set()
  assert.equal(request('disabled', members), false)
  assert.equal(members.size, 0)
  assert.equal(request('active', members), true)
  assert.deepEqual([...members], ['active'])
  put(
    'src/modules/organization/application/organization-bridge.dtos.ts',
    "export type {Eligible} from '../../identity/ports/identity-eligible.ports.ts'",
  )
  const invalid = graph()
  assert.ok(invalid.stdout, invalid.stderr)
  assert.ok(
    JSON.parse(invalid.stdout).summary.violations.some((v) => v.rule.name === 'contract-owner'),
  )
})

await test('renaming a foreign policy cannot relocate its decision predicate', async () => {
  const { decisionOwnership } = await import('../../tooling/architecture.mjs')
  const rule = decisionOwnership({ billing: { decides: ['refund'] } })
  const findings = []
  const visit = (filename) =>
    rule.create({ filename, report: (issue) => findings.push(issue.message) })
  const predicate = { id: { name: 'canRefund' } }
  visit('/src/modules/billing/domain/billing-refund.policies.ts').FunctionDeclaration(predicate)
  assert.equal(findings.length, 0)
  visit('/src/modules/sales/domain/sales-place.policies.ts').FunctionDeclaration(predicate)
  visit('/src/interfaces/routes/orders.tsx').FunctionDeclaration(predicate)
  assert.equal(findings.length, 2)
})

await test('Collaboration consumes public Organization and Enterprise queries', () => {
  const rule = boundaries().find((r) => r.name === 'context-collaboration')
  assert.ok(rule)
  const allowedTarget = new RegExp(rule.to.pathNot)
  assert.match('src/modules/organization/ports/organization-access.ports.ts', allowedTarget)
  assert.match('src/modules/enterprise/ports/enterprise-scope.ports.ts', allowedTarget)
  assert.doesNotMatch(
    'src/modules/enterprise/application/enterprise-scope.queries.ts',
    allowedTarget,
  )
  const enterprise = new RegExp(
    boundaries().find((r) => r.name === 'context-enterprise').to.pathNot,
  )
  assert.match('src/modules/organization/ports/organization-access.ports.ts', enterprise)
  assert.doesNotMatch('src/modules/organization/domain/organization-team.aggregates.ts', enterprise)
  assert.doesNotMatch(
    'src/modules/collaboration/domain/collaboration-repository.aggregates.ts',
    enterprise,
  )
  for (const path of [
    'organization/domain/organization-team.aggregates.ts',
    'organization/application/organization-access.queries.ts',
    'identity/domain/identity-account.aggregates.ts',
    'organization/ports/organization-unregistered.ports.ts',
  ]) {
    assert.doesNotMatch('src/modules/' + path, allowedTarget)
  }
})

await test('finance, attendance, compensation, and payroll are separate activated contexts', () => {
  for (const id of ['finance', 'attendance', 'compensation', 'payroll']) {
    assert.equal(allowed('src/modules/' + id + '/AGENTS.md'), true, id)
    assert.equal(allowed('src/modules/' + id + '/SPEC.md'), true, id)
  }
  assert.equal(allowed('src/modules/finance/domain/finance-wallet.aggregates.ts'), true)
  assert.equal(allowed('src/modules/attendance/domain/attendance-record.aggregates.ts'), true)
  assert.equal(allowed('src/modules/compensation/domain/compensation-record.aggregates.ts'), true)
  assert.equal(allowed('src/modules/payroll/domain/payroll-settlement.aggregates.ts'), true)
  assert.equal(allowed('src/modules/documents/AGENTS.md'), true)
  assert.equal(allowed('src/modules/documents/SPEC.md'), true)
  assert.equal(allowed('src/modules/documents/domain/documents-document.aggregates.ts'), true)
  for (const id of ['operations', 'information', 'knowledge', 'ledger']) {
    assert.equal(allowed('src/modules/' + id + '/AGENTS.md'), false, id)
    assert.equal(allowed('src/modules/' + id + '/SPEC.md'), false, id)
  }
})

await test('workforce has only registered organization and identity dependencies', () => {
  assert.ok(contexts.compensation.owns.includes('salary-policy'))
  assert.ok(!contexts.workforce.owns.includes('salary-policy'))
  assert.ok(contexts.workforce.owns.includes('job-grade'))
  assert.ok(!contexts.compensation.owns.includes('job-grade'))
  assert.ok(contexts.compensation.consumes.includes('workforce/grade.ports'))
  assert.deepEqual(contexts.workforce.consumes, [
    'organization/access.ports',
    'identity/directory.ports',
  ])
  assert.ok(!draftContexts.includes('workforce'))
  assert.equal(allowed('src/modules/workforce/README.md'), false)
})
await test('registered context files stay flat', () => {
  for (const [layer, file] of [
    ['domain', 'identity-account.aggregates.ts'],
    ['ports', 'identity-directory.ports.ts'],
    ['application', 'identity-account.services.ts'],
    ['adapters', 'identity-account.outbound.ts'],
    ['presentation', 'identity-login.components.tsx'],
    ['infrastructure', 'identity-store.di.ts'],
    ['tests', 'identity-account.unit.test.ts'],
  ]) {
    const root = 'src/modules/identity/' + layer + '/'
    assert.equal(allowed(root + file), true, file)
    assert.equal(allowed(root + 'nested/' + file), false, file)
  }
})

await test('split and documents modules allow specification and flat implementation', () => {
  for (const id of ['finance', 'attendance', 'compensation', 'payroll', 'documents']) {
    const root = 'src/modules/' + id + '/'
    for (const file of ['AGENTS.md', 'SPEC.md']) {
      assert.equal(allowed(root + file), true, root + file)
      assert.ok(readFileSync(root + file, 'utf8').trim(), root + file)
    }
    assert.equal(allowed(root + 'domain/' + id + '-model.aggregates.ts'), true, id)
    assert.equal(allowed(root + 'README.md'), false, id)
  }
})

await test('shadcn control policy rejects native controls but allows semantic layout', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'shadcn-policy-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const file = join(cwd, 'view.tsx')
  const scan = (code) => {
    writeFileSync(file, code)
    return spawnSync(
      resolve('node_modules/.bin/ast-grep'),
      ['scan', '--inline-rules', JSON.stringify(shadcnControlRule), file],
      { encoding: 'utf8' },
    )
  }
  assert.equal(scan('const View = () => <section><Button/><Input/></section>').status, 0)
  for (const tag of ['button', 'input', 'select', 'textarea', 'dialog']) {
    assert.equal(scan('const View = () => <' + tag + '/>').status, 1, tag)
  }
  assert.equal(scan('const View = () => <button>Save</button>').status, 1)
})

void test('design and spec documents are limited to registered roots', () => {
  for (const root of [...Object.keys(contexts), ...draftContexts])
    for (const f of ['SPEC', 'DESIGN']) {
      const path = 'src/modules/' + root + '/' + f + '.md'
      assert.ok(allowed(path), path)
      assert.ok(readFileSync(path, 'utf8').trim(), path)
      assert.equal(allowed('src/modules/' + root + '/domain/' + f + '.md'), false)
    }
  for (const f of [
    'unregistered/DESIGN.md',
    'workforce/OTHER.md',
    'automation/domain/DESIGN.md',
    'automation/OTHER.md',
  ])
    assert.equal(allowed('src/modules/' + f), false)
})

await test('Home, Owner and Explore compose module views without owning forms, writes or state', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'route-composition-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const scan = (paths) =>
    spawnSync(
      resolve('node_modules/.bin/ast-grep'),
      ['scan', '--inline-rules', JSON.stringify(compositionRouteRule), ...paths],
      { encoding: 'utf8' },
    )
  const fixture = join(dir, 'route.tsx')
  const check = (code) => {
    writeFileSync(fixture, code)
    return scan([fixture]).status
  }
  assert.equal(check("const view=<OwnerSection onSaved={reload}/>;load({op:'owner'})"), 0)
  for (const violation of [
    '<form/>',
    '<NativeSelect/>',
    'useState(false)',
    'useMutation({})',
    "localStorage.getItem('work')",
    "save({op:'repository'})",
  ]) {
    assert.equal(check(violation), 1, violation)
  }
  const result = scan(
    ['index', '$owner.index', 'explore'].map((name) => 'src/interfaces/routes/' + name + '.tsx'),
  )
  assert.equal(result.status, 0, result.stdout + result.stderr)
})

await test('all business routes and route helpers delegate forms, feature state, and browser storage to modules', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'route-ui-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const scan = (paths) =>
    spawnSync(
      resolve('node_modules/.bin/ast-grep'),
      ['scan', '--inline-rules', JSON.stringify(routeUiRule), ...paths],
      { encoding: 'utf8' },
    )
  const fixture = join(dir, 'route.tsx')
  const check = (code) => {
    writeFileSync(fixture, code)
    return scan([fixture]).status
  }
  assert.equal(check('const view = <SettingsMenu onSave={save} />; useQuery(opts)'), 0)
  for (const violation of [
    '<form/>',
    '<Input/>',
    '<Textarea/>',
    'useState(false)',
    'useReducer(r, {})',
    'useMutation({})',
    "localStorage.getItem('draft')",
  ]) {
    assert.equal(check(violation), 1, violation)
  }
  const excluded = new Set(['__root.tsx', '-shell.tsx', '-appearance.ts'])
  const routes = readdirSync('src/interfaces/routes')
    .filter((file) => /[.]tsx?$/.test(file) && !excluded.has(file))
    .map((file) => 'src/interfaces/routes/' + file)
  const result = scan(routes)
  assert.equal(result.status, 0, result.stdout + result.stderr)
})

void test('all registered AGENTS.md files declare the exact 8 sections and valid references', () => {
  const required = [
    '## Purpose',
    '## Owns',
    '## Decides',
    '## Consumes',
    '## Invariants',
    '## Rejected Transitions',
    '## Failure Semantics',
    '## Verification',
  ]
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
  const scripts = new Set(Object.keys(pkg.scripts ?? {}))
  const builtins = new Set(['install', 'exec', 'dlx', 'run', 'add', 'remove'])
  for (const path of guidance) {
    const content = readFileSync(path, 'utf8')
    for (const heading of required) {
      assert.equal(content.includes(heading), true, path + ' missing ' + heading)
    }
    for (const match of content.matchAll(/`pnpm ([a-z][a-z0-9:_-]*)(?:\s|`|')/g)) {
      if (!builtins.has(match[1])) {
        assert.equal(
          scripts.has(match[1]),
          true,
          path + ' references missing script pnpm ' + match[1],
        )
      }
    }
    for (const match of content.matchAll(
      /`((?:src|tests|scripts|tooling|\.github)\/[a-zA-Z0-9._\-/$]+)`/g,
    )) {
      const ref = match[1]
      if (ref.includes('*') || ref.includes('<') || ref.includes('{') || ref.includes('$')) continue
      assert.equal(existsSync(ref), true, path + ' references missing path ' + ref)
    }
    assert.equal(
      /\b\d+\s+(?:registered\s+)?(?:areas|modules|contexts|layers|entries)\b/i.test(content),
      false,
      path + ' hardcodes a registry count instead of referencing architecture.config.mjs',
    )
  }
})

await test('technical ledger and canonical handle index each have one owner', () => {
  const identity = 'src/modules/identity/adapters/identity-account.outbound.ts'
  const org = 'src/modules/organization/adapters/organization-organization.outbound.ts'
  const ledger = 'src/infrastructure/firebase/ai-usage.server.ts'
  for (const [name, owner] of [
    ['handles', identity],
    ['aiUsage', ledger],
    ['aiReservations', ledger],
  ]) {
    const call = 'db.collection("' + name + '")'
    assert.doesNotThrow(() => validateCollectionAccess(owner, call))
    for (const path of [
      org,
      'src/interfaces/web/ai.server.ts',
      owner === ledger ? identity : ledger,
    ]) {
      assert.throws(() => validateCollectionAccess(path, call))
      assert.throws(() => validateCollectionAccess(path, 'db.doc("' + name + '/id")'))
    }
  }
  assert.throws(() => validateCollectionAccess(org, 'db.collection(key)'))
  assert.doesNotThrow(() => validateCollectionAccess(org, "db.collection('organizations')"))
})

await test('each preserved operations* collection belongs solely to its owning outbound adapter', () => {
  const owners = [
    ['operationsWallets', 'src/modules/finance/adapters/finance-wallet.outbound.ts'],
    ['operationsTransactions', 'src/modules/finance/adapters/finance-wallet.outbound.ts'],
    ['operationsAttendances', 'src/modules/attendance/adapters/attendance-record.outbound.ts'],
    [
      'operationsActiveAttendances',
      'src/modules/attendance/adapters/attendance-record.outbound.ts',
    ],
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
    [
      'operationsCompensations',
      'src/modules/compensation/adapters/compensation-record.outbound.ts',
    ],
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
  ]
  const outsider = 'src/modules/payroll/adapters/payroll-other.outbound.ts'
  for (const [collection, owner] of owners) {
    const code = "db.collection('" + collection + "')"
    assert.doesNotThrow(() => validateCollectionAccess(owner, code), collection)
    assert.throws(() => validateCollectionAccess(outsider, code), collection)
  }
})

await test('source policy rejects suppression and unvalidated Oracle DSL adoption', async () => {
  const { checkSource } = await import('../../tooling/check-oracles.mjs')
  const file = 'tests/oracles/example.test.ts'
  for (const text of [
    '// oxlint' + '-disable',
    '/* eslint' + '-disable architecture/wiring */',
    "import { x } from '@tanstack/" + "oracles'",
  ]) {
    assert.throws(() => checkSource(file, text))
  }
  assert.throws(() => checkSource('tests/example.oracle.ts', ''))
  assert.doesNotThrow(() => checkSource(file, "import {test} from 'vitest'"))
})

await test('product and system documents exist only at approved contract paths', () => {
  for (const dir of [
    '',
    'src/interfaces/',
    'src/platform/',
    'src/infrastructure/',
    'src/shared/',
    'tests/',
    'tooling/',
  ]) {
    for (const file of ['SPEC.md', 'DESIGN.md']) {
      const path = dir + file
      const required = file === 'DESIGN.md' || !['src/shared/', 'tooling/'].includes(dir)
      assert.equal(allowed(path), required, path)
      if (required) assert.match(readFileSync(path, 'utf8'), /^# .+\n[\s\S]+\n## /, path)
    }
  }
  for (const path of [
    'src/DESIGN.md',
    'src/interfaces/web/SPEC.md',
    'src/platform/session/DESIGN.md',
    'src/infrastructure/redis/SPEC.md',
    'tests/unit/SPEC.md',
    'tooling/sub/DESIGN.md',
  ])
    assert.equal(allowed(path), false, path)
})
