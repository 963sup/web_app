import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { createHash } from 'node:crypto'

function run(bin, args, optional = false) {
  const r = spawnSync(bin, args, { encoding: 'utf8', timeout: 20000 })
  if (r.status === 0) return r.stdout
  if (r.status === 1 && ['rg', 'ast-grep'].includes(bin) && !r.stderr) return ''
  if (optional) {
    console.error(bin + ' unavailable or failed, check manually')
    return ''
  }
  throw Error(bin + ' failed: ' + (r.error?.code ?? r.status))
}
const lines = (s) => s.split('\n').filter(Boolean)
const unique = (a) => [...new Set(a)]
const full = ['check', 'firebase:exec', 'test:e2e']
const [mode = 'plan', ...args] = process.argv.slice(2)
if (!['plan', 'focus', 'verify', 'full', 'pack'].includes(mode))
  throw Error('agent plan|verify [paths] / focus Symbol [paths] / pack paths / full')
const symbol = mode === 'focus' ? args.shift() : undefined
const tracked = run('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'])
  .split('\0')
  .filter(Boolean)
const changes = () =>
  unique(
    [
      ...run('git', ['diff', '--name-only', '-z', '--no-renames', 'HEAD']).split('\0'),
      ...run('git', ['ls-files', '--others', '--exclude-standard', '-z']).split('\0'),
    ].filter(Boolean),
  )
const valid = (p) =>
  (!existsSync(p) || realpathSync(p) === resolve(p)) &&
  /^[\w.][\w./$-]*$/.test(p) &&
  !p.split('/').includes('..') &&
  !/(^|\/)\.env/.test(p)
const paths = args.flatMap((arg) => {
  const p = arg.replace(/\/$/, '')
  const hits = tracked.filter((f) => f === p || f.startsWith(p + '/'))
  if (!valid(p) || !hits.length) throw Error('Expected a repository path')
  return hits
})
function show(label, items, n = 10) {
  if (items.length)
    console.log(
      label,
      items.slice(0, n).join(' '),
      items.length > n ? '+' + (items.length - n) : '',
    )
}
if (mode === 'pack') {
  const files = unique(paths)
  if (
    !files.length ||
    files.length > 8 ||
    files.some(
      (p) => !/^((src|tests)\/.*\.tsx?|scripts\/.*\.mjs)$/.test(p) || !valid(p) || p.includes('$'),
    )
  )
    throw Error('Pack 1–8 literal source files only')
  console.log(
    run('repomix', [
      '--compress',
      '--no-file-summary',
      '--no-directory-structure',
      '--stdout',
      '--include',
      files.join(','),
    ]).slice(0, 4000),
  )
  process.exit(0)
}
if (mode === 'focus') {
  if (!/^[A-Za-z_]\w{0,79}$/.test(symbol ?? '')) throw Error('Expected an identifier')
  const refs = lines(
    run('rg', [
      '-l',
      '-w',
      '-F',
      '--sort',
      'path',
      '-g',
      '*.{ts,tsx}',
      '--',
      symbol,
      'src',
      'tests',
    ]),
  )
  show('References:', refs)
  if (!refs.length && !paths.length) throw Error('No references')
  if (refs.length) {
    const calls = lines(
      run('ast-grep', [
        'run',
        '-p',
        symbol + '($$$)',
        '--files-with-matches',
        ...refs.slice(0, 40),
      ]),
    )
    show('Direct calls (sample):', calls)
    const { API } = await import('typescript/sync')
    const api = new API()
    const declarations = []
    try {
      for (const path of refs.slice(0, 40)) {
        if (!valid(path) || path.includes('/generated/')) continue
        const lease = api.createSourceFile(path, readFileSync(path, 'utf8'))
        try {
          for (const statement of lease.sourceFile.statements) {
            if (
              statement.name?.text === symbol ||
              statement.declarationList?.declarations.some((d) => d.name?.text === symbol)
            )
              declarations.push(path)
          }
        } finally {
          lease.dispose()
        }
      }
    } finally {
      api.close()
    }
    show('Native AST declarations:', unique(declarations))
    paths.push(...refs)
    if (existsSync('graphify-out/graph.json'))
      console.log(
        'Graph hint (may be stale):',
        run('graphify', ['explain', symbol], true).slice(0, 450),
      )
  }
}
const targets = unique([...paths, ...(mode === 'verify' || !paths.length ? changes() : [])])
if (mode !== 'full' && targets.some((p) => !valid(p))) throw Error('Unsupported path')
const matches = (re) => targets.some((p) => re.test(p))
const gates = new Set()
if (mode === 'full' || matches(/^(?!src\/|tests\/)|AGENTS\.md$/)) full.forEach((g) => gates.add(g))
if (matches(/\.tsx?$/))
  for (const g of ['typecheck', 'lint', 'check:architecture', 'test']) gates.add(g)
