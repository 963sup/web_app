import { ConfirmAction } from '@/interfaces/shadcn/sheet'
import { useMutation, useQuery } from '@tanstack/react-query'
import { readMethods, readSessions, readSignOut } from '../application/identity-governance.dtos'
import type { SecurityRow } from '../application/identity-governance.dtos'
import { Button } from '@/interfaces/shadcn/button'

const rowStyle =
  'flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3 text-sm'
const stamp = (time: number) =>
  new Date(time).toLocaleString('zh-TW', { dateStyle: 'medium', timeStyle: 'short' })
type SecurityPost = (operation: {
  op: 'methods' | 'sessions' | 'logoutAll' | 'end' | 'unlink'
  id?: string
}) => Promise<unknown>
/** Account sessions and bound login methods for `/profile/settings/security`. */
export function AccountSecurityPanel({ userId, post }: { userId: string; post: SecurityPost }) {
  const methods = useQuery({
    queryKey: ['security', userId, 'methods'],
    enabled: typeof window !== 'undefined',
    queryFn: async () => {
      const result = await post({ op: 'methods' })
      if (!readMethods(result)) throw Error('Invalid methods')
      return result
    },
  })
  const sessions = useQuery({
    queryKey: ['security', userId, 'sessions'],
    enabled: typeof window !== 'undefined',
    queryFn: async () => {
      const result = await post({ op: 'sessions' })
      if (!readSessions(result)) throw Error('Invalid sessions')
      return result
    },
  })
  const change = useMutation({
    mutationFn: async (input: { op: 'logoutAll' | 'end' | 'unlink'; id: string }) => {
      const result = await post(input)
      if (!readSignOut(result)) throw Error('Invalid result')
      return result
    },
    onSuccess: async (result, input) => {
      if (result.signedOut) window.location.reload()
      else await (input.op === 'unlink' ? methods : sessions).refetch()
    },
  })
  function act(op: 'logoutAll' | 'end' | 'unlink', row?: SecurityRow) {
    change.mutate({ op, id: row?.id ?? '' })
  }
  return (
    <fieldset disabled={change.isPending} className="mx-auto grid w-full max-w-2xl min-w-0 gap-3">
      <h2 className="font-semibold">登入方式</h2>
      <p className="text-xs text-muted-foreground">
        解除綁定需在登入後五分鐘內完成，至少保留一種登入方式。
      </p>
      {methods.isError && <Button onClick={() => void methods.refetch()}>重試載入登入方式</Button>}
      {methods.data?.length === 0 && <p>目前沒有登入方式。</p>}
      {methods.data?.map((r) => (
        <div key={r.id} className={rowStyle}>
          <div>
            <strong>{r.provider.toUpperCase()}</strong>
            <p className="text-xs text-muted-foreground">{stamp(r.boundAt)} 綁定</p>
          </div>
          <ConfirmAction
            label="解除綁定"
            accept="確認解除並登出"
            subject={'解除 ' + r.provider.toUpperCase() + ' 後將登出帳號。'}
            disabled={methods.data.length === 1 || change.isPending}
            confirm={() => act('unlink', r)}
          />
        </div>
      ))}
      <h2 className="mt-2 font-semibold">登入裝置</h2>
      {sessions.isError && (
        <Button onClick={() => void sessions.refetch()}>重試載入登入紀錄</Button>
      )}
      {sessions.data?.length === 0 && <p>目前沒有登入紀錄。</p>}
      {sessions.data?.map((r) => {
        const title = r.current ? '目前裝置' : '其他工作階段'
        return (
          <div key={r.id} className={rowStyle}>
            <div>
              <strong>{title}</strong>
              <p className="text-xs text-muted-foreground">{stamp(r.issued)} 登入</p>
            </div>
            <ConfirmAction
              label="登出此裝置"
              subject={title + ' · ' + stamp(r.issued) + ' 登入'}
              disabled={change.isPending}
              confirm={() => act('end', r)}
            />
          </div>
        )
      })}
      <ConfirmAction
        label="登出所有裝置"
        accept="確認登出全部"
        subject="包含目前裝置。下次使用時需要重新登入。"
        disabled={change.isPending}
        confirm={() => act('logoutAll')}
      />
      {(methods.isPending || sessions.isPending || change.isPending) && (
        <p role="status">處理中…</p>
      )}
      {change.isError && <p role="alert">操作未完成。請確認權限與登入時效。</p>}
      {change.isSuccess && <p role="status">已完成</p>}
      <details className="border-t border-border pt-3 text-xs text-muted-foreground">
        <summary className="cursor-pointer hover:text-foreground">帳號識別資訊</summary>
        <p className="mt-1 font-mono break-all">{userId}</p>
      </details>
    </fieldset>
  )
}
