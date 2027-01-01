import { baseOptions } from '../../../shared/kernel/repository-permission'
import type { Grant, RoleSettings } from '../application/organization-workspace.dtos'
import { useState } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/interfaces/shadcn/sheet'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/interfaces/shadcn/table'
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
function label(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

type Preview = { text: string; payload: RoleChange }
type EditorProps = { data: RoleSettings; preview: (change: Preview) => void }
export function OrganizationRoles(props: Props) {
  return <RoleSettingsPanel key={props.data.revision} {...props} />
}
function RoleSettingsPanel({ data, save }: Props) {
  const [pending, preview] = useState<Preview | null>(null)
  const change = useMutation({ mutationFn: save, retry: false, onSuccess: () => preview(null) })
  function cancel() {
    preview(null)
    change.reset()
  }
  return (
    <section className="grid min-w-0 gap-3 rounded-xl border bg-card p-4 text-sm">
      <h2 className="font-semibold">Access · Organization roles</h2>
      <p className="text-muted-foreground">
        全庫角色適用於組織所有現有及未來儲存庫，包含 private。
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Repository roles</TableHead>
            <TableHead>全庫角色</TableHead>
            <TableHead>用途</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {roles.map(([id, description]) => (
            <TableRow key={id}>
              <TableCell>{label(id)}</TableCell>
              <TableCell>All-repository {id}</TableCell>
              <TableCell className="whitespace-normal">{description}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['Role assignments', Assignments],
            ['Member privileges', Privileges],
          ] as const
        ).map(([title, Editor]) => (
          <Sheet
            key={title}
            onOpenChange={(open, event) => {
              if (change.isPending) event.cancel()
              else if (!open) cancel()
            }}
          >
            <SheetTrigger render={<Button variant="outline" />}>{title}</SheetTrigger>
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
    </section>
  )
}
function Privileges({ data, preview }: EditorProps) {
  const [base, setBase] = useState(data.base)
  const [readIssues, setReadIssues] = useState(data.readIssues)
  const [delegated, setDelegated] = useState(data.limits)
  return (
    <div className="grid gap-3">
      <label>
        Base permissions · 成員預設儲存庫權限
        <NativeSelect
          aria-label="Base permissions"
          value={base}
          onChange={(e) => setBase(e.target.value)}
        >
          {baseOptions.map((b) => (
            <NativeSelectOption key={b} value={b}>
              {label(b)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </label>
      <p>
        目前設定 {label(data.base)} · 生效 {label(data.effective)} · 企業上限 {label(data.max)}
        。基本權限不適用於外部協作者。
      </p>
      {data.review.length > 0 && (
        <details>
          <summary>切換前核對各庫權限</summary>
          {data.review.map((repositoryName) => (
            <p key={repositoryName}>
              {repositoryName} · Read 開單須確認啟用，Write 修改說明改由 Maintain，無自動新增全庫或
              Admin 分配。
            </p>
          ))}
        </details>
      )}
      <Button
        variant="outline"
        aria-pressed={readIssues}
        onClick={() => setReadIssues(!readIssues)}
      >
        Read 建立議題 · {readIssues ? '允許' : '關閉'}
      </Button>
      <h4 className="font-semibold">Modify Admin Role</h4>
      <p className="text-muted-foreground">
        限制仍受企業政策約束。自動寫入須逐一批准工作流程版本。刪除僅保存政策，功能開放後適用。
      </p>
      {limits.map(([key, title]) => (
        <label className={row} key={key}>
          {title}
          <NativeSelect
            value={delegated.includes(key) ? 'admin' : 'owner'}
            onChange={(e) =>
              setDelegated(
                e.target.value === 'admin'
                  ? [...delegated, key]
                  : delegated.filter((v) => v !== key),
              )
            }
          >
            <NativeSelectOption value="owner">僅 Owner</NativeSelectOption>
            <NativeSelectOption value="admin">允許庫 Admin</NativeSelectOption>
          </NativeSelect>
        </label>
      ))}
      <Button
        onClick={() =>
          preview({
            text: [
              '適用所有新舊組織庫和成員。基本權限 ' + label(data.base) + ' → ' + label(base),
              readIssues === data.readIssues
                ? ''
                : readIssues
                  ? '開放 Read 建單'
                  : '關閉 Read 建單',
              ...limits.map(([k, title]) =>
                delegated.includes(k) === data.limits.includes(k)
                  ? ''
                  : title + (delegated.includes(k) ? ' 開放 Admin' : ' 限 Owner'),
              ),
            ]
              .filter(Boolean)
              .join(' · '),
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
  const [editing, setEditing] = useState<Grant | 'new' | null>(null)
  const [search, setSearch] = useState('')
  const [subject, setSubject] = useState('')
  const [role, setRole] = useState('read')
  const candidates = [
    ...data.teams.map((t) => ({ key: 'team:' + t, label: 'Team · ' + t })),
    ...data.members.map((m) => ({ key: 'user:' + m.id, label: 'User · ' + m.label })),
  ]
  const name = (key: string) => candidates.find((c) => c.key === key)?.label ?? '資格已變更'
  function plan(key: string, previous: string, level: string) {
    const [action, target] = key.split(':')
    if (action !== 'user' && action !== 'team') throw Error('Invalid subject')
    preview({
      text:
        name(key) +
        ' · ' +
        (previous || '無') +
        ' → ' +
        (level || '移除') +
        '，影響所有現有和未來儲存庫（含 private）。其他來源仍保留。',
      payload: { op: 'roleAssignment', target, action, previous, level },
    })
  }
  if (editing) {
    const previous = editing === 'new' ? '' : editing.role
    return (
      <div className="grid gap-3">
        <label>
          角色
          <NativeSelect aria-label="角色" value={role} onChange={(e) => setRole(e.target.value)}>
            {roles.map(([r]) => (
              <NativeSelectOption key={r} value={r}>
                All-repository {r}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        {editing !== 'new' ? (
          <p>{name(subject)}</p>
        ) : (
          <>
            <Input
              placeholder="搜尋成員或 Team"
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
              <NativeSelectOption value="">選擇人員或 Team</NativeSelectOption>
              {candidates
                .filter((c) => c.label.toLowerCase().includes(search.trim().toLowerCase()))
                .map((c) => (
                  <NativeSelectOption key={c.key} value={c.key}>
                    {c.label}
                  </NativeSelectOption>
                ))}
            </NativeSelect>
          </>
        )}
        <div>
          <Button
            disabled={!subject || previous === role}
            onClick={() => plan(subject, previous, role)}
          >
            預覽分配
          </Button>{' '}
          <Button
            variant="outline"
            onClick={() => {
              setEditing(null)
            }}
          >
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
        const key = g.kind + ':' + g.target
        return (
          <div className={row} key={key + g.role}>
            <div>
              {name(key)}
              <p className="text-muted-foreground">
                All-repository {g.role} · {g.kind === 'user' ? '直接分配' : '團隊成員繼承'}
              </p>
            </div>
            <div>
              <Button
                variant="ghost"
                onClick={() => {
                  setSubject(key)
                  setEditing(g)
                  setRole(g.role)
                }}
              >
                變更
              </Button>
              <Button variant="ghost" onClick={() => plan(key, g.role, '')}>
                移除
              </Button>
            </div>
          </div>
        )
      })}
      <Button
        className="mt-2"
        onClick={() => {
          setEditing('new')
          setSubject('')
          setSearch('')
          setRole('read')
        }}
      >
        Assign role
      </Button>
    </div>
  )
}
