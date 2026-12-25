import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { useState } from 'react'

type Entry = { owner: string; name: string; permission: 'admin' | 'write' | 'read' }
type Detail = Entry & {
  description: string
  visibility: 'internal' | 'private'
  affiliated: boolean
  relationship: 'owner' | 'outside' | 'team' | 'collaborator' | 'internal'
}
type Grant = {
  type: 'user' | 'outside' | 'team' | 'enterprise'
  target: string
  level: 'read' | 'write'
}
type Props = {
  org: string
  user: string
  owner: boolean
  post: (data: Record<string, string>) => Promise<unknown>
}
const levels = { admin: '管理', write: '寫入', read: '讀取' }
const relationships = {
  owner: '擁有者',
  internal: '企業內部',
  enterprise: '企業團隊',
  outside: '外部協作者',
  team: '團隊',
  collaborator: '協作者',
}
function field(form: HTMLFormElement, name: string) {
  const value = new FormData(form).get(name)
  return typeof value === 'string' ? value.trim() : ''
}
export function Repositories({ org, user, owner, post }: Props) {
  const [view, setView] = useState<
    | { mode: 'list' | 'shared'; entries: Array<Entry> }
    | { mode: 'detail'; detail: Detail; grants: Array<Grant> }
    | null
  >(null)
  const mode = view?.mode
  const entries = view && view.mode !== 'detail' ? view.entries : []
  const detail = view?.mode === 'detail' ? view.detail : null
  const grants = view?.mode === 'detail' ? view.grants : []
  const [grantType, setGrantType] = useState('grant')
  const [grantChoices, setGrantChoices] = useState<{
    teams: Array<string>
    enterpriseTeams: Array<string>
  }>({ teams: [], enterpriseTeams: [] })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const scope = org ? 'organization:' + org : 'personal:' + user
  async function run(action: string, key = scope, name = '', args: Record<string, string> = {}) {
    setBusy(true)
    setError('')
    const [kind, ownerId] = key.split(':')
    const base = { op: 'repository', kind, ownerId, name }
    try {
      if (action === 'list' || action === 'shared') {
        setView({ mode: action, entries: (await post({ ...base, action })) as Array<Entry> })
        return
      }
      if (action !== 'view') await post({ ...base, action, ...args })
      const result = (await post({ ...base, action: 'view' })) as Detail
      const rights =
        result.permission === 'admin'
          ? ((await post({ ...base, action: 'access' })) as Array<Grant>)
          : []
      setGrantType('grant')
      setGrantChoices(
        result.permission === 'admin'
          ? ((await post({ ...base, action: 'grantChoices' })) as typeof grantChoices)
          : { teams: [], enterpriseTeams: [] },
      )
      setView({ mode: 'detail', detail: result, grants: rights })
    } catch {
      setView(null)
      setError('無法完成操作，請確認名稱、帳號或團隊代號及存取資格。')
    } finally {
      setBusy(false)
    }
  }
  return (
    <fieldset disabled={busy} className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">儲存庫與分享</h2>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={mode === 'list' ? 'default' : 'outline'}
            onClick={() => run('list')}
          >
            {org ? org + ' 的儲存庫' : '個人儲存庫'}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === 'shared' ? 'default' : 'outline'}
            onClick={() => run('shared')}
          >
            直接分享給我
          </Button>
        </div>
      </div>

      {mode === 'list' && (!org || owner) && (
        <form
          className="grid gap-2 sm:grid-cols-[1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault()
            void run('create', scope, field(e.currentTarget, 'name'))
          }}
        >
          <Input required maxLength={100} name="name" placeholder="儲存庫名稱" />
          <Button type="submit" size="sm">
            建立私人儲存庫
          </Button>
        </form>
      )}

      {(mode === 'list' || mode === 'shared') &&
        (entries.length ? (
          <div className="flex flex-wrap gap-2">
            {entries.map((r) => (
              <Button
                type="button"
                size="sm"
                variant="outline"
                key={r.owner + '/' + r.name}
                onClick={() => run('view', r.owner, r.name)}
              >
                {r.owner.split(':')[1]} / {r.name} · {levels[r.permission]}
              </Button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">尚無儲存庫</p>
        ))}

      {detail && (
        <div className="grid gap-3 rounded-lg border border-border bg-background/60 p-3 text-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <strong>
              {detail.owner.split(':')[1]} / {detail.name}
            </strong>
            <span className="text-xs text-muted-foreground">
              {detail.visibility === 'internal' ? 'Internal · ' : ''}
              {relationships[detail.relationship]} · {levels[detail.permission]}
            </span>
          </div>
          {detail.permission === 'read' ? (
            <p className="text-sm text-muted-foreground">{detail.description || '尚無說明'}</p>
          ) : (
            <form
              key={detail.name + detail.description}
              className="grid gap-2 sm:grid-cols-[1fr_auto]"
              onSubmit={(e) => {
                e.preventDefault()
                void run('edit', detail.owner, detail.name, {
                  description: field(e.currentTarget, 'description'),
                })
              }}
            >
              <Input
                maxLength={500}
                name="description"
                aria-label="儲存庫說明"
                defaultValue={detail.description}
              />
              <Button type="submit" size="sm">
                儲存說明
              </Button>
            </form>
          )}
          {detail.permission === 'admin' && (
            <>
              {detail.affiliated && (
                <div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const target = detail.visibility === 'internal' ? 'private' : 'internal'
                      if (
                        target === 'private' ||
                        window.confirm('企業內所有關聯組織的成員都能讀取，確定開放？')
                      )
                        void run('visibility', detail.owner, detail.name, { target })
                    }}
                  >
                    {detail.visibility === 'internal' ? '改為私人' : '開放企業內部讀取'}
                  </Button>
                </div>
              )}
              <form
                className="grid gap-2 sm:grid-cols-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  void run(field(form, 'action'), detail.owner, detail.name, {
                    target: field(form, 'target'),
                    level: field(form, 'level'),
                  })
                }}
              >
                <NativeSelect
                  name="action"
                  value={grantType}
                  onChange={(event) => setGrantType(event.target.value)}
                  aria-label="授權對象"
                  className="w-full"
                >
                  {detail.affiliated && (
                    <NativeSelectOption value="enterpriseTeam">企業團隊</NativeSelectOption>
                  )}
                  <NativeSelectOption value="grant">個人（可授權組織外人員）</NativeSelectOption>
                  {detail.owner.startsWith('organization:') && (
                    <NativeSelectOption value="team">同組織團隊</NativeSelectOption>
                  )}
                </NativeSelect>
                {grantType === 'grant' ? (
                  <Input key="person" name="target" required placeholder="協作者 @handle" />
                ) : (
                  <NativeSelect
                    key={grantType}
                    name="target"
                    required
                    defaultValue=""
                    aria-label="選擇授權團隊"
                    className="w-full"
                  >
                    <NativeSelectOption value="">選擇團隊</NativeSelectOption>
                    {(grantType === 'team' ? grantChoices.teams : grantChoices.enterpriseTeams).map(
                      (team) => (
                        <NativeSelectOption key={team} value={team}>
                          {team}
                        </NativeSelectOption>
                      ),
                    )}
                  </NativeSelect>
                )}
                <NativeSelect name="level" aria-label="權限" className="w-full">
                  <NativeSelectOption value="read">讀取</NativeSelectOption>
                  <NativeSelectOption value="write">寫入</NativeSelectOption>
                </NativeSelect>
                <Button type="submit" size="sm">
                  新增或更新授權
                </Button>
              </form>
              {grants.length > 0 && (
                <div className="grid gap-1.5">
                  {grants.map((g) => (
                    <div
                      key={g.type + g.target}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 px-3 py-2 text-xs"
                    >
                      <span>
                        {g.type === 'user' ? '協作者' : relationships[g.type]} · {g.target} ·{' '}
                        {levels[g.level]}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        onClick={() =>
                          run(
                            g.type === 'enterprise'
                              ? 'unenterprise'
                              : g.type === 'team'
                                ? 'unteam'
                                : 'revoke',
                            detail.owner,
                            detail.name,
                            {
                              target: g.target,
                            },
                          )
                        }
                      >
                        撤銷授權
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}