if (matches(/\.tsx$|^src\/interfaces\/|^tests\/e2e\//)) gates.add('test:e2e')
if (
  matches(
    /server\.|firebase|governance|^tests\/integration|^src\/(modules|platform|infrastructure)\//,
  )
)
  gates.add('firebase:exec')
const plan = gates.has('check') ? full : [...gates]
if (mode === 'plan' || mode === 'focus') {
  const docs = new Set()
  const packages = new Set()
  for (const p of targets) {
    for (let d = dirname(p); d !== '.'; d = dirname(d)) {
      const doc = d + '/AGENTS.md'
      if (tracked.includes(doc)) docs.add(doc)
    }
    if (/\.tsx?$/.test(p) && existsSync(p)) {
      for (const m of readFileSync(p, 'utf8').matchAll(/['"](@tanstack\/[\w-]+)['"]/g))
        packages.add(m[1])
    }
  }
  if ([...packages].some((name) => name.startsWith('@tanstack/ai-'))) packages.add('@tanstack/ai')
  if (matches(/oracles|governance|\/domain\//)) packages.add('@tanstack/oracles')
  show('Targets:', targets)
  for (const doc of [...docs].sort((a, b) => a.localeCompare(b)))
    console.log(doc, createHash('sha256').update(readFileSync(doc)).digest('hex').slice(0, 12))
  if (matches(/(ai[.]server|routes\/ai[.]|infrastructure\/ai\/|oracles\/ai[.])/))
    packages.add('@tanstack/ai')
  if (matches(/modules\/[^/]+\/(domain|application)\//)) packages.add('@tanstack/oracles')
  const suites = unique(
    targets.flatMap((p) => {
      const name = p.match(/^(?:src\/modules\/|tests\/(?:integration|oracles)\/)([a-z-]+)/)?.[1]
      if (!name) return []
      return tracked.filter((x) => x.startsWith('tests/') && x.endsWith('/' + name + '.test.ts'))
    }),
  )
  show('Focused suites:', suites, 6)
  if (packages.size) {
    const { skills } = JSON.parse(run('intent', ['list', '--json']))
    if (mode === 'focus') {
      const preferred = packages.has('@tanstack/oracles')
        ? 'oracles-explore'
        : packages.has('@tanstack/ai')
          ? 'ai-core'
          : 'react-router'
      const skill = skills.find((s) => packages.has(s.packageName) && s.skillName === preferred)
      if (skill && /^@tanstack\/[a-z-]+#[a-z-]+$/.test(skill.use)) {
        const brief = run('intent', ['load', skill.use])
        console.log(
          'Intent brief:',
          skill.use,
          brief
            .replace(/^---[\s\S]*?\n---\s*/, '')
            .trim()
            .slice(0, 500),
        )
      }
    }
    show(
      'Intent (load only relevant IDs):',
      skills
        .filter((s) => packages.has(s.packageName))
        .sort((a, b) => Number(!b.skillName.includes('/')) - Number(!a.skillName.includes('/')))
        .map((s) => s.use),
      8,
    )
  }
}
console.log('Gates:', plan.join(' ') || 'none')
if (mode === 'verify' || mode === 'full') {
  if (!plan.length) throw Error('No checks selected')
  for (const gate of plan) {
    const extra =
      gate === 'firebase:exec'
        ? ['pnpm test:integration --maxWorkers=1']
        : gate === 'test:e2e'
          ? ['--workers=1']
          : []
    const result = spawnSync('pnpm', [gate, ...extra], {
      stdio: 'inherit',
      env: { ...process.env, AI_ALLOW_EXTERNAL_CALLS: 'false', WEB_APP_OPENAI_API_KEY: '' },
    })
    if (result.status !== 0) process.exit(result.status || 1)
  }
}
