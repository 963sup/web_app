import { Link } from '@tanstack/react-router'
import { availablePositions, levels } from '../../../shared/kernel/job-code'
import type { ReactNode } from 'react'
import { mutationOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { positionsApi } from '../application/workforce-api.dtos'
import type { PositionInput } from '../application/workforce-api.dtos'
import { Matrix } from './workforce-catalog.components'
import type { MatrixSlot } from './workforce-catalog.components'
import { MemberJob } from './workforce-assignment.components'
import type { ReviewPay } from './workforce-assignment.components'

type RosterProps = { org: string; submit: (input: PositionInput) => Promise<unknown> }
function useRoster({ org, submit }: RosterProps) {
  return useQuery({
    queryKey: ['workspace', 'positions', org],
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const data = await submit({ op: 'positions', org, action: 'list' })
      if (!positionsApi.positions.list.response(data)) throw Error('Invalid roster')
      return data
    },
  })
}
export function MemberTitles({
  org,
  submit,
  children,
}: RosterProps & { children: (titles: ReadonlyMap<string, string>) => ReactNode }) {
  const { data } = useRoster({ org, submit })
  return children(
    new Map(data?.assignments.map((r) => [r.user, [r.team, r.title, r.jobCode].join(' · ')])),
  )
}

function useChanges({ org, submit }: RosterProps, onConfigured?: () => void) {
  const client = useQueryClient()
  return mutationOptions({
    mutationFn: async (input: PositionInput) => {
      const result = await submit(input)
      if (!positionsApi.positions[input.action].response(result)) throw Error('Invalid response')
    },
    onSettled: async (_, error, input) => {
      if (!error && input.action === 'configureTeam') onConfigured?.()
      await client.invalidateQueries({ queryKey: ['workspace', 'positions', org] })
      if (input.action === 'transfer' && input.join)
        await client.invalidateQueries({ queryKey: ['workspace', 'team', org, input.team] })
      if (!error) await client.invalidateQueries({ queryKey: ['workspace', 'workforce', org] })
    },
  })
}
export function PositionsPanel(
  props: RosterProps & {
    matrix: MatrixSlot
    initialTeam: string
    onConfigured: () => void
  },
) {
  const { org, matrix, initialTeam, onConfigured } = props
  const { data: view, isError } = useRoster(props)
  const change = useMutation(useChanges(props, onConfigured))
  if (isError) return <p role="alert">無法載入編制，請重新確認權限。</p>
  if (!view) return <p>載入中…</p>
  return (
    <section className="grid min-w-0 gap-4">
      <Matrix {...{ org, view, change, matrix, initialTeam }} />
    </section>
  )
}
export function TeamAssignments(
  props: RosterProps & {
    team: string
    grade: string | undefined
    reviewPay: ReviewPay
    children: (
      render: (user: string, label: string, join?: boolean) => ReactNode,
      occupied: (user: string) => boolean,
    ) => ReactNode
  },
) {
  const { org, submit, team, reviewPay, children } = props
  const { data: view, isError } = useRoster(props)
  const changes = useChanges(props)
  const family = view?.departments.find((d) => d.team === team)?.code
  const positions = view && family ? availablePositions(view.catalog, family) : []
  const selected = positions.some((p) =>
    levels.slice(0, p.maxGrade).some((level) => p.code + level === props.grade),
  )
    ? props.grade
    : undefined
  const jobs = new Map(view?.assignments.map((a) => [a.user, a]))
  return (
    <>
      {isError && <p role="alert">無法載入任職資料</p>}
      {!isError && view?.canManage && !family && view.teams.includes(team) && (
        <Link
          className="text-sm text-primary underline"
          to="/$owner"
          params={{ owner: org }}
          search={{ section: 'positions', team }}
        >
          啟用編制以指派主職
        </Link>
      )}
      {children(
        (user, label, join = false) =>
          view &&
          family &&
          !isError &&
          (!join || (view.canManage && jobs.has(user) && positions.length > 0)) ? (
            <MemberJob
              join={join}
              key={(jobs.get(user)?.id ?? user) + ':' + (selected ?? '')}
              {...{ org, submit, user, label, team, reviewPay, changes, view, positions, selected }}
              row={jobs.get(user)}
            />
          ) : null,
        (user) => jobs.get(user)?.team === team,
      )}
    </>
  )
}
