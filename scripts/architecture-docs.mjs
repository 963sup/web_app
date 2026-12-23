import { external, frameworkFiles, layers } from '../architecture.config.mjs'

const area = (path) => (frameworkFiles.includes(path) ? 'interfaces' : path.split('/')[1])
const key = (a, b) => a + ' -> ' + b
const begin = '<!-- architecture:begin -->'
const end = '<!-- architecture:end -->'

function render(modules) {
  const live = new Set(),
    permitted = new Set()
  for (const { source, dependencies } of modules) {
    if (
      !source.startsWith('src/') ||
      source === 'src/routeTree.gen.ts' ||
      source.includes('/i18n/generated/')
    )
      continue
    for (const { resolved } of dependencies) {
      if (resolved.startsWith('src/') && area(source) !== area(resolved))
        live.add(key(area(source), area(resolved)))
    }
  }
  for (const [prefix, , targets] of Object.values(layers)) {
    for (const target of targets) {
      const a = area(prefix),
        b = area(layers[target][0])
      if (a !== b) permitted.add(key(a, b))
    }
  }
  for (const edge of live) if (!permitted.has(edge)) throw Error('Undocumented dependency ' + edge)
  const lines = [begin, '', '```mermaid', 'flowchart TD']
  for (const edge of [...permitted].sort((a, b) => a.localeCompare(b, 'en'))) {
    const [a, b] = edge.split(' -> ')
    lines.push('    ' + a + (live.has(edge) ? ' --> ' : ' -.-> ') + b)
  }
  lines.push(
    '```',
    '',
    '### 直接相依矩陣',
    '',
    '每列是匯入方。未列出的目標預設拒絕，列出的方向仍受契約、執行環境及個別能力限制。',
    '',
    '| 責任層 | 可引用的內部層 | 可引用的外部套件或範圍 |',
    '| --- | --- | --- |',
  )
  for (const [id, [, , targets]] of Object.entries(layers)) {
    lines.push(
      '| ' + id + ' | ' + targets.join('、') + ' | ' + (external[id]?.join('、') ?? '無') + ' |',
    )
  }
  return [...lines, '', end].join('\n')
}

export function synchronize(text, modules) {
  const start = text.indexOf(begin),
    finish = text.indexOf(end)
  if (
    start < 0 ||
    finish < start ||
    text.lastIndexOf(begin) !== start ||
    text.lastIndexOf(end) !== finish
  )
    throw Error('Invalid architecture document markers')
  return text.slice(0, start) + render(modules) + text.slice(finish + end.length)
}
