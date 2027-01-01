import { useMutation, useQuery } from '@tanstack/react-query'
import { readAffiliationCandidates } from '../application/enterprise-workspace.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { Input, formValue, submitForm } from '@/interfaces/shadcn/input'
import { EnterpriseResults } from './enterprise-search.components'
import { NativeSelect, NativeSelectOption, selectOption } from '@/interfaces/shadcn/native-select'
import { useState } from 'react'

/** GitHub-style enterprise directory: primary tap enters `/enterprises/$enterprise` directly. */
export function EnterpriseDirectory({
  userId,
  creating,
  setCreating,
  enterprises,
  loading = false,
  onMutate,
  onLoadOrgCandidates,
}: {
  userId: string
  creating: boolean
  setCreating: (open: boolean) => void
  enterprises: ReadonlyArray<string>
  loading?: boolean
  onMutate: (payload: Record<string, string>) => Promise<void>
  onLoadOrgCandidates: () => Promise<unknown>
}) {
  const [requesting, setRequesting] = useState(false)
  const mode = creating ? 'create' : requesting ? 'request' : null
  function setMode(next: 'create' | 'request' | null) {
    setRequesting(next === 'request')
    if (creating !== (next === 'create')) setCreating(next === 'create')
  }
  const candidates = useQuery({
    queryKey: ['workspace', 'affiliationCandidates', userId],
    enabled: mode === 'request',
    queryFn: async () => {
      const rows = await onLoadOrgCandidates()
      if (!readAffiliationCandidates(rows)) throw Error('Invalid candidates')
      return rows
    },
  })
  const orgCandidates = candidates.isError ? [] : (candidates.data ?? [])
  const change = useMutation({ mutationFn: onMutate, onSuccess: () => setMode(null) })
  const busy = change.isPending
  function toggle(next: 'request' | 'create', label: string) {
    return (
      <Button
        disabled={busy}
        variant={mode === next ? 'secondary' : 'outline'}
        onClick={() => {
          change.reset()
          setMode(mode === next ? null : next)
        }}
      >
        {mode === next ? '取消' : label}
      </Button>
    )
  }
  function save(form: HTMLFormElement) {
    const enterprise = formValue(form, 'enterprise').toLowerCase()
    const field = creating ? 'name' : 'org'
    const value = formValue(form, field)
    if (mode && enterprise && value && !busy)
      change.mutate({ action: mode, enterprise, [field]: value })
  }
  return (
    <div className="grid min-w-0 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">企業</h1>
        <div className="flex flex-wrap items-center gap-2">
          {toggle('request', '申請組織歸屬')}
          {toggle('create', '新增企業')}
        </div>
      </div>
      {change.isError && <p role="alert">操作失敗，請確認企業代號與權限後重試。</p>}
      {change.isSuccess && (
        <p role="status">
          {change.variables.action === 'create' ? '已建立企業' : '已送出組織歸屬申請'}
        </p>
      )}
      {mode &&
        (creating || orgCandidates.length ? (
          <form
            key={mode}
            className="grid gap-2 rounded-xl border bg-card p-4 sm:grid-cols-[1fr_1fr_auto]"
            onSubmit={submitForm(save)}
          >
            <Input
              name="enterprise"
              required
              maxLength={39}
              disabled={busy}
              aria-label="企業代號"
              placeholder={creating ? '企業代號（英數與連字號）' : '目標企業代號'}
            />
            {creating ? (
              <Input name="name" required maxLength={100} disabled={busy} placeholder="企業名稱" />
            ) : (
              <NativeSelect
                className="w-full"
                name="org"
                disabled={busy}
                aria-label="選擇組織"
                required
                defaultValue=""
              >
                <NativeSelectOption value="">選擇要歸屬的組織</NativeSelectOption>
                {orgCandidates.map((org) => selectOption(org))}
              </NativeSelect>
            )}
            <Button type="submit" disabled={busy}>
              {creating ? '建立企業' : '送出申請'}
            </Button>
          </form>
        ) : candidates.isFetching ? (
          <p role="status">查詢可申請的組織…</p>
        ) : candidates.isError ? (
          <p role="alert">
            讀取組織失敗。<Button onClick={() => void candidates.refetch()}>重試</Button>
          </p>
        ) : (
          <p role="status">沒有可申請的組織。只有尚未歸屬企業的組織擁有者可以申請。</p>
        ))}
      {enterprises.length > 0 ? (
        <div className="divide-y rounded-xl border bg-card">
          <EnterpriseResults enterprises={enterprises} />{' '}
        </div>
      ) : (
        !loading &&
        !mode && (
          <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
            尚未加入任何企業。可點擊上方「新增企業」建立，或「申請組織歸屬」加入既有企業。
          </p>
        )
      )}
    </div>
  )
}
