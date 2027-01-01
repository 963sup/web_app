import type { ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/interfaces/shadcn/button'
import { readRoleSettings } from '../application/organization-workspace.dtos'
import { OrganizationRoles } from './organization-roles.components'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'

type Post = (body: { action: 'manage'; operation: object }) => Promise<unknown>
export function OrganizationSettings({
  data,
  grants,
  desktop,
  postIdentity,
  onSaved,
}: {
  data: {
    org: string
    discussionSource?: string
    repos: ReadonlyArray<{ name: string }>
    canAdmin: boolean
  } | null
  grants: ReactNode
  desktop: boolean
  postIdentity: Post
  onSaved: () => void
}) {
  const {
    mutate: runGovernance,
    isPending: busy,
    isError,
  } = useMutation({
    mutationFn: (operation: { op: 'discussionSource'; org: string; target: string }) =>
      postIdentity({ action: 'manage', operation }),
    onSuccess: onSaved,
  })
  if (!data?.canAdmin) return <p role="alert">僅組織管理員可存取組織設定。</p>
  return (
    <>
      {grants}
      {isError && <p role="alert">操作失敗，請確認名稱格式及存取權限。</p>}
      {desktop && (
        <label className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-sm font-medium">
          組織討論來源
          <NativeSelect
            aria-label="組織討論來源"
            value={data.discussionSource ?? ''}
            disabled={busy}
            onChange={(e) =>
              runGovernance({
                op: 'discussionSource',
                org: data.org,
                target: e.target.value,
              })
            }
          >
            <NativeSelectOption value="">未設定</NativeSelectOption>
            {data.repos.map((repo) => (
              <NativeSelectOption key={repo.name} value={repo.name}>
                {repo.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
      )}
      <AccessSettings org={data.org} postIdentity={postIdentity} />
    </>
  )
}
function AccessSettings({ org, postIdentity }: { org: string; postIdentity: Post }) {
  const client = useQueryClient()
  const query = useQuery({
    queryKey: ['workspace', 'roles', org],
    queryFn: async () => {
      const data = await postIdentity({ action: 'manage', operation: { org, op: 'roleSettings' } })
      if (!readRoleSettings(data)) throw Error('Invalid roles')
      return data
    },
    staleTime: 0,
  })
  if (query.isError)
    return (
      <p role="alert">
        無法讀取角色與權限。<Button onClick={() => void query.refetch()}>重試</Button>
      </p>
    )
  if (!query.data) return <p>載入權限中…</p>
  return (
    <OrganizationRoles
      data={query.data}
      save={async (payload) => {
        await postIdentity({ action: 'manage', operation: { ...payload, org } })
        await client.invalidateQueries({ queryKey: ['workspace'] })
      }}
    />
  )
}
