import { readAffiliationCandidates } from '../application/enterprise-workspace.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import { Input } from '@/interfaces/shadcn/input'
import { Item, ItemContent, ItemGroup, ItemTitle } from '@/interfaces/shadcn/item'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import { formValue } from './enterprise-form.hooks'
/** GitHub-style enterprise directory: primary tap enters `/enterprises/$enterprise` directly. */
export function EnterpriseDirectory({
  creating,
  setCreating,
  enterprises,
  loading = false,
  onMutate,
  onLoadOrgCandidates,
}: {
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
  const [orgCandidates, setOrgCandidates] = useState<Array<string>>([])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function toggleRequest() {
    if (mode === 'request') {
      setMode(null)
      return
    }
    setMode('request')
    setNote('')
    setBusy(true)
    try {
      const rows = await onLoadOrgCandidates()
      if (!readAffiliationCandidates(rows)) throw Error('Invalid candidates')
      setOrgCandidates(rows)
    } catch {
      setOrgCandidates([])
    } finally {
      setBusy(false)
    }
  }

  async function submit(payload: Record<string, string>, successMessage: string) {
    setBusy(true)
    setNote('')
    try {
      await onMutate(payload)
      setMode(null)
      setNote(successMessage)
    } catch {
      setNote('無法完成操作，請確認代號格式、所屬權限與歸屬狀態。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-w-0 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">企業</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={mode === 'request' ? 'default' : 'outline'}
            onClick={() => void toggleRequest()}
          >
            申請組織歸屬
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === 'create' ? 'secondary' : 'outline'}
            onClick={() => setMode(creating ? null : 'create')}
          >
            {mode === 'create' ? '取消' : '新增企業'}
          </Button>
        </div>
      </div>

      {note && (
        <p role="status" className="text-xs text-muted-foreground">
          {note}
        </p>
      )}

      {mode === 'create' && (
        <form
          className="grid gap-2 rounded-xl border border-border bg-card p-4 sm:grid-cols-[1fr_1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            const enterprise = formValue(form, 'slug').toLowerCase()
            const name = formValue(form, 'name')
            if (!enterprise || !name) return
            void submit({ action: 'create', enterprise, name }, '已建立企業').then(() =>
              form.reset(),
            )
          }}
        >
          <Input name="slug" required maxLength={39} placeholder="企業代號（英數與連字號）" />
          <Input name="name" required maxLength={100} placeholder="企業名稱" />
          <Button type="submit" disabled={busy}>
            建立企業
          </Button>
        </form>
      )}

      {mode === 'request' && (
        <form
          className="grid gap-2 rounded-xl border border-border bg-card p-4 sm:grid-cols-[1fr_1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            const enterprise = formValue(form, 'enterprise').toLowerCase()
            const org = formValue(form, 'org')
            if (!enterprise || !org) return
            void submit({ action: 'request', enterprise, org }, '已送出組織歸屬申請').then(() =>
              form.reset(),
            )
          }}
        >
          <Input name="enterprise" required placeholder="目標企業代號" />
          {orgCandidates.length > 0 ? (
            <NativeSelect name="org" aria-label="選擇組織" required defaultValue="">
              <NativeSelectOption value="">選擇要歸屬的組織</NativeSelectOption>
              {orgCandidates.map((org) => (
                <NativeSelectOption key={org} value={org}>
                  {org}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          ) : (
            <Input name="org" required placeholder="尚無可歸屬組織（需為未歸屬組織的擁有者）" />
          )}
          <Button type="submit" disabled={busy || orgCandidates.length === 0}>
            送出申請
          </Button>
        </form>
      )}

      {enterprises.length > 0 ? (
        <div className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
          <ItemGroup className="gap-0">
            {enterprises.map((slug, idx) => (
              <div key={slug}>
                {idx > 0 && <Separator inset />}
                <Item
                  render={<Link to="/enterprises/$enterprise" params={{ enterprise: slug }} />}
                  className="min-h-14 rounded-none px-4"
                >
                  <IconTile name="globe" tone="blue" />
                  <ItemContent>
                    <ItemTitle>{slug}</ItemTitle>
                  </ItemContent>
                  <Icon name="chevron-right" className="text-muted-foreground/70" />
                </Item>
              </div>
            ))}
          </ItemGroup>
        </div>
      ) : (
        !loading && (
          <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
            尚未加入任何企業。可點擊上方「新增企業」建立，或「申請組織歸屬」加入既有企業。
          </p>
        )
      )}
    </div>
  )
}
