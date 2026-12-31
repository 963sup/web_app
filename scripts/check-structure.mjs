import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import {
  allowed,
  compositionRouteRule,
  routeUiRule,
  shadcnControlRule,
  validateCollectionAccess,
  validateUsage,
} from '../architecture.config.mjs'

for (const root of ['src', 'tests']) {
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue
    const path = (entry.parentPath + '/' + entry.name).replaceAll('\\', '/')
    if (root === 'src' && !entry.isSymbolicLink() && /[.]tsx?$/.test(path))
      validateCollectionAccess(path, readFileSync(path, 'utf8'))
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
  if (!run.stdout) throw Error('dependency-cruiser produced no graph')
  const { modules, summary } = JSON.parse(run.stdout)
  for (const { from, to, rule } of summary.violations) console.error(rule.name, from, '->', to)
  if (run.status !== 0 || summary.violations.length) process.exitCode = 1
  else {
    validateUsage(modules)
    if (process.argv.includes('--check-docs') || process.argv.includes('--write-docs')) {
      const { synchronize } = await import('./architecture-docs.mjs')
      const path = 'ARCHITECTURE.md'
      const current = readFileSync(path, 'utf8')
      const expected = synchronize(current, modules)
      if (current !== expected) {
        if (process.argv.includes('--write-docs')) writeFileSync(path, expected)
        else throw Error('Architecture drift. Review imports and run pnpm architecture:sync')
      }
    }
  }
}

if (!process.exitCode && !process.argv.includes('--write-docs')) {
  const excludedRouteUi = new Set(['__root.tsx', '-shell.tsx', '-appearance.ts'])
  const routeFiles = existsSync('src/interfaces/routes')
    ? readdirSync('src/interfaces/routes')
        .filter((file) => /[.]tsx?$/.test(file) && !excludedRouteUi.has(file))
        .map((file) => 'src/interfaces/routes/' + file)
    : []
  const compositionFiles = ['index', '$owner.index', 'explore']
    .map((name) => 'src/interfaces/routes/' + name + '.tsx')
    .filter((file) => existsSync(file))
  const scans = [
    [shadcnControlRule, ['src/interfaces/routes', 'src/modules']],
    [routeUiRule, routeFiles],
    [compositionRouteRule, compositionFiles],
  ]
  for (const [rule, targets] of scans) {
    if (!targets.length) continue
    const run = spawnSync(
      'ast-grep',
      ['scan', '--inline-rules', JSON.stringify(rule), ...targets],
      { stdio: 'inherit' },
    )
    if (run.error) throw run.error
    if (run.status !== 0) process.exitCode = 1
  }
}
