export type Approval = Readonly<{ requestedBy: string; requestedAt: number }> &
  (
    | Readonly<{ status: 'pending' }>
    | Readonly<{
        status: 'approved' | 'rejected'
        decidedBy: string
        decidedAt: number
        reason: string
      }>
  )

export function requestApproval(actor: string, at: number): Approval {
  if (!actor.trim() || !Number.isSafeInteger(at) || at < 0) throw Error('Invalid request')
  return { requestedBy: actor, requestedAt: at, status: 'pending' }
}

export function decideApproval(
  approval: Approval,
  status: 'approved' | 'rejected',
  actor: string,
  at: number,
  reason: string,
): Approval {
  if (
    approval.status !== 'pending' ||
    !actor.trim() ||
    actor === approval.requestedBy ||
    !Number.isSafeInteger(at) ||
    at < approval.requestedAt ||
    !reason.trim()
  )
    throw Error('Invalid approval decision')
  return { ...approval, status, decidedBy: actor, decidedAt: at, reason }
}
