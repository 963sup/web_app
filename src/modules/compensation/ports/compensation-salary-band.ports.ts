import type { SalaryBand } from '../domain/compensation-salary-band.aggregates'

export type SalaryBandStore = {
  load: (organizationId: string, jobCode: string) => Promise<SalaryBand | null>
  list: (organizationId: string) => Promise<Array<SalaryBand>>
  save: (band: SalaryBand) => void
}
