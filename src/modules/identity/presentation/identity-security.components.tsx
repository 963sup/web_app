import { useMutation, useQuery } from '@tanstack/react-query'
import { readMethods, readSessions, readSignOut } from '../application/identity-governance.dtos'
import type { SecurityRow } from '../application/identity-governance.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { useState } from 'react'

type SecurityPost = (operation: {
  op: 'methods' | 'sessions' | 'logoutAll' | 'end' | 'unlink'
  id?: string
}) => Promise<unknown>
/** Account sessions and bound login methods for `/profile/settings/security`. */
export function AccountSecurityPanel({ userId, post }: { userId: string; post: SecurityPost }) {
  const methods = useQuery({
    queryKey: ['security', userId, 'methods'],
    gcTime: 0,
    enabled: typeof window !== 'undefined',
    queryFn: async () => {
      const result = await post({ op: 'methods' })
      if (!readMethods(result)) throw Error('Invalid methods')
      return result
    },
  })
  const sessions = useQuery({
    queryKey: ['security', userId, 'sessions'],
    gcTime: 0,
    enabled: typeof window !== 'undefined',
    queryFn: async () => {
      const result = await post({ op: 'sessions' })
      if (!readSessions(result)) throw Error('Invalid sessions')
      return result
    },
  })
  const [pendingConfirm, setPendingConfirm] = useState<string | null>(null)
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
    setPendingConfirm(null)
    change.mutate({ op, id: row?.id ?? '' })
  }
  return (
    <fieldset disabled={change.isPending} className="grid min-w-0 gap-4">
      <h2 className="font-semibold">管理登入方式</h2>
      <p className="text-xs text-muted-foreground">
        解除綁定需在登入後五分鐘內完成，至少保留一種登入方式。
      </p>
      {methods.isError && <Button onClick={() => void methods.refetch()}>重試載入登入方式</Button>}
      {methods.data?.length === 0 && <p>目前沒有登入方式。</p>}
      {methods.data?.map((r) => {
        const unlinkKey = 'unlink:' + r.id
        return (
          <div
            key={r.id}
            className="flex flex-wrap items-center justify-between gap-2 border-b py-2"
          >
            <span className="text-xs tabular-nums">
              {r.provider} · {new Date(r.boundAt).toLocaleString()}
            </span>
            {pendingConfirm === unlinkKey ? (
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() => act('unlink', r)}
                >
                  確認解除並登出
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setPendingConfirm(null)}
                >
                  取消
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={methods.data.length === 1}
                onClick={() => setPendingConfirm(unlinkKey)}
              >
                解除綁定
              </Button>
            )}
          </div>
        )
      })}
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">登入紀錄</h2>
        {pendingConfirm === 'logoutAll' ? (
          <div className="flex items-center gap-1.5">
            <Button type="button" size="sm" variant="destructive" onClick={() => act('logoutAll')}>
              確認登出全部
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setPendingConfirm(null)}
            >
              取消
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="destructive"
            onClick={() => setPendingConfirm('logoutAll')}
          >
            登出所有裝置
          </Button>
        )}
      </div>

      {sessions.isError && (
        <Button onClick={() => void sessions.refetch()}>重試載入登入紀錄</Button>
      )}
      {sessions.data?.length === 0 && <p>目前沒有登入紀錄。</p>}
      {sessions.data?.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2">
          <span className="text-xs tabular-nums">
            {r.current ? '目前裝置' : '其他工作階段'} · {new Date(r.issued).toLocaleString()}
          </span>
          <Button type="button" size="sm" variant="destructive" onClick={() => act('end', r)}>
            登出此裝置
          </Button>
        </div>
      ))}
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
