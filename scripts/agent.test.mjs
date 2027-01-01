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
