import { Checkbox } from '@/interfaces/shadcn/checkbox'
import { Label } from '@/interfaces/shadcn/label'

export type PreferenceView = {
  webEnabled: boolean
  lineEnabled: boolean
  telegramEnabled: boolean
  participatingOnly: boolean
  muteSelf: boolean
  quietHoursStart: number | null
  quietHoursEnd: number | null
}

export function NotificationPreferences({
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
