import type { SalaryBand } from '../domain/operations-salary-band.aggregates'

export type SalaryBandStore = {
  load: (organizationId: string, jobGradeId: string) => Promise<SalaryBand | null>
  list: (organizationId: string) => Promise<Array<SalaryBand>>
  save: (band: SalaryBand) => void
}
