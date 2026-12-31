import { useMutation } from '@tanstack/react-query'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'

export type CreateRepository = (operation: {
  op: 'repository'
  kind: 'personal' | 'organization'
  ownerId: string
  name: string
  action: 'create'
}) => Promise<unknown>

export function RepositoryForm({
  kind,
  ownerId,
  submit,
  onSaved,
  personalShortcut = false,
}: {
  kind: 'organization' | 'personal'
  ownerId: string
  submit: CreateRepository
  onSaved: () => void
  personalShortcut?: boolean
}) {
  const create = useMutation({
    mutationFn: (name: string) =>
      submit({ op: 'repository', action: 'create', kind, ownerId, name }),
    onSuccess: onSaved,
  })
  return (
    <form
      className="grid gap-2 sm:grid-cols-[1fr_auto]"
      onSubmit={(e) => {
        e.preventDefault()
        const form = e.currentTarget
        const value = new FormData(form).get('repo')
        const name = typeof value === 'string' ? value.trim() : ''
        if (!name || create.isPending) return
        create.mutate(name, { onSuccess: () => form.reset() })
      }}
    >
      <Input
        name="repo"
        required
        disabled={create.isPending}
        maxLength={personalShortcut ? 100 : undefined}
        placeholder={personalShortcut ? '建立個人私人儲存庫名稱' : '新儲存庫名稱（如 core-api）'}
      />
      <Button type="submit" disabled={create.isPending}>
        建立儲存庫
      </Button>
      {create.isError && (
        <p role="alert" className="text-sm text-destructive sm:col-span-2">
          {personalShortcut
            ? '無法完成操作，請確認代號格式與權限。'
            : '操作失敗，請確認名稱格式及存取權限。'}
        </p>
      )}
    </form>
  )
}
