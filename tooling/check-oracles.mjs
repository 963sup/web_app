// Outside the linter so a blanket disable cannot suppress its own diagnostic.
import { globSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export function checkSource(file, source) {
  if (
    /[/][/*]\s*(?:oxlint|eslint)(?:-disable\b|\s+[^\n]*?(?:architecture|oracle|vitest)\/)/.test(
      source,
    )
  )
    throw Error(file + ': inline lint suppression is prohibited')
  if (
    /(?:^|\/)[^/]*oracle[^/]*\.[cm]?[jt]sx?$/.test(file) ||
    /['"]@tanstack\/oracles(?:\/|['"])/.test(source)
  )
    throw Error(
      file + ': TanStack Oracle DSL requires a dedicated validation policy before adoption',
    )
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  for (const file of globSync('{src,tests}/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}', {
    exclude: ['src/interfaces/i18n/generated/**', 'src/routeTree.gen.ts'],
  })) {
    checkSource(file.replaceAll('\\', '/'), readFileSync(file, 'utf8'))
  }
}
