import { Checkbox } from '@/interfaces/shadcn/checkbox'
import { baseOptions } from '../../../shared/kernel/repository-permission'
import type { Grant, RoleSettings } from '../application/organization-workspace.dtos'
import { useState } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption, selectOption } from '@/interfaces/shadcn/native-select'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/interfaces/shadcn/sheet'
import { useMutation } from '@tanstack/react-query'

const roles = [
  ['read', '查閱、提出議題與留言'],
  ['triage', '分類、指派、關閉及重開議題'],
  ['moderate', '審核議題、管理標籤及里程碑'],
  ['write', '業務寫入、編輯與手動執行工作流程'],
  ['maintain', '維護工作及非敏感儲存庫設定'],
  ['admin', '管理存取與政策允許的敏感操作'],
] as const
const limits = [
  ['delete', '刪除儲存庫'],
  ['transfer', '移轉儲存庫'],
  ['visibility', '變更可見性'],
  ['outside', '邀請外部協作者'],
  ['actions', '批准自動寫入'],
] as const
type RoleChange =
  | {
      op: 'roleAssignment'
      target: string
      action: 'team' | 'user'
      previous: string
      level: string
    }
  | { op: 'basePermission'; target: string; limits: RoleSettings['limits']; readIssues: boolean }
type Props = {
  data: RoleSettings
  save: (payload: RoleChange & { confirmed: true; revision: number }) => Promise<void>
}
const row = 'flex flex-wrap items-center justify-between gap-2 border-b py-3 last:border-0'
const names: Record<string, string> = {
  none: '無',
  read: '讀取',
  triage: '分類',
  moderate: '審核',
  write: '寫入',
  maintain: '維護',
  admin: '管理',
}
const label = (id: string) => names[id] ?? id
const option = (value: string) => selectOption(value, label(value))

