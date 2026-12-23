import { readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { allowed, validateUsage } from '../architecture.config.mjs'

for (const root of ['src', 'tests']) {
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue
    const path = (entry.parentPath + '/' + entry.name).replaceAll('\\', '/')
    if (entry.isSymbolicLink() || !allowed(path)) {
      console.error('Unregistered path or invalid filename: ' + path)
      process.exitCode = 1
    }
  }
}

if (!process.exitCode) {
  const run = spawnSync(
    'depcruise',
    ['src', 'tests', '--config', '.dependency-cruiser.mjs', '-T', 'json'],
    {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    },
  )
  if (run.error) throw run.error
  if (run.stderr) process.stderr.write(run.stderr)
  const { modules, summary } = JSON.parse(run.stdout)
  for (const { from, to, rule } of summary.violations) console.error(rule.name, from, '->', to)
  if (run.status !== 0 || summary.violations.length) process.exitCode = 1
  else validateUsage(modules)
}
