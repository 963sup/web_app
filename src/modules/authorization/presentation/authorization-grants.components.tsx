import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Label } from '@/interfaces/shadcn/label'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { teamPermissions } from '../application/authorization-business.dtos'
import type {
  Grant,
  GrantChange,
  GrantView,
  Permission,
} from '../application/authorization-business.dtos'

const labels: Record<Permission, string> = {
  'scheduling.manage': '管理排班',
  'leave.approve': '審批請假',
  'timesheet.approve': '審批工時與補登',
  'workforce.manage': '編制、任職與調薪預覽',
  'compensation.manage': '提出薪資政策',
  'compensation.approve': '審批薪資政策',
  'payroll.manage': '提出結算',
  'payroll.approve': '審批結算',
  'finance.pay': '執行付款',
}
const kinds = { user: '使用者', team: '團隊直屬成員', maintainer: '團隊維護者' }
type Props = {
  org: string
  load: () => Promise<GrantView>
  submit: (c: GrantChange) => Promise<unknown>
}
export function BusinessGrants(props: Props) {
  const [open, setOpen] = useState(false)
  return (
    <div className="grid gap-3">
      <Button variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
        業務權限
      </Button>
      {open && <GrantEditor {...props} />}
    </div>
  )
}
function GrantEditor({ org, load, submit }: Props) {
  const client = useQueryClient()
  const view = useQuery({
    queryKey: ['workspace', 'business-grants', org],
    queryFn: load,
    retry: false,
    gcTime: 0,
  })
  const [kind, choose] = useState<Grant['kind']>('user')
  const [permission, select] = useState<Permission>('leave.approve')
  const change = useMutation({
    mutationFn: submit,
    retry: false,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['workspace'] })
    },
  })
  if (view.isError)
    return (
      <p role="alert">
        無法載入業務權限。<Button onClick={() => void view.refetch()}>重新載入</Button>
      </p>
    )
  const data = view.data
  if (!data) return <p role="status">載入權限…</p>
  const subjects = (k: Grant['kind']) => (k === 'user' ? data.users : data.teams)
  const scoped = teamPermissions.includes(permission)
  const update = (operation: GrantChange['operation'], grant: Grant) =>
    change.mutate({
      action: 'changeGrant',
      organizationId: org,
      revision: data.revision,
      operation,
      grant,
    })
  return (
    <section className="grid gap-4 rounded-xl border p-4">
      <h2 className="font-semibold">業務權限</h2>
      <p className="text-sm text-muted-foreground">
        只有組織擁有者可授權。授權給團隊後，直屬成員都會取得權限，名單僅限組織擁有者調整。跨團隊審批須涵蓋全部責任團隊，無歸屬時須有全組織權限。
      </p>
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          const subject = form.get('subject'),
            scope = form.get('scope')
          if (typeof subject === 'string')
            update('grant', {
              subject,
              kind,
              permission,
              scope:
                kind === 'maintainer'
                  ? subject
                  : typeof scope === 'string' && scope !== '*'
                    ? scope
                    : '',
            })
        }}
      >
        <Label className="grid">
          授權類型
          <NativeSelect
            value={kind}
            onChange={(e) => {
              choose(e.target.value as Grant['kind'])
              select('leave.approve')
            }}
          >
            {Object.entries(kinds).map(([k, v]) => (
              <NativeSelectOption key={k} value={k}>
                {v}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Label>
        <Label className="grid">
          授權對象
          <NativeSelect aria-label="授權對象" name="subject" key={kind} defaultValue="" required>
            <NativeSelectOption value="">選擇對象</NativeSelectOption>
            {subjects(kind).map((s) => (
              <NativeSelectOption key={s.key} value={s.key}>
                {s.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Label>
        <Label className="grid">
          操作權限
          <NativeSelect value={permission} onChange={(e) => select(e.target.value as Permission)}>
            {(kind === 'maintainer'
              ? teamPermissions
              : (Object.keys(labels) as Array<Permission>)
            ).map((p) => (
              <NativeSelectOption key={p} value={p}>
                {labels[p]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Label>
        {kind === 'maintainer' ? (
          <p>限維護中的指定團隊</p>
        ) : scoped ? (
          <Label className="grid">
            適用範圍
            <NativeSelect aria-label="適用範圍" name="scope" required defaultValue="">
              <NativeSelectOption value="">選擇範圍</NativeSelectOption>
              <NativeSelectOption value="*">全組織</NativeSelectOption>
              {data.teams.map((s) => (
                <NativeSelectOption key={s.key} value={s.key}>
                  {s.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Label>
        ) : (
          <p>適用全組織</p>
        )}
        <Button type="submit" disabled={change.isPending}>
          新增授權
        </Button>
      </form>
      {change.isError && (
        <p role="alert">
          權限可能已更新或重複。<Button onClick={() => void view.refetch()}>重新載入</Button>
        </p>
      )}
      <p className="text-sm">不得自審。請安排另一位審批人，付款人也須與結算審批人不同。</p>
      {data.uncovered.length > 0 && (
        <p role="status" className="text-sm">
          除您以外，以下操作尚無全組織代理人：{data.uncovered.map((p) => labels[p]).join('、')}
          。若無適用的團隊授權，請先指派代理人。
        </p>
      )}
      {!data.items.length && <p>目前僅組織擁有者可處理業務。</p>}
      {data.items.map((g) => (
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"
          key={JSON.stringify(g)}
        >
          <div>
            <strong>{labels[g.permission]}</strong>
            <p className="text-sm">
              {kinds[g.kind]} ·{' '}
              {subjects(g.kind).find((s) => s.key === g.subject)?.label ?? '已失效'} ·{' '}
              {g.scope
                ? (data.teams.find((s) => s.key === g.scope)?.label ?? '範圍失效')
                : '全組織'}
            </p>
          </div>
          <Button variant="outline" disabled={change.isPending} onClick={() => update('revoke', g)}>
            撤銷
          </Button>
        </div>
      ))}
    </section>
  )
}