type Preview = { text: string; payload: RoleChange }
type EditorProps = { data: RoleSettings; preview: (change: Preview) => void }
export function OrganizationRoles(props: Props) {
  return <RoleSettingsPanel key={props.data.revision} {...props} />
}
function RoleSettingsPanel({ data, save }: Props) {
  const [pending, preview] = useState<Preview | null>(null)
  const change = useMutation({ mutationFn: save, onSuccess: () => preview(null) })
  function cancel() {
    preview(null)
    change.reset()
  }
  return (
    <section className="grid min-w-0 gap-3 rounded-xl border bg-card p-4 text-sm">
      <h2 className="font-semibold">儲存庫權限</h2>
      <div className="grid gap-1 rounded-lg bg-muted/50 p-3">
        <p>
          成員預設權限 <strong className="ml-2 text-base">{label(data.effective)}</strong>
        </p>
        <p className="text-muted-foreground">
          組織設定 {label(data.base)} · 企業上限 {label(data.max)}
        </p>
        {data.base !== data.effective && <p>企業上限已限制預設權限。</p>}
      </div>
      <p>
        全庫角色適用所有現有與未來的儲存庫，含私人庫。個人實際權限請到各庫查看「我的權限來源」。
      </p>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['分配角色', Assignments],
            ['預設權限', Privileges],
          ] as const
        ).map(([title, Editor]) => (
          <Sheet
            key={title}
            onOpenChange={(open, event) => {
              if (change.isPending) event.cancel()
              else if (!open) cancel()
            }}
          >
            <SheetTrigger render={<Button className="min-h-11 flex-1" variant="outline" />}>
              {title}
            </SheetTrigger>
            <SheetContent className="overflow-y-auto p-5 data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
              <SheetTitle>{title}</SheetTitle>
              <div hidden={!!pending}>
                <Editor data={data} preview={preview} />
              </div>
              {pending && (
                <div className="grid gap-3">
                  <p>{pending.text}</p>
                  {change.isError && <p role="alert">更新失敗，請重新整理確認版本、資格與權限。</p>}
                  <Button
                    disabled={change.isPending}
                    onClick={() =>
                      change.mutate({
                        ...pending.payload,
                        confirmed: true,
                        revision: data.revision,
                      })
                    }
                  >
                    確認變更
                  </Button>
                  <Button disabled={change.isPending} variant="outline" onClick={cancel}>
                    取消
                  </Button>
                </div>
              )}
            </SheetContent>
          </Sheet>
        ))}
      </div>
      <details>
        <summary className="cursor-pointer py-2 text-muted-foreground">查看 6 種角色的權限</summary>
        {roles.map(([id, description]) => (
          <p key={id} className="border-t py-2">
            <strong>{label(id)}</strong> · {description}
          </p>
        ))}
      </details>
    </section>
  )
}
function Privileges({ data, preview }: EditorProps) {
  const [base, setBase] = useState(data.base)
  const [readIssues, setReadIssues] = useState(data.readIssues)
  const [delegated, setDelegated] = useState(data.limits)
  const changes = [
    base !== data.base &&
      '組織預設 ' + label(data.base) + ' → ' + label(base) + '（企業上限 ' + label(data.max) + '）',
    readIssues !== data.readIssues && (readIssues ? '允許讀取者建立議題' : '禁止讀取者建立議題'),
    ...limits.map(
      ([key, title]) =>
        delegated.includes(key) !== data.limits.includes(key) &&
        title + (delegated.includes(key) ? ' 開放管理者' : ' 限組織擁有者'),
    ),
  ].filter(Boolean)
  return (
    <div className="grid gap-3">
      <label>
        成員預設儲存庫權限
        <NativeSelect
          aria-label="成員預設儲存庫權限"
          value={base}
          onChange={(e) => setBase(e.target.value)}
        >
          {baseOptions.map(option)}
        </NativeSelect>
      </label>
      <p>
        目前生效 {label(data.effective)} · 企業上限 {label(data.max)}。預設權限不適用於外部協作者。
      </p>
      {data.review.length > 0 && (
        <details>
          <summary>核對讀取者能否建立議題（{data.review.length} 個儲存庫）</summary>
          <p className="break-words">{data.review.join('、')}</p>
          <p>修改說明須有維護權限，不會自動授予全庫角色或管理權。</p>
        </details>
      )}
      <label className={row}>
        允許讀取者建立議題
        <Checkbox checked={readIssues} onCheckedChange={setReadIssues} />
      </label>
      <div>
        <h3 className="font-semibold">儲存庫管理者可執行的操作</h3>
        <p className="text-muted-foreground">
          未勾選時僅限組織擁有者。勾選後仍受企業政策限制。自動寫入須逐版批准，刪除僅保存政策。
        </p>
        {limits.map(([key, title]) => (
          <label className={row} key={key}>
            {title}
            <Checkbox
              checked={delegated.includes(key)}
              onCheckedChange={(yes) =>
                setDelegated(yes ? [...delegated, key] : delegated.filter((k) => k !== key))
              }
            />
          </label>
        ))}
      </div>
      <Button
        disabled={!changes.length}
        onClick={() =>
          preview({
            text: '適用現有及未來的組織儲存庫。' + changes.join(' · '),
            payload: { op: 'basePermission', target: base, limits: delegated, readIssues },
          })
        }
      >
        預覽變更
      </Button>
    </div>
  )
}
function Assignments({ data, preview }: EditorProps) {
  const [editing, setEditing] = useState<Grant | 'new'>()
  const [role, setRole] = useState('read')
  const [search, setSearch] = useState('')
  const [subject, setSubject] = useState('')

  const candidates = [
    ...data.teams.map((t) => ({ key: 'team:' + t, label: '團隊 · ' + t })),
    ...data.members.map((m) => ({ key: 'user:' + m.id, label: '成員 · ' + m.label })),
  ]
  const name = (key: string) => candidates.find((c) => c.key === key)?.label ?? '資格已變更'
  const grantKey = (g: Grant) => g.kind + ':' + g.target
  function plan(key: string, previous: string, level: string) {
    const action = key.startsWith('team:') ? 'team' : 'user'
    const target = key.slice(key.indexOf(':') + 1)
    preview({
      text: `${name(key)} · ${label(previous || 'none')} → ${label(level || '移除')}。適用現有與未來的所有儲存庫（含私人儲存庫），保留其他來源的權限。`,
      payload: { op: 'roleAssignment', target, action, previous, level },
    })
  }
  function edit(grant?: Grant) {
    setEditing(grant ?? 'new')
    setSubject(grant ? grantKey(grant) : '')
    setSearch('')
    setRole(grant?.role ?? 'read')
  }
  if (editing) {
    const previous = editing === 'new' ? '' : editing.role
    const duplicate = data.grants.some((g) => grantKey(g) === subject && g.role === role)
    return (
      <div className="grid gap-3">
        {editing !== 'new' ? (
          <p>{name(subject)}</p>
        ) : (
          <>
            <Input
              aria-label="搜尋成員或團隊"
              placeholder="搜尋成員或團隊"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setSubject('')
              }}
            />
            <NativeSelect
              aria-label="分配對象"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            >
              <NativeSelectOption value="">選擇人員或團隊</NativeSelectOption>
              {candidates
                .filter((c) => c.label.toLowerCase().includes(search.trim().toLowerCase()))
                .map((c) => selectOption(c.key, c.label))}
            </NativeSelect>
          </>
        )}
        <label>
          角色
          <NativeSelect aria-label="角色" value={role} onChange={(e) => setRole(e.target.value)}>
            {roles.map(([r]) => option(r))}
          </NativeSelect>
        </label>
        <p className="text-muted-foreground">
          {duplicate ? '此對象已獲分配這個角色。' : roles.find(([id]) => id === role)?.[1]}
        </p>
        <div>
          <Button disabled={!subject || duplicate} onClick={() => plan(subject, previous, role)}>
            預覽分配
          </Button>{' '}
          <Button variant="outline" onClick={() => setEditing(undefined)}>
            取消
          </Button>
        </div>
      </div>
    )
  }
  return (
    <div>
      {!data.grants.length && <p className="py-5 text-muted-foreground">尚未分配組織角色。</p>}
      {data.grants.map((g) => {
        const key = grantKey(g)
        return (
          <div className={row} key={key + g.role}>
            <div>
              {name(key)}
              <p className="text-muted-foreground">
                {label(g.role)} · {g.kind === 'user' ? '直接分配' : '團隊成員繼承'}
              </p>
            </div>
            <div>
              <Button variant="ghost" onClick={() => edit(g)}>
                變更
              </Button>
              <Button variant="ghost" onClick={() => plan(key, g.role, '')}>
                移除
              </Button>
            </div>
          </div>
        )
      })}
      <Button className="mt-2" onClick={() => edit()}>
        新增分配
      </Button>
    </div>
  )
}
