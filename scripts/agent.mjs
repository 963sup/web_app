import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, relative, resolve } from 'node:path'
import { createHash } from 'node:crypto'

function run(bin, args, timeout = 20000) {
  const r = spawnSync(bin, args, { encoding: 'utf8', timeout })
  if (r.status === 0) return r.stdout
  if (r.status === 1 && bin === 'rg' && !r.stderr) return ''
  throw Error(bin + ' failed: ' + (r.error?.code ?? r.status))
}
const lines = (s) => s.split('\n').filter(Boolean)
const unique = (a) => [...new Set(a)]
const full = ['check', 'firebase:exec', 'test:e2e']
const [mode = 'plan', ...args] = process.argv.slice(2)
if (!['plan', 'focus', 'verify', 'full', 'pack', 'metrics', 'unused'].includes(mode))
  throw Error(
    'agent plan|verify [paths] / focus Symbol [paths] / pack paths / metrics [--check|--baseline|--graph] / unused / full',
  )
const task = args[0]?.startsWith('--task=') ? args.shift().slice(7) : 'auto'
if (
  ![
    'auto',
    'refactor',
    'impact',
    'explore',
    'design',
    'review',
    'evaluate-review',
    'framework',
  ].includes(task) ||
  (task !== 'auto' && !['plan', 'focus'].includes(mode)) ||
  (['refactor', 'impact'].includes(task) && mode !== 'focus')
)
  throw Error('Invalid task or mode')
const cache = new Map()
function read(p) {
  if (!cache.has(p)) cache.set(p, readFileSync(p, 'utf8'))
  return cache.get(p)
}
const budget =
  ['pack', 'focus'].includes(mode) && args[0]?.startsWith('--budget=')
    ? Number(args.shift().slice(9))
    : 4096
const symbol =
  mode === 'focus'
    ? args.shift()
    : mode === 'pack'
      ? args[0]?.match(/^--symbol=(.+)$/)?.[1]
      : undefined
