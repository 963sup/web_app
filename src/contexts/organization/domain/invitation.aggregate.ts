export type Invitation = {
  id: string
  org: string
  target: string
  expires: number
  status: 'pending' | 'accepted' | 'declined' | 'revoked'
}
export function respond(
  invite: Pick<Invitation, 'target' | 'expires' | 'status'>,
  actor: string,
  now: number,
  op: 'accept' | 'decline',
) {
  if (invite.target !== actor || invite.status !== 'pending' || !(now < invite.expires))
    throw Error('Denied')
  return op === 'accept' ? 'accepted' : 'declined'
}
