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
  assert.match(result.stdout, /Gates: .*test:e2e firebase:exec/)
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
    /Gates: typecheck lint check:architecture test\s*$/,
  )
  assert.match(agent('plan', 'package.json').stdout, /Gates: check firebase:exec test:e2e/)
})
await test('focus resolves declarations and selects the matching contract', () => {
  const result = agent('focus', 'notification')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /Native AST declarations: .*notifications-notification.commands.ts/)
  assert.match(result.stdout, /Focused suites: .*notifications.test.ts/)
  assert.match(result.stdout, /Intent brief: @tanstack\/oracles#oracles-explore/)
})
