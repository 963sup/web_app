import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { PreferenceView } from '../application/notifications-workspace.dtos'
import { Checkbox } from '@/interfaces/shadcn/checkbox'
import { Label } from '@/interfaces/shadcn/label'

function NotificationPreferences({
  prefs,
  busy,
  onChange,
}: {
  prefs: PreferenceView
  busy: boolean
  onChange: (patch: Partial<PreferenceView>) => void
}) {
  return (
    <fieldset className="grid divide-y rounded-xl border px-4">
      <legend className="px-1 font-semibold">接收管道與篩選</legend>
      {(
        [
          ['webEnabled', '站內收件匣'],
          ['lineEnabled', 'LINE 推播'],
          ['telegramEnabled', 'Telegram 推播'],
          ['participatingOnly', '僅接收參與通知'],
          ['muteSelf', '略過本人操作'],
        ] as const
      ).map(([field, label]) => (
        <Label
          key={field}
          className="flex min-h-12 cursor-pointer items-center gap-3 text-foreground"
        >
          <Checkbox
            disabled={busy}
            checked={prefs[field]}
            onCheckedChange={(checked) => onChange({ [field]: checked })}
          />
          {label}
        </Label>
      ))}
    </fieldset>
  )
}

export function Preferences({
  user,
  load,
  update,
}: {
  user: string
  load: () => Promise<PreferenceView>
  update: (preferences: Partial<PreferenceView>) => Promise<PreferenceView>
}) {
  const client = useQueryClient()
  const queryKey = ['workspace', 'notif-prefs', user]
  const prefs = useQuery({
    queryKey,
    queryFn: load,
  })
  const save = useMutation({
    mutationFn: update,
    onSuccess: (updated) => client.setQueryData(queryKey, updated),
  })
  if (prefs.isError) return <p role="alert">無法載入通知設定，請稍後再試。</p>
  if (!prefs.data) return <p role="status">載入中…</p>
  return (
    <>
      <NotificationPreferences
        prefs={prefs.data}
        busy={save.isPending || prefs.isFetching}
        onChange={save.mutate}
      />
      {save.isError && <p role="alert">未能更新通知設定，請重試。</p>}
      {save.isSuccess && <p role="status">已更新通知設定</p>}
    </>
  )
}
