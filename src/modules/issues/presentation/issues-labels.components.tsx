import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { useState } from 'react'

export type LabelCatalog = Record<string, { name: string; color: string; description: string }>
function foreground(color: string) {
  const linear = (i: number) => {
    const c = Number.parseInt(color.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5) > 0.179 ? '#000' : '#fff'
}
export function LabelBadges({
  names,
  catalog,
}: {
  names: ReadonlyArray<string>
  catalog: LabelCatalog
}) {
  if (!names.length) return null
  return (
    <span className="inline-flex flex-wrap gap-1">
      {names.map((name) => {
        const label = catalog[name]
        return Object.hasOwn(catalog, name) ? (
          <span
            key={name}
            title={label.description || undefined}
            className="max-w-full rounded-full border border-black/10 px-2 py-0.5 text-xs font-medium break-all"
            style={{ backgroundColor: label.color, color: foreground(label.color) }}
          >
            {name}
          </span>
        ) : (
          <span key={name}>{name}</span>
        )
      })}
    </span>
  )
}

export function LabelFields({ label }: { label?: LabelCatalog[string] }) {
  const [color, setColor] = useState(label?.color ?? '#0969da')
  return (
    <>
      <label className="grid gap-1 text-sm">
        描述（選填）
        <Input
          name="description"
          maxLength={100}
          defaultValue={label?.description}
          placeholder="何時使用這個標籤"
        />
      </label>
      <div className="flex items-center gap-2">
        <Input
          className="w-12 p-1"
          type="color"
          aria-label="選擇顏色"
          value={/^#?[0-9a-f]{6}$/i.test(color) ? '#' + color.slice(-6) : '#0969da'}
          onChange={(e) => setColor(e.target.value)}
        />
        <Input
          aria-label="標籤色碼"
          className="max-w-32 font-mono"
          name="color"
          required
          pattern="#?[0-9a-fA-F]{6}"
          maxLength={7}
          value={color}
          onChange={(e) => setColor(e.target.value)}
        />
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            setColor(
              '#' +
                Math.floor(Math.random() * 16777216)
                  .toString(16)
                  .padStart(6, '0'),
            )
          }
        >
          隨機選色
        </Button>
      </div>
    </>
  )
}

export function IssueLabels({
  options,
  initial = [],
}: {
  options: ReadonlyArray<string>
  initial?: ReadonlyArray<string>
}) {
  const [selected, setSelected] = useState([...initial])

  const choices = [...new Set([...options, ...selected])]
  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium">標籤（選填）</legend>
      <div className="flex flex-wrap gap-2">
        {choices.map((label) => (
          <Button
            key={label}
            type="button"
            variant={selected.includes(label) ? 'default' : 'outline'}
            aria-pressed={selected.includes(label)}
            disabled={!selected.includes(label) && selected.length >= 10}
            onClick={() =>
              setSelected((current) =>
                current.includes(label)
                  ? current.filter((item) => item !== label)
                  : [...current, label],
              )
            }
          >
            {label}
          </Button>
        ))}
      </div>
      <Input type="hidden" name="labels" value={selected.join(',')} />
    </fieldset>
  )
}
