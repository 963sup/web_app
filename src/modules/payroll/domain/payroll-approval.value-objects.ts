export type Approval = Readonly<
  | { status: 'pending'; requestedBy: string; requestedAt: number }
  | {
      status: 'approved' | 'rejected'
      requestedBy: string
      requestedAt: number
      decidedBy: string
      decidedAt: number
      reason: string
    }
>

export function requestApproval(actor: string, at: number): Approval {
  if (!actor.trim() || !Number.isSafeInteger(at) || at < 0) throw Error('Invalid approval request')
  return { status: 'pending', requestedBy: actor, requestedAt: at }
}

export function decideApproval(
  current: Approval,
  status: 'approved' | 'rejected',
  actor: string,
  at: number,
  reason: string,
): Approval {
  if (
    current.status !== 'pending' ||
    !actor.trim() ||
    actor === current.requestedBy ||
    !reason.trim() ||
    !Number.isSafeInteger(at) ||
    at < current.requestedAt
  )
    throw Error('Invalid approval decision')
  return { ...current, status, decidedBy: actor, decidedAt: at, reason: reason.trim() }
}
