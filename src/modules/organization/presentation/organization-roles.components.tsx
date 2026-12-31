import type { Grant, RoleSettings } from '../application/organization-workspace.dtos'
import { useState } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'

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
const baseOptions = ['none', 'read', 'triage', 'moderate', 'write']
const tabs = ['Role management', 'Role assignments', 'Repository roles', 'Member privileges']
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
export function OrganizationRoles({ data, save }: Props) {
  const [tab, setTab] = useState(0)
  return (
    <section className="grid min-w-0 gap-3 rounded-xl border bg-card p-4 text-sm">
      <h2 className="font-semibold">Access · Organization roles</h2>
      <nav className="flex flex-wrap gap-1" aria-label="Access">
        {tabs.map((name, index) => (
          <Button
            key={name}
            variant={tab === index ? 'secondary' : 'ghost'}
            aria-pressed={tab === index}
            onClick={() => setTab(index)}
          >
            {name}
          </Button>
        ))}
      </nav>
      <h3 className="font-semibold">{tabs[tab]}</h3>
      {tab === 0 || tab === 2 ? (
        <div>
          {tab === 0 ? (
            <p className="text-muted-foreground">適用於組織所有現有及未來儲存庫，包含 private。</p>
          ) : (
            <Button variant="link" onClick={() => setTab(3)}>
              設定基本權限
            </Button>
          )}
          {roles.map(([id, description]) => (
            <div key={id} className={row}>
              <strong>{tab === 0 ? 'All-repository ' + id : label(id)}</strong>
              <span>{description}</span>
              {tab === 2 && id === 'admin' && (
                <Button variant="link" onClick={() => setTab(3)}>
                  Modify Admin Role
                </Button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <RoleEditor key={tab + '-' + data.revision} {...{ data, save }} policy={tab === 3} />
      )}
    </section>
  )
}
function RoleEditor({ data, save, policy }: Props & { policy: boolean }) {
  const [editing, setEditing] = useState<Grant | null>(null)
  const [adding, setAdding] = useState(false)
  const [search, setSearch] = useState('')
  const [subject, setSubject] = useState('')
  const [role, setRole] = useState('read')
  const [base, setBase] = useState(data.base)
  const [readIssues, setReadIssues] = useState(data.readIssues)
  const [delegated, setDelegated] = useState(data.limits)
  const [pending, setPending] = useState<{ text: string; payload: RoleChange } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const candidates = [
    ...data.teams.map((t) => ({ key: 'team:' + t, label: 'Team · ' + t })),
    ...data.members.map((m) => ({ key: 'user:' + m.id, label: 'User · ' + m.label })),
  ]
  const name = (key: string) => candidates.find((c) => c.key === key)?.label ?? '資格已變更'
  function plan(key: string, previous: string, level: string) {
    const [action, target] = key.split(':')
    if (action !== 'user' && action !== 'team') throw Error('Invalid subject')
    setPending({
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
  async function commit() {
    if (!pending || busy) return
    setBusy(true)
    try {
      await save({ ...pending.payload, confirmed: true, revision: data.revision })
      setPending(null)
      setEditing(null)
      setAdding(false)
    } catch {
      setError('更新失敗，請重新整理確認版本、資格與權限。')
    } finally {
      setBusy(false)
    }
  }
  if (pending)
    return (
      <div className="space-y-3 rounded-lg border p-3">
        <p>{pending.text}</p>
        {error && <p role="alert">{error}</p>}
        <Button disabled={busy} onClick={() => void commit()}>
          確認變更
        </Button>{' '}
        <Button
          disabled={busy}
          variant="outline"
          onClick={() => {
            setPending(null)
            setError('')
          }}
        >
          取消
        </Button>
      </div>
    )
  if (policy)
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
                {repositoryName} · Read 開單須確認啟用，Write 修改說明改由
                Maintain，無自動新增全庫或 Admin 分配。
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
            setPending({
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
  if (adding || editing)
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
        {editing ? (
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
            disabled={!subject || editing?.role === role}
            onClick={() => plan(subject, editing?.role ?? '', role)}
          >
            預覽分配
          </Button>{' '}
          <Button
            variant="outline"
            onClick={() => {
              setAdding(false)
              setEditing(null)
            }}
          >
            取消
          </Button>
        </div>
      </div>
    )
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
          setAdding(true)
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
