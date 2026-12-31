export const familyPattern = /^[A-Z]{1,30}$/
export const positionPattern = /^[A-Z]{1,30}[1-9]$/
export function parseJob(code: string) {
  if (!/^[A-Z]{1,30}[1-9]{2}$/.test(code)) throw Error('Invalid job code')
  return { family: code.slice(0, -2), position: code.slice(0, -1), grade: Number(code.at(-1)) }
}
export type CatalogEntry = {
  code: string
  name: string
  maxGrade: number
  active: boolean
  revision: number
}
export function availablePositions(catalog: ReadonlyArray<CatalogEntry>, family: string) {
  const families = new Set(catalog.filter((e) => e.active && !e.maxGrade).map((e) => e.code))
  return catalog.filter(
    (e) =>
      e.active &&
      e.maxGrade > 0 &&
      (family
        ? e.code.slice(0, -1) === family && families.has(family)
        : families.has(e.code.slice(0, -1))),
  )
}
