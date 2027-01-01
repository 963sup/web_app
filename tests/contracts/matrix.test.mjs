import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { synchronize } from '../../scripts/architecture-docs.mjs'
import { allowed, layers } from '../../architecture.config.mjs'
import config, { boundaries } from '../../.dependency-cruiser.mjs'

const registry = {
  orders: { purpose: 'Purchase', owns: ['order'], decides: ['place'], consumes: [] },
}
const context = 'modules/orders/'
const sample = {
  domain: context + 'domain/orders-NAME.entities',
  dtos: context + 'application/orders-NAME.dtos',
  ports: context + 'ports/orders-NAME.ports',
  application: context + 'application/orders-NAME.queries',
  inputAdapter: context + 'adapters/orders-NAME.inbound',
  outputAdapter: context + 'adapters/orders-NAME.outbound',
  presentation: context + 'presentation/orders-NAME.schemas',
  moduleInfra: context + 'infrastructure/orders-NAME.di',
  platform: 'platform/request/NAME.contract',
  infrastructure: 'infrastructure/firebase/NAME.server',
  wiring: 'interfaces/line/webhook/NAME.server',
  shared: 'shared/kernel/NAME',
  interfaces: 'interfaces/routes/NAME.server',
  shadcn: 'interfaces/shadcn/NAME',
}
const forms = {
  direct: (id, path) => 'import {value as ' + id + "} from '" + path + "'; void " + id,
  type: (id, path) => 'import type {Value as ' + id + "} from '" + path + "'",
  lazy: (_, path) => "void import('" + path + "')",
  relay: (id, path) => 'export {value as ' + id + "} from '" + path + "'",
}
const pathFor = (layer, name) => 'src/' + sample[layer].replace('NAME', name) + '.ts'
// Fixed entry filenames cannot be used as per-form source fixtures.
const entries = ['ui', 'contracts', 'policy', 'server']
const ids = Object.keys(layers).filter((id) => !entries.includes(id))

await test('all layer pairs and import forms match the graph policy', (t) => {
  assert.deepEqual([...Object.keys(sample), ...entries].sort(), Object.keys(layers).sort())
  const cwd = mkdtempSync(join(tmpdir(), 'web-matrix-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  copyFileSync('tsconfig.json', join(cwd, 'tsconfig.json'))
  function write(file, code) {
    assert.ok(allowed(file, registry), file)
    mkdirSync(dirname(join(cwd, file)), { recursive: true })
    writeFileSync(join(cwd, file), code)
  }
  const cases = []
  for (const target of ids)
    write(pathFor(target, 'target'), 'export const value=1; export type Value=number')
  for (const from of ids)
    for (const [form, statement] of Object.entries(forms)) {
      const source = pathFor(from, form)
      write(
        source,
        ids
          .map((to) => {
            const target = pathFor(to, 'target')
            // Infrastructure can only use a port. This fixture targets a public request contract.
            const permit =
              layers[from][2].includes(to) &&
              (to !== 'platform' || (form === 'type' && from !== 'infrastructure'))
            cases.push({ source, target, permit, form, from, to })
            return statement(to, '@/' + target.slice(4, -3))
          })
          .join(';\n'),
      )
    }
  for (const entry of entries) {
    const target = 'src/modules/orders/' + entry + '.ts'
    write(target, 'export const value=1; export type Value=number')
    for (const [form, statement] of Object.entries(forms)) {
      for (const from of ['wiring', 'interfaces']) {
        const source = pathFor(from, entry + '-' + form)
        const permit = layers[from][2].includes(entry)
        cases.push({ source, target, permit, form, from, to: entry })
        write(source, statement('surface', '@/' + target.slice(4, -3)))
      }
    }
  }
  function compare(forbidden) {
    writeFileSync(
      join(cwd, 'rules.mjs'),
      'export default ' + JSON.stringify({ ...config, forbidden }),
    )
    const run = spawnSync(
      resolve('node_modules/.bin/depcruise'),
      ['src', '--config', 'rules.mjs', '-T', 'json'],
      { cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
    )
    assert.ok(run.stdout, run.stderr)
    const graph = new Map(JSON.parse(run.stdout).modules.map((m) => [m.source, m.dependencies]))
    return cases.filter(({ source, target, permit, form }) => {
      const edge = graph.get(source)?.find((dep) => dep.resolved === target)
      assert.ok(edge && !edge.couldNotResolve, source + ' -> ' + target)
      if (form === 'type') assert.ok(edge.dependencyTypes.includes('type-only'))
      if (form === 'lazy') assert.ok(edge.dynamic)
      return edge.valid !== permit
    })
  }
  const rules = boundaries(registry)
  assert.deepEqual(compare(rules), [])
  t.diagnostic(cases.length + ' graph edges, ' + cases.filter((c) => c.permit).length + ' allowed')
  // Mutate the compiled enforcement, never the independent expectations.
  const widened = compare(rules.filter((r) => r.name !== 'domain-boundary'))
  assert.ok(widened.some((c) => c.from === 'domain' && c.to === 'application' && !c.permit))
  const narrowed = compare([
    ...rules,
    {
      name: 'mutant',
      severity: 'error',
      from: { path: '^src/modules/orders/application/.*[.]queries[.]ts$' },
      to: { path: '^src/modules/orders/domain/' },
    },
  ])
  assert.equal(narrowed.filter((c) => c.permit).length, Object.keys(forms).length)
})

await test('documentation responds to real imports and rejects drift', () => {
  const base = 'before\n<!-- architecture:begin -->\n<!-- architecture:end -->\nafter'
  const graph = [
    {
      source: 'src/interfaces/line/webhook/root.server.ts',
      dependencies: [{ resolved: 'src/infrastructure/firebase/admin.server.ts' }],
    },
  ]
  const rendered = synchronize(base, graph)
  assert.match(rendered, /interfaces --> infrastructure/)
  assert.match(rendered, /interfaces -[.]-> platform/)
  assert.equal(synchronize(rendered, graph), rendered)
  assert.notEqual(synchronize(rendered, []), rendered)
  assert.equal(synchronize(rendered.replace('domain、shared', 'shared'), graph), rendered)
  assert.throws(() => synchronize(base + base, graph), /markers/)
  assert.throws(
    () =>
      synchronize(base, [
        { source: 'src/shared/kernel/key.ts', dependencies: [{ resolved: graph[0].source }] },
      ]),
    /Undocumented/,
  )
})
