import { familyPattern, parseJob, positionPattern } from '../../../shared/kernel/job-code'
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