if (mode === 'pack' && symbol) args.shift()
if ((mode === 'focus' || symbol) && !/^[A-Za-z_]\w{0,79}$/.test(symbol ?? ''))
  throw Error('Expected an identifier')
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
if (mode === 'metrics') {
  if (
    args[0] !== '--graph' &&
    (args.length > 1 || (args.length && !['--check', '--baseline'].includes(args[0])))
  )
    throw Error('Invalid metrics option')
  const { measure, limits, regressions, rankFiles } = await import('../tooling/complexity.mjs')
  const files = tracked
    .filter(
      (p) =>
        /^src\/.*\.tsx?$/.test(p) &&
        existsSync(p) &&
        !p.includes('/generated/') &&
        !p.endsWith('.gen.ts'),
    )
    .sort()
  if (!files.length || files.some((p) => !valid(p))) throw Error('Invalid source tree')
  const metrics = measure(files, read)
  const current = limits(metrics)
  if (args[0] === '--graph') {
    const requested = args.slice(1)
    if (requested.some((p) => !files.includes(p))) throw Error('Expected literal source files')
    run('graphify', ['update', '.'], 120000)
    const graph = JSON.parse(read('graphify-out/graph.json'))
    const ranked = rankFiles(graph, requested.length ? unique(requested) : files, metrics.hotspots)
    if (requested.length && ranked.length !== unique(requested).length)
      throw Error('Missing Graphify file nodes')
    if (!ranked.length) throw Error('Empty Graphify ranking')
    if (!requested.length) console.log('Graph coverage:', ranked.length, '/', files.length)
    console.log('path | degree | neighbor files | community | AST hotspots')
    for (const r of requested.length ? ranked : ranked.slice(0, 20))
      console.log([r.path, r.degree, r.neighbors, r.community, r.hotspots].join(' | '))
  } else if (args[0] === '--check') {
    const failures = regressions(current, JSON.parse(read('tooling/complexity.json')))
    console.log(
      metrics.files,
      'files,',
      metrics.functions,
      'functions,',
      metrics.edges.length,
      'module edges,',
      Object.keys(metrics.duplicates).length,
      'duplicate groups',
    )
    if (failures.length) throw Error('Complexity regression\n' + failures.join('\n'))
  } else console.log(JSON.stringify(args.length ? current : metrics, null, 2))
  await new Promise((resolveDone) => process.stdout.write('', resolveDone))
  process.exit(0)
}
if (mode === 'unused') {
  if (args.length) throw Error('Unexpected arguments')
  const result = spawnSync('knip', ['--no-progress', '--reporter', 'json'], {
    encoding: 'utf8',
    timeout: 120000,
  })
  if (result.status !== 0 && result.status !== 1) throw Error('Knip failed')
  const { issues } = JSON.parse(result.stdout)
  for (const issue of issues) {
    console.log(JSON.stringify(issue))
    for (const item of [...(issue.exports ?? []), ...(issue.types ?? [])]) {
      if (!tracked.includes(issue.file) || !valid(issue.file) || !/^[A-Za-z_]\w*$/.test(item.name))
        continue
      const child = spawnSync(
        process.execPath,
        ['scripts/agent.mjs', 'focus', item.name, issue.file],
        { stdio: 'inherit' },
      )
      if (child.status !== 0) console.error('Unresolved:', item.name)
    }
  }
  console.log('Knip issues:', issues.length)
  process.exit(result.status)
}
const paths = args.flatMap((arg) => {
  const p = arg.replace(/\/$/, '')
  const hits = tracked.filter((f) => f === p || f.startsWith(p + '/'))
  if (!valid(p) || !hits.length) throw Error('Expected a repository path')
  return hits
})
const output = []
function report(...parts) {
  output.push(parts.join(' '))
}
async function emit(body, scope) {
  if (!Number.isSafeInteger(budget) || budget < 1) throw Error('Expected positive token budget')
  const { countTokens } = await import('gpt-tokenizer/encoding/o200k_base')
  const tokens = countTokens(body + '\n')
  if (tokens > budget) throw Error('Omitted ' + scope + '. Need --budget=' + tokens)
  console.error(tokens + ' / ' + budget + ' tokens (o200k_base)')
  console.log(body)
}
function show(label, items, n = 10) {
  if (items.length)
    report(label, items.slice(0, n).join(' '), items.length > n ? '+' + (items.length - n) : '')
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
  const body = symbol
    ? (await declarations(files))
        .map((d) => d.path + ':' + (d.line + 1) + '\n' + d.source)
        .join('\n')
    : run('repomix', [
        '--compress',
        '--no-file-summary',
        '--no-directory-structure',
        '--stdout',
        '--include',
        files.join(','),
      ])
  if (!body.trim()) throw Error('No matching declaration or content')
  await emit(body, files.join(', ') + ' (' + (symbol || 'Repomix') + ')')
  await new Promise((resolveDone) => process.stdout.write('', resolveDone))
  process.exit(0)
}
async function declarations(files) {
  const { API } = await import('typescript/sync')
  const api = new API()
  const result = []
  try {
    function declaration(statement) {
      return statement.name?.text === symbol
        ? statement.name
        : statement.declarationList?.declarations.find((d) => d.name?.text === symbol)?.name
    }
    for (const path of files) {
      if (!valid(path) || path.includes('/generated/')) continue
      const text = read(path)
      using lease = api.createSourceFile(path, text)
      for (const statement of lease.sourceFile.statements) {
        const name = declaration(statement)
        if (!name) continue
        const prefix = text.slice(0, name.end - symbol.length).split('\n')
        result.push({
          path,
          line: prefix.length - 1,
          character: prefix.at(-1).length,
          source: text.slice(statement.pos, statement.end).trim(),
        })
      }
    }
    if (mode === 'focus' && task !== 'refactor' && result.length === 1) {
      const [d] = result
      const file = resolve(d.path)
      const project = api.createSnapshot({ openFiles: [file] }).getDefaultProjectForFile(file)
      const node = project?.program.getSourceFile(file)?.statements.map(declaration).find(Boolean)
      if (node) {
        const groups = project.languageService.getReferencedSymbolsForNode(node, node.end - 1)
        d.refs = unique(
          groups
            .flatMap((g) => g.references.map((r) => relative(process.cwd(), r.path)))
            .filter((p) => tracked.includes(p) && valid(p)),
        )
      }
    }
    return result
  } finally {
    api.close()
  }
}
let label = 'Targets:'
if (mode === 'focus') {
  const hits = lines(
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
      ...unique(args.length ? args : ['src', 'tests']),
    ]),
  )
  if (!hits.length) throw Error('No references')
  const defs = await declarations(hits)
  show(
    'Native AST declarations:',
    defs.map((d) => d.path + ':' + (d.line + 1)),
  )
  const [d] = defs
  let refs = defs.at(0)?.refs
  if (task === 'refactor') {
    if (defs.length !== 1) throw Error('Scope to one top-level declaration')
    refs = await consumers(d.path, { line: d.line, character: d.character })
    if (!refs.includes(d.path)) throw Error('Unresolved declaration')
  }
  label =
    task === 'refactor'
      ? 'LSP references:'
      : refs?.length
        ? 'Language Service references:'
        : 'Text candidates:'
  paths.splice(0, paths.length, ...(refs?.length ? unique([d.path, ...refs]) : hits))
  if (refs?.length) {
    const dependents = paths.filter((p) => p !== d.path)
    const tests = dependents.filter((p) => p.startsWith('tests/')).length
    const modules = unique(
      dependents.map((p) => p.match(/^src\/modules\/([^/]+)/)?.[1]).filter(Boolean),
    )
    report(
      'Impact:',
      dependents.length,
      'consumer files,',
      tests,
      'tests,',
      modules.length,
      'business modules',
    )
  }
  if (task === 'impact') {
    const graph = 'graphify-out/graph.json'
    const graphTime = existsSync(graph) ? statSync(graph).mtimeMs : 0
    const stale =
      !existsSync(graph) ||
      tracked.some(
        (p) =>
          /^(src|tests)\/.*\.tsx?$/.test(p) &&
          valid(p) &&
          (!existsSync(p) || statSync(p).mtimeMs > graphTime),
      )
    if (stale) {
      run('graphify', ['update', '.'], 120000)
      if (!existsSync(graph) || statSync(graph).mtimeMs <= graphTime)
        throw Error('Graph refresh not confirmed')
    }
    report(run('graphify', ['explain', symbol]))
  }
}
const targets = unique(paths.length || mode === 'full' ? paths : changes())
if (mode !== 'full' && targets.some((p) => !valid(p))) throw Error('Unsupported path')
const code = targets.filter((p) => !p.endsWith('.md'))
const matches = (re) => code.some((p) => re.test(p))
const gates = new Set()
const source = matches(/\.tsx?$/)
const needsBuild =
  (source &&
    mode === 'verify' &&
    (!existsSync('src/routeTree.gen.ts') ||
      !existsSync('src/interfaces/i18n/generated/messages.js'))) ||
  matches(/^(?:package[.]json|pnpm-lock[.]yaml|vite[.]config|tsconfig|src\/interfaces\/routes\/)/)
