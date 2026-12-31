import type { SalaryBandVersion } from '../domain/compensation-salary-band-version.aggregates'

export type SalaryBandVersionStore = {
  load: (id: string) => Promise<SalaryBandVersion | null>
  create: (value: SalaryBandVersion) => void
  save: (value: SalaryBandVersion) => void
}
