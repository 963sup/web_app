import { uuidV4 } from '../../../shared/primitives/values'

export function visibility(link: string | undefined) {
  return link === undefined
    ? ({ kind: 'private' } as const)
    : ({ kind: 'internal', affiliationId: uuidV4(link) } as const)
}
export type Visibility = ReturnType<typeof visibility>
