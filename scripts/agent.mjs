import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, relative, resolve } from 'node:path'
import { createHash } from 'node:crypto'

function run(bin, args, optional = false) {
  const r = spawnSync(bin, args, { encoding: 'utf8', timeout: 20000 })
  if (r.status === 0) return r.stdout
  if (
    r.status === 1 &&
    ['rg', 'ast-grep'].includes(bin) &&
    (!r.stderr ||
      (bin === 'ast-grep' &&
        r.stderr.trim() ===
          '[warn] postinstall script did not run; falling back to runtime binary resolution.\nEnable postinstall to avoid the per-invocation overhead.'))
  )
    return ''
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
      ...unique(args.length ? args : ['src', 'tests']),
    ]),
  )
  show('Text hits:', refs)
  if (!refs.length) throw Error('No references')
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
    const positions = []
    try {
      for (const path of refs.slice(0, 40)) {
        if (!valid(path) || path.includes('/generated/')) continue
        const lease = api.createSourceFile(path, read(path))
        try {
          for (const statement of lease.sourceFile.statements) {
            const name =
              statement.name?.text === symbol
                ? statement.name
                : statement.declarationList?.declarations.find((d) => d.name?.text === symbol)?.name
            if (name) {
              declarations.push(path)
              const prefix = read(path)
                .slice(0, name.end - symbol.length)
                .split('\n')
              positions.push({ line: prefix.length - 1, character: prefix.at(-1).length })
            }
          }
        } finally {
          lease.dispose()
        }
      }
    } finally {
      api.close()
    }
    show('Native AST declarations:', unique(declarations))
    paths.splice(0, paths.length, ...refs)
    if (task === 'refactor') {
      if (declarations.length !== 1 || refs.length > 40)
        throw Error('Scope to one top-level declaration')
      const found = await consumers(declarations[0], positions[0])
      if (!found.includes(declarations[0])) throw Error('Unresolved declaration')
      show('LSP references:', found)
      paths.push(...found)
    }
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
    if (task === 'impact' && stale) {
      run('graphify', ['update', '.'])
      if (!existsSync(graph) || statSync(graph).mtimeMs <= graphTime)
        throw Error('Graph refresh not confirmed')
    }
    if (task === 'impact' || !stale)
      console.log(
        'Graph hint:',
        run('graphify', ['explain', symbol], task !== 'impact').slice(0, 450),
      )
    else console.log('Graph missing or stale: use focus --task=impact')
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
if (matches(/^tests\/contracts\/|^src\/.*\.(css|json)$/)) gates.add('check')
const plan = gates.has('check') ? full : [...gates]
if (mode === 'plan' || mode === 'focus') {
  const docs = new Set(['AGENTS.md'])
  const policy = ['explore', 'design', 'review', 'evaluate-review'].includes(task)

  const packages = new Set()
  for (const p of targets) {
    for (let d = dirname(p); d !== '.'; d = dirname(d)) {
      const doc = d + '/AGENTS.md'
      if (tracked.includes(doc) && existsSync(doc) && valid(doc)) docs.add(doc)
    }
    if (/\.tsx?$/.test(p) && existsSync(p)) {
      for (const m of read(p).matchAll(/['"](@tanstack\/[\w-]+)['"]/g)) packages.add(m[1])
    }
  }
  if ([...packages].some((name) => name.startsWith('@tanstack/ai-'))) packages.add('@tanstack/ai')
  if (policy || matches(/oracles|governance|\/domain\//)) packages.add('@tanstack/oracles')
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
  if (packages.has('@tanstack/oracles'))
    console.log('Policy: explore → design → review → evaluate-review')
  if (task === 'framework' && !packages.size)
    console.log('No direct TanStack imports; check installed types before Context7')
  if (packages.size) {
    const { skills } = JSON.parse(run('intent', ['list', '--json']))
    if (task === 'framework')
      console.log('Installed types first; Context7 only for unresolved versioned APIs')
    if (mode === 'focus' || policy || task === 'framework' || packages.has('@tanstack/oracles')) {
      const preferred = policy
        ? 'oracles-' + task
        : task !== 'framework' && packages.has('@tanstack/oracles')
          ? 'oracles-explore'
          : packages.has('@tanstack/ai')
            ? 'ai-core'
            : 'react-router'
      const candidates = skills.filter(
        (s) =>
          packages.has(s.packageName) &&
          (task !== 'framework' || s.packageName !== '@tanstack/oracles'),
      )
      const skill =
        candidates.find((s) => s.skillName === preferred) ??
        candidates.find((s) => s.packageName === '@tanstack/' + s.skillName)
      if (policy && skill?.skillName !== preferred) throw Error('Required Oracle skill unavailable')
      if (skill && /^@tanstack\/[a-z-]+#[a-z-]+$/.test(skill.use)) {
        const brief = run('intent', ['load', skill.use])
        const summary =
          brief.match(/^description:\s*['"]?(.+)/m)?.[1] ??
          brief.replace(/^---[\s\S]*?\n---\s*/, '').trim()
        console.log('Intent brief:', skill.use, summary.slice(0, 360))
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
