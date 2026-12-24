import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { Label } from '@/interfaces/shadcn/label'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { useState } from 'react'

type Node = {
  team: string
  parent: string
  role: 'member' | 'maintainer' | 'inherited' | null
  owner: boolean
}
type Person = { userId: string; role: 'maintainer' | 'member' }
type Props = {
  org: string
  owner: boolean
  post: (data: Record<string, string>) => Promise<unknown>
}
const labels = { member: '直接成員', maintainer: '維護者', inherited: '繼承成員' }
export function Teams({ org, owner, post }: Props) {
  const [nodes, setNodes] = useState<Array<Node> | null>(null)
  const [roster, setRoster] = useState({ selected: '', people: [] as Array<Person>, more: false })
  const { selected, people, more } = roster
  const [candidates, setCandidates] = useState<Array<{ userId: string; label: string }>>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const current = nodes?.find((n) => n.team === selected)
  const admin = current?.owner ?? owner
  const editor = admin || current?.role === 'maintainer'
  async function run(action: string, team = '', target = '', parent = '', cursor = '') {
    if (action === 'delete' && !window.confirm('確定刪除空團隊 ' + team + '？')) return
    setBusy(true)
    setError('')
    try {
      const base = { op: 'team', org }
      if (action !== 'list' && action !== 'roster')
        await post({ ...base, action, team, target, parent })
      const next = action === 'delete' ? '' : team
      const tree = cursor ? nodes : ((await post({ ...base, action: 'list' })) as Array<Node>)
      const page = next
        ? ((await post({ ...base, action: 'roster', team: next, cursor })) as Array<Person>)
        : []
      const node = tree?.find((entry) => entry.team === next)
      setCandidates(
        node && (node.owner || node.role === 'maintainer')
          ? ((await post({ ...base, action: 'candidates', team: next })) as Array<{
              userId: string
              label: string
            }>)
          : [],
      )
      setNodes(tree)
      setRoster({
        selected: next,
        people: cursor ? [...people, ...page] : page,
        more: page.length === 25,
      })
    } catch {
      setError('未完成。請重新整理團隊，確認權限、組織資格與父子關係。僅可刪除空的末層團隊。')
    } finally {
      setBusy(false)
    }
  }
  return (
    <fieldset disabled={busy} className="grid min-w-0 gap-2 border-y border-input py-3">
      <Button type="button" onClick={() => run('list')}>
        {nodes ? '重新整理團隊' : '組織團隊'}
      </Button>
      {nodes && (
        <>
          {admin && (
            <form
              className="grid gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                const slug = new FormData(e.currentTarget).get('slug')
                if (typeof slug === 'string')
                  void run('create', slug.trim().toLowerCase(), '', selected)
              }}
            >
              <Input name="slug" placeholder="團隊代號" required maxLength={39} />
              <Button type="submit">
                {selected ? '在 ' + selected + ' 建立子團隊' : '建立頂層團隊'}
              </Button>
            </form>
          )}
          {nodes.map((n) => (
            <Button
              type="button"
              key={n.team}
              aria-pressed={n.team === selected}
              className="text-left aria-pressed:ring-2"
              onClick={() => run('roster', n.team)}
            >
              {n.parent && n.parent + ' → '}
              {n.team}
              {n.role && ' · ' + labels[n.role]}
            </Button>
          ))}
          {current && (
            <>
              <strong>{selected} · 直接成員</strong>
              {admin && (
                <>
                  <Label>
                    父團隊
                    <NativeSelect
                      className="w-full bg-muted p-2"
                      value={current.parent}
                      onChange={(e) => run('move', selected, '', e.target.value)}
                    >
                      <NativeSelectOption value="">無（頂層）</NativeSelectOption>
                      {nodes
                        .filter((n) => n.team !== selected)
                        .map((n) => (
                          <NativeSelectOption key={n.team} value={n.team}>
                            {n.team}
                          </NativeSelectOption>
                        ))}
                    </NativeSelect>
                  </Label>
                  <Button type="button" onClick={() => run('delete', selected)}>
                    刪除空團隊
                  </Button>
                </>
              )}
              {editor && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    const id = new FormData(e.currentTarget).get('account')
                    if (typeof id === 'string') void run('add', selected, id.trim())
                  }}
                >
                  <NativeSelect
                    required
                    name="account"
                    aria-label="選擇成員"
                    defaultValue=""
                    className="w-full"
                  >
                    <NativeSelectOption value="">選擇成員</NativeSelectOption>
                    {candidates.map((member) => (
                      <NativeSelectOption key={member.userId} value={member.userId}>
                        {member.label}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  <Button type="submit" disabled={!candidates.length}>
                    加入團隊
                  </Button>
                </form>
              )}
              {people.map((p) => (
                <div key={p.userId} className="grid gap-1">
                  {p.userId} · {labels[p.role]}
                  {admin && (
                    <Button
                      type="button"
                      onClick={() =>
                        run(p.role === 'member' ? 'promote' : 'demote', selected, p.userId)
                      }
                    >
                      {p.role === 'member' ? '任命維護者' : '解除維護者'}
                    </Button>
                  )}
                  {(admin || (editor && p.role === 'member')) && (
                    <Button type="button" onClick={() => run('drop', selected, p.userId)}>
                      移出團隊
                    </Button>
                  )}
                </div>
              ))}
              {more && (
                <Button
                  type="button"
                  onClick={() => run('roster', selected, '', '', people.at(-1)?.userId)}
                >
                  更多成員
                </Button>
              )}
            </>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  )
}
