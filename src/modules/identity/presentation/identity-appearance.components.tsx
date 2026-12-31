import { useState } from 'react'
import { Checkbox } from '@/interfaces/shadcn/checkbox'
import { Label } from '@/interfaces/shadcn/label'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'

/** Device-local appearance and reduced-motion preference panel for profile settings. */
export function AppearanceSettings({
  mode,
  reduced,
  onUpdate,
}: {
  mode: string
  reduced: boolean
  onUpdate: (theme: string, reduce: boolean) => void
}) {
  const [failed, setFailed] = useState(false)

  function save(theme: string, reduce: boolean) {
    try {
      onUpdate(theme, reduce)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }

  return (
    <section className="mx-auto grid w-full max-w-xl gap-5 rounded-xl border bg-card p-4">
      <h1 className="text-lg font-semibold">外觀與偏好</h1>
      <Label className="flex justify-between">
        顯示模式
        <NativeSelect
          aria-label="顯示模式"
          value={mode}
          onChange={(e) => save(e.target.value, reduced)}
        >
          <NativeSelectOption value="system">跟隨系統</NativeSelectOption>
          <NativeSelectOption value="dark">深色</NativeSelectOption>
          <NativeSelectOption value="light">淺色</NativeSelectOption>
        </NativeSelect>
      </Label>
      <Label className="min-h-11 justify-between border-t pt-4">
        減少動態效果
        <Checkbox checked={reduced} onCheckedChange={(v) => save(mode, v)} />
      </Label>
      <p className="text-xs text-muted-foreground">只套用於這台裝置的目前瀏覽器。</p>
      {failed && <p role="alert">無法儲存，請允許瀏覽器儲存網站資料。</p>}
    </section>
  )
}
