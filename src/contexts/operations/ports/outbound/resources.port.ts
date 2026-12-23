import type { Budget, Funding } from '../../domain/finance/budget.aggregate'
import type { Document, Revision } from '../../domain/information/document.aggregate'
import type { License } from '../../domain/intangible/license.aggregate'

export type Resources = {
  budgets: (cursor: string) => Promise<Array<Budget>>
  funds: (id: string, cursor: string) => Promise<Array<Funding>>
  documents: (repo: string, cursor: string) => Promise<Array<Document>>
  licenses: (cursor: string) => Promise<Array<License>>
  budget: (id: string) => Promise<Budget | undefined>
  saveBudget: (b: Budget) => void
  funding: (id: string) => Promise<Funding | undefined>
  saveFunding: (f: Funding) => void
  document: (id: string) => Promise<Document | undefined>
  saveDocument: (d: Document) => void
  revision: (id: string, n: number) => Promise<Revision | undefined>
  publish: (r: Revision) => void
  license: (id: string) => Promise<License | undefined>
  saveLicense: (l: License) => void
  replay: (key: string) => Promise<{ intent: string; id: string } | undefined>
  record: (
    key: string,
    intent: string,
    id: string,
    actor: string,
    action: string,
    subject: string,
    target: string,
    at: number,
  ) => void
}
