import { limits, measure, rankFiles, regressions } from '../tooling/complexity.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

function agent(...args) {
  return spawnSync(process.execPath, ['scripts/agent.mjs', ...args], { encoding: 'utf8' })
}
await test('coalesce shared instructions and combine UI and integration checks', () => {
  const result = agent(
    'plan',
    'tests/e2e/ai.spec.ts',
    'tests/integration/ai.test.ts',
    'tests/e2e/ai.spec.ts',
  )
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout.split('tests/AGENTS.md').length, 2)
  assert.match(result.stdout, /Gates: .*firebase:exec test:e2e/)
})
await test('reject sensitive, out-of-tree and ambiguous input before dispatch', () => {
  for (const args of [
    ['pack', '.env'],
    ['plan', '../package.json'],
    ['focus', '--help'],
    ['pack', 'src'],
    ['unknown'],
  ])
    assert.equal(agent(...args).status, 1)
})
await test('shared code uses static and unit gates, config selects all gates', () => {
  assert.match(
    agent('plan', 'src/shared/primitives/handle.ts').stdout,
    /Gates: typecheck lint format:check check:architecture test\s*$/,
  )
  assert.match(
    agent('plan', 'package.json').stdout,
    /Gates: build typecheck lint format:check check:architecture test/,
  )
})
await test('scope documentation and presentation without starting unrelated services', () => {
  for (const path of ['README.md', 'src/modules/AGENTS.md', 'scripts/agent.mjs'])
    assert.match(agent('plan', path).stdout, /Gates: check:architecture\s*$/)
  const ui = agent('plan', 'src/modules/workforce/presentation')
  assert.match(ui.stdout, /Gates: typecheck lint format:check check:architecture test\s*$/)
  assert.doesNotMatch(ui.stdout, /Intent|Policy:/)
  assert.doesNotMatch(
    agent('plan', 'src/modules/workforce/adapters').stdout,
    /firebase:exec|test:e2e/,
  )
})
await test('focus resolves declarations and selects the matching contract', () => {
  const result = agent('focus', 'notification')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /Native AST declarations: .*notifications-notification.commands.ts/)
  assert.match(result.stdout, /Focused suites: .*notifications.test.ts/)
  assert.doesNotMatch(result.stdout, /Intent|Policy:/)
})
await test('scoped refactor discovers consumers outside the text scope without editing', () => {
  const result = agent(
    'focus',
    '--task=refactor',
    'changeStatus',
    'src/interfaces/web/governance.server.ts',
  )
  assert.equal(result.status, 0, result.stderr)
  assert.doesNotMatch(result.stdout.split('\n')[0], /tests\//)
  assert.match(result.stdout, /LSP references: .*tests\/integration\/governance.test.ts/)
  assert.match(result.stdout, /^AGENTS.md [a-f0-9]{12}/m)
})
await test('policy stages load only the requested Oracle brief', () => {
  for (const phase of ['explore', 'design', 'review', 'evaluate-review']) {
    const result = agent('plan', '--task=' + phase, 'src/interfaces/web/governance.server.ts')
    assert.equal(result.status, 0, result.stderr)
    assert.ok(result.stdout.includes('Intent brief: @tanstack/oracles#oracles-' + phase))
    assert.equal(result.stdout.match(/Intent brief:/g)?.length, 1)
  }
})
await test('framework work prioritizes installed AI skills; invalid dispatch fails closed', () => {
  const result = agent('plan', '--task=framework', 'tests/oracles/ai.test.ts')
  assert.match(result.stdout, /Intent brief: @tanstack\/ai#ai-core/)
  for (const args of [
    ['plan', '--task=refactor'],
    ['verify', '--task=review'],
    ['focus', '--task=unknown', 'notification'],
    ['focus', 'changeStatus', 'src/shared'],
  ])
    assert.equal(agent(...args).status, 1)
})
await test('semantic focus prioritizes direct tests and leaves graph traversal opt-in', () => {
  const r = agent('focus', 'parseBotCommand', 'src/interfaces/messaging/bot-command.server.ts')
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /Language Service references: .*tests\/unit\/bot.test.ts/)
  assert.match(r.stdout, /Focused suites: tests\/unit\/bot.test.ts/)
  assert.doesNotMatch(r.stdout, /Graph hint|Node: |Text hits/)
})
await test('symbol pack returns a whole declaration or an explicit budget error', () => {
  const args = ['--symbol=parseBotCommand', 'src/interfaces/messaging/bot-command.server.ts']
  const short = agent('pack', '--budget=1', ...args)
  assert.equal(short.status, 1)
  assert.equal(short.stdout, '')
  const budget = short.stderr.match(/Need (--budget=\d+)/)
  assert.ok(budget)
  const r = agent('pack', budget[1], ...args)
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /export function parseBotCommand[\s\S]*\}\s*$/)
  assert.doesNotMatch(r.stdout, /function botHelpText/)
})
await test('complexity checks reject new duplicates, longer bodies and additional branches', () => {
  const path = 'src/modules/demo/domain/demo.ts'
  const scan = (n, copies = 1) =>
    measure([path], () =>
      Array.from(
        { length: copies },
        (_, i) => 'function f' + i + '(x){' + 'if(x) return x;\n'.repeat(n) + '}',
      ).join('\n'),
    )
  const base = limits(scan(20))
  assert.deepEqual(regressions(limits(scan(19)), base), [])
  assert.match(regressions(limits(scan(21)), base).join(), /branches/)
  assert.match(regressions(limits(scan(20, 2)), base).join(), /duplicate/)
  assert.match(regressions(limits(scan(301)), base).join(), /lines/)
  assert.deepEqual(regressions(base, base), [])
})
await test('AST separates nested branches and deduplicates cross-module imports', () => {
  const report = measure(
    ['src/modules/a/domain/a.ts'],
    () => `import {b} from '../../b/contracts'
 import {c} from '@/modules/b/contracts'
 function outer(){if(b)return c;function inner(){${'if(c)return b;'.repeat(19)}}}`,
  )
  assert.deepEqual(report.edges, ['a -> b'])
  assert.deepEqual(report.hotspots, [])
  assert.equal(report.functions, 2)
})
await test('semantic context refuses over-budget output without partial text', () => {
  const r = agent(
    'focus',
    '--budget=1',
    'parseBotCommand',
    'src/interfaces/messaging/bot-command.server.ts',
  )
  assert.equal(r.status, 1)
  assert.equal(r.stdout, '')
  assert.match(r.stderr, /Need --budget=\d+/)
})
await test('graph ranking distinguishes same-name paths and counts undirected extracted neighbors once', () => {
  const paths = ['src/a/index.ts', 'src/b/index.ts', 'src/c/index.ts']
  const nodes = paths.map((source_file, id) => ({
    id,
    source_file,
    label: 'index.ts',
    source_location: 'L1',
    community: 1,
  }))
  const links = [
    { source: 0, target: 1, confidence: 'EXTRACTED' },
    { source: 1, target: 0, confidence: 'EXTRACTED' },
    { source: 0, target: 2, confidence: 'INFERRED' },
  ]
  const rows = rankFiles({ nodes, links }, paths, [{ path: paths[1] }])
  assert.deepEqual(
    rows.map((r) => [r.path, r.degree, r.neighbors]),
    [
      [paths[1], 2, 1],
      [paths[0], 3, 1],
      [paths[2], 1, 0],
    ],
  )
})