if (needsBuild) gates.add('build')
else if (matches(/^(?:messages|project[.]inlang)\//)) gates.add('i18n:compile')
if (source || needsBuild || gates.size) {
  for (const g of ['typecheck', 'lint', 'format:check', 'check:architecture', 'test']) gates.add(g)
}
if (targets.length !== code.length || matches(/(?:architecture|[.]mjs$|^scripts\/)/))
  gates.add('check:architecture')
if (matches(/^tests\/integration\//)) gates.add('firebase:exec')
if (matches(/^tests\/e2e\//)) gates.add('test:e2e')
const plan = mode === 'full' ? full : gates.size ? [...gates] : targets.length ? ['check'] : []
if (mode === 'plan' || mode === 'focus') {
  const docs = new Set(['AGENTS.md'])
  const policy = ['explore', 'design', 'review', 'evaluate-review'].includes(task)

  const packages = new Set()
  for (const p of targets) {
    for (let d = dirname(p); d !== '.'; d = dirname(d)) {
      const doc = d + '/AGENTS.md'
      if (tracked.includes(doc) && existsSync(doc) && valid(doc)) docs.add(doc)
    }
    if (task === 'framework' && /\.tsx?$/.test(p) && existsSync(p)) {
      for (const m of read(p).matchAll(/['"](@tanstack\/[\w-]+)['"]/g)) packages.add(m[1])
    }
  }
  show(label, targets)
  for (const doc of [...docs].sort((a, b) => a.localeCompare(b)))
    report(doc, createHash('sha256').update(readFileSync(doc)).digest('hex').slice(0, 12))
  const suites = unique([
    ...targets.filter((p) => /^tests\/.*\.(test|spec)\.tsx?$/.test(p)),
    ...targets.flatMap((p) => {
      const name = p.match(/^(?:src\/modules\/|tests\/(?:integration|oracles)\/)([a-z-]+)/)?.[1]
      if (!name) return []
      return tracked.filter((x) => x.startsWith('tests/') && x.endsWith('/' + name + '.test.ts'))
    }),
  ])
  show('Focused suites:', suites, suites.length)
  if (policy || task === 'framework') {
    const ai =
      matches(/(ai[.]server|routes\/ai[.]|infrastructure\/ai\/|oracles\/ai[.])/) ||
      [...packages].some((name) => name.startsWith('@tanstack/ai'))
    if (ai) packages.add('@tanstack/ai')
    const preferred = policy ? 'oracles-' + task : ai ? 'ai-core' : 'react-router'
    const { skills } = JSON.parse(run('intent', ['list', '--json']))
    const candidates = skills.filter((s) =>
      policy
        ? s.packageName === '@tanstack/oracles'
        : packages.has(s.packageName) && s.packageName !== '@tanstack/oracles',
    )
    const skill =
      candidates.find((s) => s.skillName === preferred) ??
      (!policy && candidates.find((s) => s.packageName === '@tanstack/' + s.skillName))
    if (policy && !skill) throw Error('Required Oracle skill unavailable')
    if (skill && /^@tanstack\/[a-z-]+#[a-z-]+$/.test(skill.use)) {
      const brief = run('intent', ['load', skill.use])
      const summary =
        brief.match(/^description:\s*['"]?(.+)/m)?.[1] ??
        brief.replace(/^---[\s\S]*?\n---\s*/, '').trim()
      report(
        'Intent brief:',
        skill.use,
        summary.length > 360 ? summary.slice(0, 360) + '… [excerpt]' : summary,
      )
    }
  }
}
report('Gates:', plan.join(' ') || 'none')
if (mode === 'focus') await emit(output.join('\n'), symbol)
else console.log(output.join('\n'))
if (mode === 'verify' || mode === 'full') {
  if (!plan.length) {
    console.log('No changed paths')
    process.exit(0)
  }
  // Only reuse successful local checks on an identical worktree. CI and full always run.
  const reuse =
    mode === 'verify' &&
    !process.env.CI &&
    !plan.some((g) => ['firebase:exec', 'test:e2e', 'build', 'check'].includes(g))
  const stamp = '.data/dev/verified'
  function fingerprint() {
    const hash = createHash('sha256').update(
      JSON.stringify([process.version, process.platform, process.arch, plan, targets]),
    )
    const generated = lines(
      run('git', [
        'ls-files',
        '--others',
        '--ignored',
        '--exclude-standard',
        '--',
        'src/interfaces/i18n/generated',
        'src/routeTree.gen.ts',
      ]),
    )
    for (const file of [...tracked, ...generated, 'node_modules/.modules.yaml']) {
      if (!existsSync(file)) continue
      if (!statSync(file).isFile() || realpathSync(file) !== resolve(file)) return null
      const data = readFileSync(file)
      hash.update(JSON.stringify([file, data.length])).update(data)
    }
    return hash.digest('hex')
  }
  const key = reuse ? fingerprint() : null
  if (key && existsSync(stamp) && readFileSync(stamp, 'utf8') === key) {
    console.log('Unchanged inputs, reusing local verification')
    process.exit(0)
  }
  for (const gate of plan) {
    const tests =
      mode === 'full'
        ? []
        : targets.filter(
            (path) =>
              path.startsWith('tests/' + (gate === 'test:e2e' ? 'e2e' : 'integration') + '/') &&
              existsSync(path) &&
              /^[a-zA-Z0-9_./-]+$/.test(path),
          )
    const extra =
      gate === 'firebase:exec'
        ? [
            tests.length
              ? 'pnpm exec vitest run --maxWorkers=1 ' + tests.join(' ')
              : 'pnpm test:integration --maxWorkers=1',
          ]
        : gate === 'test:e2e'
          ? ['--workers=1', ...tests]
          : []
    const related =
      gate === 'test' &&
      mode === 'verify' &&
      code.length > 0 &&
      code.every(
        (path) => path.startsWith('src/modules/') && existsSync(path) && /[.]tsx?$/.test(path),
      )
    const commandArgs = related
      ? [
          'exec',
          'vitest',
          'related',
          '--run',
          '--passWithNoTests',
          '--exclude',
          'tests/integration/**',
          '--exclude',
          'tests/e2e/**',
          '--exclude',
          'tests/contracts/*.mjs',
          ...code,
        ]
      : [gate, ...extra]
    const result = spawnSync('pnpm', commandArgs, {
      stdio: 'inherit',
      env: { ...process.env, AI_ALLOW_EXTERNAL_CALLS: 'false', WEB_APP_OPENAI_API_KEY: '' },
    })
    if (result.status !== 0) process.exit(result.status || 1)
  }
  if (key && key === fingerprint()) {
    mkdirSync(dirname(stamp), { recursive: true })
    writeFileSync(stamp, key)
  }
}

// Read-only JSON-RPC. Resolve consumers outside the initial search scope.
async function consumers(path, position) {
  const server = spawn(process.execPath, ['node_modules/typescript/bin/tsc', '--lsp', '--stdio'], {
    stdio: ['pipe', 'pipe', 'ignore'],
  })
  const timer = setTimeout(() => server.kill(), 30000)
  const send = (msg) => {
    const body = JSON.stringify({ jsonrpc: '2.0', ...msg })
    server.stdin.write('Content-Length: ' + Buffer.byteLength(body) + '\r\n\r\n' + body)
  }
  const uri = pathToFileURL(resolve(path)).href
  let buf = Buffer.alloc(0)
  try {
    send({
      id: 1,
      method: 'initialize',
      params: {
        processId: process.pid,
        rootUri: pathToFileURL(process.cwd()).href,
        capabilities: {},
      },
    })
    for await (const chunk of server.stdout) {
      buf = Buffer.concat([buf, chunk])
      while (buf.includes('\r\n\r\n')) {
        const start = buf.indexOf('\r\n\r\n') + 4
        const end =
          start + Number(/Content-Length: *(\d+)/i.exec(buf.toString('ascii', 0, start))[1])
        if (buf.length < end) break
        const msg = JSON.parse(buf.toString('utf8', start, end))
        buf = buf.subarray(end)
        if (msg.method) {
          if (msg.id != null) send({ id: msg.id, result: null })
          continue
        }
        if (msg.error) throw Error('LSP request failed')
        if (msg.id === 1) {
          send({ method: 'initialized', params: {} })
          send({
            method: 'textDocument/didOpen',
            params: {
              textDocument: {
                uri,
                languageId: path.endsWith('.tsx') ? 'typescriptreact' : 'typescript',
                version: 1,
                text: read(path),
              },
            },
          })
          send({
            id: 2,
            method: 'textDocument/references',
            params: { textDocument: { uri }, position, context: { includeDeclaration: true } },
          })
        } else if (msg.id === 2 && msg.result?.length) {
          return unique(
            msg.result
              .map((x) => relative(process.cwd(), fileURLToPath(x.uri)))
              .filter((p) => tracked.includes(p) && valid(p)),
          )
        } else throw Error('No semantic references')
      }
    }
    throw Error('LSP stopped or timed out')
  } finally {
    clearTimeout(timer)
    server.kill()
  }
}
