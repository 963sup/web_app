import type { Budget, Funding } from '../../domain/operations-budget.aggregates'
import type { Document, Revision } from '../../domain/operations-document.aggregates'
import type { License } from '../../domain/operations-license.aggregates'

export type Resources = {
  budgets: (cursor: string) => Promise<Array<Budget>>
  funds: (id: string, cursor: string) => Promise<Array<Funding>>
  documents: (repo: string, cursor: string) => Promise<Array<Document>>
  licenses: (cursor: string) => Promise<Array<License>>
  budget: (id: Budget['id']) => Promise<Budget | undefined>
  saveBudget: (b: Budget) => void
  funding: (id: string) => Promise<Funding | undefined>
  saveFunding: (f: Funding) => void
  document: (id: Document['id']) => Promise<Document | undefined>
  saveDocument: (d: Document) => void
  revision: (id: string, n: number) => Promise<Revision | undefined>
  publish: (r: Revision) => void
  license: (id: License['id']) => Promise<License | undefined>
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
