import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { useState } from 'react'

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
