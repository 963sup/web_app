import { useState } from 'react'
import type { ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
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
    gcTime: 0,
    retry: false,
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
  return children(new Map(data?.assignments.map((r) => [r.user, r.title])))
}

function useChanges({ org, submit }: RosterProps, onConfigured?: () => void) {
  const client = useQueryClient()
  const mutation = useMutation({
    mutationFn: async (input: PositionInput) => {
      const result = await submit(input)
      if (!positionsApi.positions[input.action].response(result)) throw Error('Invalid response')
    },
    retry: false,
    onSettled: async (_, error, input) => {
      if (!error && input.action === 'configureTeam') onConfigured?.()
      await client.invalidateQueries({ queryKey: ['workspace', 'positions', org] })
      if (!error) await client.invalidateQueries({ queryKey: ['workspace', 'workforce', org] })
    },
  })

  return mutation.mutateAsync
}
export function PositionsPanel(
  props: RosterProps & {
    matrix: MatrixSlot
    initialTeam: string
    initialCode: string
    onConfigured: () => void
  },
) {
  const { org, matrix, initialTeam, initialCode, onConfigured } = props
  const { data: view, isError } = useRoster(props)
  const save = useChanges(props, onConfigured)
  const [tab, setTab] = useState(initialCode)
  const [focus, onFocus] = useState('')
  if (isError) return <p role="alert">無法載入編制，請重新確認權限。</p>
  if (!view) return <p>載入中…</p>
  const families = view.catalog.filter((e) => !e.maxGrade && e.active)
  const family = families.find((e) => e.code === tab)?.code ?? families.at(0)?.code ?? ''
  return (
    <section className="grid min-w-0 gap-4">
      <Matrix
        {...{ org, view, save, matrix, focus, onFocus, initialTeam, family, families, setTab }}
      />
    </section>
  )
}
export function TeamAssignments(
  props: RosterProps & {
    team: string
    reviewPay: ReviewPay
    children: (
      render: (user: string, label: string) => ReactNode,
      occupied: (user: string) => boolean,
    ) => ReactNode
  },
) {
  const { org, submit, team, reviewPay, children } = props
  const { data: view, isError } = useRoster(props)
  const save = useChanges(props)
  const family = view?.departments.find((d) => d.team === team)?.code
  const jobs = new Map(view?.assignments.map((a) => [a.user, a]))
  return (
    <>
      {isError && <p role="alert">無法載入任職資料</p>}
      {children(
        (user, label) =>
          view && family && !isError ? (
            <MemberJob
              key={jobs.get(user)?.id ?? user}
              {...{ org, submit, user, label, team, reviewPay, save, view, family }}
              row={jobs.get(user)}
            />
          ) : null,
        (user) => jobs.get(user)?.team === team,
      )}
    </>
  )
}
