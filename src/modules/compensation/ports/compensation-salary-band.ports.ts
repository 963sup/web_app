import type { SalaryBand } from '../domain/compensation-salary-band.aggregates'

export type BandPolicy = { family: boolean; version: string }
export type SalaryBandStore = {
  policy: (org: string) => Promise<BandPolicy>
  activate: (org: string, policy: BandPolicy) => void
  load: (
    organizationId: string,
    jobGradeId: string,
    familyId?: string,
  ) => Promise<SalaryBand | null>
  list: (organizationId: string) => Promise<Array<SalaryBand>>
  save: (band: SalaryBand) => void
}
