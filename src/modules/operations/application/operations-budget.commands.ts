import { money } from '../domain/operations-money.value-objects'
import { release, reserve } from '../domain/operations-budget.aggregates'
import { period } from '../domain/operations-effective-period.value-objects'
import { budgetId, label, uuid } from '../domain/operations-resource.value-objects'
import type { Resources } from '../ports/operations-resources.ports'
import type { ResourceCommand } from '../ports/operations-resources-input.ports'

export async function budget(
  store: Pick<Resources, 'budget' | 'saveBudget' | 'funding' | 'saveFunding'>,
  input: ResourceCommand,
  actor: string,
  now: number,
  repositoryId: string,
) {
  const { action, amount = 0, currency = '' } = input
  if (action === 'budget') {
    const id = budgetId(crypto.randomUUID())
    const term = period(input.start, input.end)
    if (term.end <= now) throw Error('Expired')
    store.saveBudget({
      id,
      name: label(input.name),
      ...money(amount, currency),
      ...term,
      available: amount,
      closed: false,
    })
    return { id }
  }
  const b = await store.budget(budgetId(input.id!))
  if (!b) throw Error('Missing budget')
  if (action === 'balance') return b
  if (action === 'fund') {
    if (!repositoryId) throw Error('Missing destination')
    const id = crypto.randomUUID()
    store.saveBudget({ ...b, available: reserve(b, amount, currency, now) })
    store.saveFunding({
      id,
      budget: b.id,
      currency: b.currency,
      repositoryId,
      amount,
      actor,
      at: now,
      releasedAt: null,
    })
    return { id }
  }
  if (action === 'unfund') {
    const f = await store.funding(uuid(input.target))
    if (!f) throw Error('Unknown funding')
    store.saveBudget({ ...b, available: release(b, f) })
    store.saveFunding({ ...f, releasedAt: now })
  } else if (action === 'closeBudget' && b.available === b.amount)
    store.saveBudget({ ...b, closed: true })
  else throw Error('Unreleased balance')
  return { id: b.id }
}
