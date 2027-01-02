import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'
import { API } from 'typescript/sync'
import { SyntaxKind as K } from 'typescript/ast'

const functions = new Set([
  K.FunctionDeclaration,
  K.MethodDeclaration,
  K.ArrowFunction,
  K.FunctionExpression,
  K.Constructor,
  K.GetAccessor,
  K.SetAccessor,
])
const decisions = new Set([
  K.IfStatement,
  K.CaseClause,
  K.ConditionalExpression,
  K.CatchClause,
  K.ForOfStatement,
  K.ForStatement,
  K.ForInStatement,
  K.DoStatement,
  K.WhileStatement,
])

export function measure(files, read) {
  const api = new API()
  const rows = [],
    copies = new Map(),
    edges = new Set()
  try {
    for (const path of files) {
      const text = read(path)
      using lease = api.createSourceFile(path, text)
      const owner = path.match(/^src\/modules\/([^/]+)\//)?.[1]
      function walk(node, current) {
        const spec = node.moduleSpecifier?.text
        if (owner && spec) {
          const target = (
            spec.startsWith('.') ? join(dirname(path), spec) : spec.replace(/^@\//, 'src/')
          ).match(/^src\/modules\/([^/]+)\//)?.[1]
          if (target && owner !== target) edges.add(owner + ' -> ' + target)
        }
        if (functions.has(node.kind) && node.body) {
          const body = text.slice(node.body.pos, node.body.end)
          const name = node.name?.text ?? '<anonymous>'
          const line = text.slice(0, node.pos).split('\n').length
          current = { path, name, line, branches: 0, lines: body.split('\n').length }
          rows.push(current)
          if (body.length > 85) {
            const key = createHash('sha256').update(body).digest('hex').slice(0, 20)
            if (!copies.has(key)) copies.set(key, [])
            copies.get(key).push(path + ':' + line + ' ' + name)
          }
        }
        if (current && decisions.has(node.kind)) current.branches++
        node.forEachChild((child) => {
          walk(child, current)
        })
      }
      walk(lease.sourceFile)
    }
  } finally {
    api.close()
  }
  const duplicates = Object.fromEntries([...copies].filter(([, sites]) => sites.length > 1))
  const hotspots = rows
    .filter((r) => r.branches >= 20 || r.lines > 300)
    .sort((a, b) => b.branches - a.branches || b.lines - a.lines)
  return {
    files: files.length,
    functions: rows.length,
    edges: [...edges].sort((a, b) => a.localeCompare(b)),
    hotspots,
    duplicates,
  }
}

// Compare sorted per-file peaks so a new hot function cannot hide behind an existing one.
export function limits(report) {
  const values = {}
  for (const { path, lines, branches } of report.hotspots) {
    for (const [metric, count, min] of [
      ['branches', branches, 20],
      ['lines', lines, 301],
    ]) {
      if (count >= min) (values[metric + ' ' + path] ??= []).push(count)
    }
  }
  for (const [hash, sites] of Object.entries(report.duplicates))
    values['duplicate ' + hash] = [sites.length]
  for (const counts of Object.values(values)) counts.sort((a, b) => b - a)
  return values
}

export function regressions(current, baseline) {
  return Object.entries(current)
    .filter(([key, counts]) => counts.some((n, i) => n > (baseline[key]?.[i] ?? 0)))
    .map(
      ([key, counts]) =>
        key + ' ' + JSON.stringify(baseline[key] ?? []) + ' -> ' + JSON.stringify(counts),
    )
}

// Graphify degree counts all file-node links. Cross-file neighbors use extracted links only.
export function rankFiles(graph, paths, hotspots) {
  const selected = new Set(paths)
  const owners = new Map()
  const files = new Map()
  const nodes = new Map()
  for (const node of graph.nodes) {
    const path = node.source_file
    owners.set(node.id, path)
    if (
      !selected.has(path) ||
      node.source_location !== 'L1' ||
      !node.label?.endsWith(path.endsWith('.tsx') ? '.tsx' : '.ts')
    )
      continue
    const row = {
      path,
      degree: 0,
      neighbors: new Set(),
      community: node.community_name ?? node.community,
      hotspots: 0,
    }
    files.set(path, row)
    nodes.set(node.id, row)
  }
  for (const { path } of hotspots) {
    const row = files.get(path)
    if (row) row.hotspots++
  }
  for (const edge of graph.links) {
    const { source, target } = edge
    const from = nodes.get(source),
      to = nodes.get(target)
    if (from) from.degree++
    if (to && from !== to) to.degree++
    const a = owners.get(source),
      b = owners.get(target)
    if (!a || !b || a === b || edge.confidence !== 'EXTRACTED') continue
    files.get(a)?.neighbors.add(b)
    files.get(b)?.neighbors.add(a)
  }
  return [...files.values()]
    .map((row) => ({ ...row, neighbors: row.neighbors.size }))
    .sort((a, b) => b.hotspots - a.hotspots || b.degree - a.degree || a.path.localeCompare(b.path))
}
