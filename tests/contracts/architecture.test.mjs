import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import {
  allowed,
  guidance,
  suites,
  validateRegistry,
  validateUsage,
} from '../../architecture.config.mjs'
import config, { boundaries } from '../../.dependency-cruiser.mjs'

const registry = {
  orders: {
    purpose: 'Place orders',
    owns: ['order'],
    decides: ['place'],
    consumes: ['catalog/item.query', 'catalog/price-changed.integration-event'],
  },
  catalog: { purpose: 'List products', owns: ['product'], decides: ['publish'], consumes: [] },
}
await test('each governed area has local guidance', () => {
  for (const path of guidance) {
    if (/^(src|tests)\//.test(path)) assert.ok(allowed(path), path)
    assert.ok(readFileSync(path, 'utf8').trim(), path)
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
await test('paths and ownership fail closed', () => {
  validateRegistry(registry)
  for (const path of [
    'src/contexts/orders/application/product/place.command.ts',
    'src/contexts/orders/application/publish.command.ts',
    'src/contexts/orders/domain/order/nested/id.vo.ts',
    'src/infrastructure/firebase.server.ts',
    'src/infrastructure/other/client.server.ts',
    'src/infrastructure/redis/cache.client.ts',
    'src/infrastructure/config/env.client.ts',
    'src/infrastructure/firebase/admin.client.ts',
    'src/infrastructure/firebase/nested/store.server.ts',
    'src/infrastructure/line/bot.ts',
    'src/composition/root.server.ts',
    'src/composition/client/admin.server.ts',
    'src/interfaces/styles/other.css',
    'src/interfaces/components/ui/data.server.ts',
    'src/shared/helpers/date.ts',
    'tests/contracts/missing.test.mjs',
    'tests/e2e/home.test.ts',
    'tests/oracles/tmp/AGENTS.md',
    'src/interfaces/features/cart/helpers/x.ts',
    'src/interfaces/features/cart/hooks/items.ts',
    'tests/unit/cart/internal/items.test.ts',
    'src/utils/helper.ts',
    'src/services/user.ts',
    'src/contexts/unknown/domain/user.entity.ts',
    'src/contexts/orders/domain/foo.ts',
    'src/contexts/orders/domain/utils.entity.ts',
    'src/contexts/orders/ports/order.port.ts',
    'src/interfaces/app/i18n/generated/backdoor.ts',
    'tests/unit/test.ts',
  ]) {
    assert.equal(allowed(path, registry), false, path)
  }
  for (const path of [
    'src/contexts/orders/domain/order.aggregate.ts',
    'src/contexts/orders/application/order/place.command.ts',
    'src/contexts/orders/domain/order/order-id.vo.ts',
    'src/infrastructure/line/liff.client.ts',
    'src/infrastructure/telegram/bot.server.ts',
    'src/composition/server/orders.server.ts',
    'src/composition/client/bootstrap.client.ts',
    'tests/oracles/order.test.ts',
    'tests/e2e/cart/checkout.spec.ts',
    'tests/unit/orders/place.test.ts',
    'src/contexts/orders/AGENTS.md',
    'src/interfaces/features/cart/components/row.tsx',
    'src/interfaces/features/cart/hooks/use-items.ts',
    'src/interfaces/components/ui/button.tsx',
    'src/interfaces/routes/$id.tsx',
    'src/contexts/orders/ports/inbound/order.port.ts',
  ]) {
    assert.equal(allowed(path, registry), true, path)
  }
  for (const change of [
    { owns: ['product'] },
    { consumes: ['missing/item.query'] },
    { consumes: ['orders/item.query'] },
    { consumes: ['catalog/*'] },
    { decides: ['publish'] },
    { consumes: ['catalog/item.query', 'catalog/item.query'] },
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
        catalog: { ...registry.catalog, consumes: ['orders/place.command'] },
      }),
    /cycle/,
  )
  assert.throws(() => validateUsage([], registry), /Unused/)
  const edge = (source) => ({ source, dependencies: [{ resolved: 'src/shared/kernel/key.ts' }] })
  const first = edge('src/contexts/orders/domain/order.entity.ts')
  assert.throws(
    () =>
      validateUsage(
        [
          { source: 'src/shared/kernel/key.ts', dependencies: [] },
          first,
          edge('src/contexts/orders/application/place.command.ts'),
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
        edge('src/contexts/catalog/domain/item.entity.ts'),
      ],
      {},
    ),
  )
})

await test('real dependency graph rejects forbidden edges and accepts declared contracts', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'web-architecture-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  copyFileSync('tsconfig.json', join(cwd, 'tsconfig.json'))
  writeFileSync(
    join(cwd, 'rules.mjs'),
    'export default ' + JSON.stringify({ ...config, forbidden: boundaries(registry) }),
  )
  const domain = 'contexts/orders/domain/order.aggregate'
  const command = 'contexts/orders/application/place.command'
  const adapter = 'contexts/orders/adapters/outbound/store.adapter'
  const contract = 'contexts/catalog/contracts/item.query.contract'
  const reverse = 'contexts/orders/contracts/order.contract'
  const target = 'contexts/catalog/domain/item.entity'
  const edges = [
    ['interfaces/app/bootstrap.client', 'composition/client/bootstrap.client', null],
    ['interfaces/app/bootstrap.client', 'composition/server/start.server', 'server-only'],
    ['interfaces/features/cart/hooks/use-items', contract, 'feature-private-ui'],
    [
      'composition/client/start.client',
      'infrastructure/firebase/admin.server',
      'client-composition',
    ],
    ['composition/client/start.client', 'infrastructure/line/liff.client', null],
    ['composition/server/start.server', 'composition/client/start.client', 'server-composition'],
    ['shared/primitives/token', 'shared/kernel/id', 'primitive-isolation'],
    ['shared/kernel/id', 'shared/primitives/value', null],
    ['interfaces/components/ui/card', 'interfaces/components/list', 'ui-isolation'],
    ['interfaces/features/cart/view', 'interfaces/routes/details', 'route-direction'],
    ['interfaces/components/ui/card', 'interfaces/components/ui/button', null],
    ['infrastructure/telegram/bridge.client', 'grammy', 'bot-server-only'],
    ['infrastructure/line/liff.client', '@line/bot-sdk', 'bot-server-only'],
    ['infrastructure/line/bot.server', '@line/liff', 'liff-client-only'],
    ['infrastructure/line/liff.client', '@line/liff', null],
    ['infrastructure/line/bot.server', 'infrastructure/telegram/bot.server', 'infrastructure-line'],
    ['infrastructure/redis/cache.server', 'firebase-admin/app', 'server-sdk'],
    ['infrastructure/firebase/admin.server', 'firebase-admin/app', null],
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
    ['contexts/orders/ports/inbound/place.port', domain, 'inbound-boundary'],
    ['contexts/orders/ports/outbound/store.port', command, 'outbound-boundary'],
    ['contexts/orders/adapters/inbound/form.adapter', adapter, 'inputAdapter-boundary'],
    [adapter, command, 'outputAdapter-boundary'],
    ['infrastructure/observability/logging.server', domain, 'infrastructure-boundary'],
    ['composition/server/root.server', 'interfaces/routes/index', 'composition-boundary'],
    ['interfaces/routes/index', domain, 'interfaces-boundary'],
    [domain, command, 'domain-boundary'],
    [domain, 'infrastructure/firebase/admin.server', 'domain-boundary'],
    [domain, 'firebase-admin/app', 'domain-boundary'],
    [command, adapter, 'application-boundary'],
    [command, target, 'private-context'],
    [contract, reverse, 'context-catalog'],
    [command, contract, null],
    [command, 'contexts/catalog/contracts/other.query.contract', 'context-orders'],
    [command, 'contexts/catalog/contracts/price-changed.integration-event', null],
    ['interfaces/features/cart/view', 'interfaces/features/catalog/view', 'feature-isolation'],
    ['interfaces/components/button', 'interfaces/features/cart/view', 'presentation-only'],
    [
      'interfaces/features/cart/view',
      'contexts/orders/ports/inbound/place.port',
      'interfaces-boundary',
    ],
    ['interfaces/features/cart/view', 'contexts/orders/contracts/cart.projection.contract', null],
    [
      'interfaces/features/cart/view',
      'contexts/orders/contracts/placed.integration-event',
      'ui-contract',
    ],
    ['interfaces/features/cart/view', 'composition/client/root.client', 'thin-client'],
    ['interfaces/app/handler.server', 'composition/server/root.server', 'no-raw-services'],
    ['shared/kernel/amount', domain, 'shared-boundary'],
    ['interfaces/app/view.client', 'composition/server/root.server', 'server-only'],
    ['interfaces/app/view.client', 'firebase-admin/app', 'server-sdk'],
    ['shared/kernel/one', 'shared/kernel/two', 'no-cycles'],
    ['shared/kernel/two', 'shared/kernel/one', 'no-cycles'],
    [reverse, domain, 'contracts-boundary'],
    [adapter, 'infrastructure/firebase/admin.server', null],
  ]
  const files = new Map()
  for (const [from, to] of edges) {
    const external = ['firebase-admin/app', '@line/bot-sdk', '@line/liff', 'grammy'].includes(to)
    if (!external && !files.has(to)) files.set(to, '')
    const specifier = external ? to : '@/' + to
    const statement = from === reverse ? 'import type {Value} from ' : 'import '
    files.set(from, (files.get(from) ?? '') + statement + JSON.stringify(specifier) + ';\n')
  }
  for (const [path, source] of files) {
    const file = 'src/' + path + '.ts'
    assert.ok(allowed(file, registry), file)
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
      .find((m) => m.source === 'src/' + from + '.ts')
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
  for (const path of ['tests', 'src/interfaces/app', 'src/composition/server', 'scripts'])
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
  for (const dir of ['orders/application', 'catalog/contracts'])
    mkdirSync(join(cwd, 'src/contexts', dir), { recursive: true })
  for (const file of ['item.query.contract', 'price-changed.integration-event'])
    writeFileSync(join(cwd, 'src/contexts/catalog/contracts/' + file + '.ts'), 'export {}')
  writeFileSync(
    join(cwd, 'src/contexts/orders/application/place.command.ts'),
    "import '../../catalog/contracts/item.query.contract'; import '../../catalog/contracts/price-changed.integration-event'",
  )
  const check = () =>
    spawnSync(process.execPath, ['scripts/check-structure.mjs'], {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, PATH: resolve('node_modules/.bin') + ':' + process.env.PATH },
    })
  writeFileSync(join(cwd, 'src/composition/server/root.server.ts'), 'export {}')
  const handler = join(cwd, 'src/interfaces/app/handler.server.ts')
  writeFileSync(handler, "import '../../composition/server/root.server'")
  const rejected = check()
  assert.equal(rejected.status, 1)
  assert.match(rejected.stderr, /no-raw-services/)
  writeFileSync(handler, 'export {}')
  const browser = join(cwd, 'tests/e2e')
  mkdirSync(browser)
  writeFileSync(join(browser, 'home.spec.ts'), "import '../../src/composition/server/root.server'")
  const invalidTest = check()
  assert.equal(invalidTest.status, 1)
  assert.match(invalidTest.stderr, /e2e-public-surface/)
  rmSync(join(browser, 'home.spec.ts'))
  const accepted = check()
  assert.equal(accepted.status, 0, accepted.stderr)
})
