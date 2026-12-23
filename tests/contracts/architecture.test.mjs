import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { allowed, validateRegistry } from '../../architecture.config.mjs'
import config, { boundaries } from '../../.dependency-cruiser.mjs'

const registry = {
  orders: { purpose: 'Place orders', owns: ['order'], dependsOn: ['catalog'] },
  catalog: { purpose: 'List products', owns: ['product'], dependsOn: [] },
}
await test('paths and ownership fail closed', () => {
  validateRegistry(registry)
  for (const path of [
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
    'src/interfaces/components/ui/button.tsx',
    'src/interfaces/routes/$id.tsx',
    'src/contexts/orders/ports/inbound/order.port.ts',
  ]) {
    assert.equal(allowed(path, registry), true, path)
  }
  for (const change of [
    { owns: ['product'] },
    { dependsOn: ['missing'] },
    { dependsOn: ['orders'] },
    { purpose: '' },
  ]) {
    assert.throws(() =>
      validateRegistry({ ...registry, orders: { ...registry.orders, ...change } }),
    )
  }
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
  const contract = 'contexts/catalog/contracts/item.contract'
  const reverse = 'contexts/orders/contracts/order.contract'
  const target = 'contexts/catalog/domain/item.entity'
  const edges = [
    ['contexts/orders/ports/inbound/place.port', domain, 'inbound-boundary'],
    ['contexts/orders/ports/outbound/store.port', command, 'outbound-boundary'],
    ['contexts/orders/adapters/inbound/form.adapter', adapter, 'inputAdapter-boundary'],
    [adapter, command, 'outputAdapter-boundary'],
    ['infrastructure/logging.server', domain, 'infrastructure-boundary'],
    ['composition/root.server', 'interfaces/routes/index', 'composition-boundary'],
    ['interfaces/routes/index', domain, 'interfaces-boundary'],
    [domain, command, 'domain-boundary'],
    [domain, 'infrastructure/firebase.server', 'domain-boundary'],
    [domain, 'firebase-admin/app', 'domain-boundary'],
    [command, adapter, 'application-boundary'],
    [command, target, 'private-context'],
    [contract, reverse, 'context-catalog'],
    [command, contract, null],
    ['shared/kernel/amount', domain, 'shared-boundary'],
    ['interfaces/app/view.client', 'composition/root.server', 'server-only'],
    ['interfaces/app/view.client', 'firebase-admin/app', 'server-sdk'],
    ['shared/kernel/one', 'shared/kernel/two', 'no-cycles'],
    ['shared/kernel/two', 'shared/kernel/one', 'no-cycles'],
    [reverse, domain, 'contracts-boundary'],
    [adapter, 'infrastructure/firebase.server', null],
  ]
  const files = new Map()
  for (const [from, to] of edges) {
    const external = to === 'firebase-admin/app'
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
