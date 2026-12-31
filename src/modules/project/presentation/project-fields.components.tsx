import type { BoardCommand } from '../application/project-api.dtos'
import type { ProjectView } from '../application/project-workspace.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { useState } from 'react'

import { formValue } from './project-form.hooks'

export function ProjectFields({
  fields,
  busy,
  mutate,
}: {
  fields: ProjectView['fields']
  busy: boolean
  mutate: (payload: BoardCommand) => Promise<void>
}) {
  const [fieldKind, setFieldKind] = useState('single_select')
  return (
    <details className="rounded-xl border border-border bg-card/60 p-3 text-xs">
      <summary className="cursor-pointer font-medium text-foreground">
        自訂欄位 ({fields.length})
      </summary>
      <div className="mt-3 grid gap-3">
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            const rawOptions = formValue(form, 'options')
            void mutate({
              op: 'projectField',
              action: 'create',
              name: formValue(form, 'name'),
              fieldKind: formValue(form, 'fieldKind'),
              options: rawOptions
                ? rawOptions
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean)
                : undefined,
            })
            form.reset()
          }}
        >
          <Input
            name="name"
            required
            maxLength={60}
            placeholder="欄位名稱（如 優先級 / 稽核週期）"
            className="min-w-36 flex-1"
          />
          <NativeSelect
            name="fieldKind"
            value={fieldKind}
            onChange={(event) => setFieldKind(event.target.value)}
          >
            <NativeSelectOption value="single_select">單選</NativeSelectOption>
            <NativeSelectOption value="iteration">週期 (Iteration)</NativeSelectOption>
            <NativeSelectOption value="text">文字</NativeSelectOption>
            <NativeSelectOption value="number">數字</NativeSelectOption>
            <NativeSelectOption value="date">日期</NativeSelectOption>
          </NativeSelect>
          {fieldKind === 'single_select' && (
            <Input
              name="options"
              placeholder="單選初始選項（逗號分隔）"
              className="min-w-36 flex-1"
            />
          )}
          <Button type="submit" size="sm" variant="secondary" disabled={busy}>
            新增欄位
          </Button>
        </form>

        {fields.map((field) => (
          <div
            key={field.id}
            className="grid gap-1.5 border-b border-border/60 py-2.5 last:border-b-0"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-foreground">
                {field.name}{' '}
                <span className="font-normal text-muted-foreground">({field.kind})</span>
              </span>
              <Button
                type="button"
                disabled={busy}
                onClick={() =>
                  void mutate({ op: 'projectField', action: 'delete', fieldId: field.id })
                }
                className="text-rose-300 hover:underline"
              >
                刪除
              </Button>
            </div>
            {field.kind === 'iteration' && (
              <form
                className="flex flex-wrap gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  void mutate({
                    op: 'projectField',
                    action: 'addIteration',
                    fieldId: field.id,
                    iterationTitle: formValue(form, 'iterationTitle'),
                    startDate: Date.parse(formValue(form, 'startDate')),
                    durationDays: Number(formValue(form, 'durationDays')),
                  })
                  form.reset()
                }}
              >
                <Input
                  name="iterationTitle"
                  required
                  placeholder="週期名稱（如 Sprint 1）"
                  className="min-w-28 flex-1"
                />
                <Input name="startDate" type="date" required />
                <Input
                  name="durationDays"
                  type="number"
                  min={1}
                  max={365}
                  defaultValue={14}
                  required
                  className="w-20"
                />
                <Button type="submit" size="sm" variant="secondary" disabled={busy}>
                  新增週期
                </Button>
              </form>
            )}
            {field.kind === 'single_select' && (
              <form
                className="flex gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  void mutate({
                    op: 'projectField',
                    action: 'addOption',
                    fieldId: field.id,
                    optionName: formValue(form, 'optionName'),
                  })
                  form.reset()
                }}
              >
                <Input
                  name="optionName"
                  required
                  placeholder="新增選項"
                  className="min-w-28 flex-1"
                />
                <Button type="submit" size="sm" variant="secondary" disabled={busy}>
                  加入選項
                </Button>
              </form>
            )}
          </div>
        ))}
      </div>
    </details>
  )
}
