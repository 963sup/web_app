import { familyPattern, levels, parseJob, positionPattern } from '../../../shared/kernel/job-code'
import type { CatalogEntry } from '../../../shared/kernel/job-code'

export function classification(catalog: ReadonlyArray<CatalogEntry>, code: string) {
  const job = parseJob(code)
  const family = catalog.find((e) => e.code === job.family)
  const role = catalog.find((e) => e.code === job.position)
  return family?.active && role?.active && job.grade <= role.maxGrade
    ? { familyName: family.name, title: role.name }
    : null
}

export function validEntry(code: string, maxGrade: number) {
  return maxGrade === 0
    ? familyPattern.test(code)
    : positionPattern.test(code) && Number.isInteger(maxGrade) && maxGrade >= 1 && maxGrade <= 9
}

// Revision zero is a derived row. Editing its title creates the first stored revision.
export function expandCatalog(entries: Array<CatalogEntry & { org: string }>) {
  const byCode = new Map(entries.map((item) => [item.code, item]))
  for (const family of entries) {
    if (family.maxGrade) continue
    for (const level of levels) {
      const code = family.code + level
      if (!byCode.has(code))
        byCode.set(code, {
          code,
          org: family.org,
          name: code,
          maxGrade: 9,
          active: true,
          revision: 0,
        })
    }
  }
  return [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code))
}
