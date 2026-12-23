import { readdirSync } from 'node:fs'
import { allowed, contexts, validateRegistry } from '../architecture.config.mjs'

validateRegistry(contexts)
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
