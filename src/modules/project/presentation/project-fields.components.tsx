import { ConfirmAction } from '@/interfaces/shadcn/sheet'
import type { BoardCommand } from '../application/project-api.dtos'
import type { ProjectView } from '../application/project-workspace.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { Input, RequiredText, formValue, submitForm } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { useState } from 'react'

export function ProjectFields({
  fields,
  busy,
  mutate,
  save,
}: {
  fields: ProjectView['fields']
  busy: boolean
  save: (payload: BoardCommand, form: HTMLFormElement) => void
  mutate: (payload: BoardCommand) => void
}) {
  const [fieldKind, setFieldKind] = useState('single_select')
  return (
    <details className="rounded-xl border border-border bg-card/60 p-3 text-xs">
      <summary className="cursor-pointer font-medium text-foreground">
        自訂欄位 ({fields.length})
      </summary>
      <div className="mt-3 grid gap-3">
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={submitForm((form) => {
            const rawOptions = formValue(form, 'options')
            save(
              {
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
              },
              form,
            )
          })}
        >
          <RequiredText
            label="欄位名稱"
            disabled={busy}
            name="name"
            maxLength={60}
            placeholder="例如優先級"
            className="min-w-36 flex-1"
          />
          <NativeSelect
            disabled={busy}
            name="fieldKind"
            aria-label="欄位類型"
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
              disabled={busy}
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
              <ConfirmAction
                label="刪除欄位"
                subject={'刪除「' + field.name + '」？'}
                disabled={busy}
                confirm={() => mutate({ op: 'projectField', action: 'delete', fieldId: field.id })}
              />
            </div>
            {(field.kind === 'iteration' || field.kind === 'single_select') && (
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={submitForm((form) => {
                  const common = { op: 'projectField' as const, fieldId: field.id }
                  save(
                    field.kind === 'iteration'
                      ? {
                          ...common,
                          action: 'addIteration',
                          iterationTitle: formValue(form, 'iterationTitle'),
                          startDate: Date.parse(formValue(form, 'startDate')),
                          durationDays: Number(formValue(form, 'durationDays')),
                        }
                      : {
                          ...common,
                          action: 'addOption',
                          optionName: formValue(form, 'optionName'),
                        },
                    form,
                  )
                })}
              >
                {field.kind === 'iteration' ? (
                  <>
                    <RequiredText label="週期名稱" disabled={busy} name="iterationTitle" />
                    <Input
                      disabled={busy}
                      name="startDate"
                      aria-label="開始日期"
                      type="date"
                      required
                    />
                    <Input
                      disabled={busy}
                      name="durationDays"
                      aria-label="週期天數"
                      type="number"
                      min={1}
                      max={365}
                      defaultValue={14}
                      required
                      className="w-20"
                    />
                  </>
                ) : (
                  <RequiredText
                    label="新增選項"
                    disabled={busy}
                    name="optionName"
                    className="min-w-28 flex-1"
                  />
                )}
                <Button type="submit" variant="secondary" disabled={busy}>
                  {field.kind === 'iteration' ? '新增週期' : '加入選項'}
                </Button>
              </form>
            )}
          </div>
        ))}
      </div>
    </details>
  )
}
