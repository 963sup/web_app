import { Button } from '@/interfaces/shadcn/button'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import { Input } from '@/interfaces/shadcn/input'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/interfaces/shadcn/item'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

export type GovernancePost = (operation: Record<string, string | number>) => Promise<any>

type MemberRow = {
  org: string
  userId: string
  label?: string
  role: string
}

type InviteRow = {
  id: string
  org: string
  target?: string
  label?: string
  status: string
  expires: number
}

type SecurityRow = {
  id?: string
  issued: number
  current: boolean
  provider: string
  boundAt: number
}

const roleLabels: Record<string, string> = {
  owner: '擁有者',
  member: '成員',
}

const statusLabels: Record<string, string> = {
  pending: '待處理',
  accepted: '已接受',
  declined: '已拒絕',
  revoked: '已撤銷',
}

function field(data: FormData, key: string) {
  const value = data.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function formatInviteStatus(row: InviteRow) {
  if (row.status === 'pending' && row.expires <= Date.now()) return '已到期'
  return statusLabels[row.status] ?? row.status
}

/** GitHub-style organization directory: primary tap enters `/$org` directly. */
export function OrganizationDirectory({
  organizations,
  loading = false,
  onMutated,
  post,
}: {
  organizations: ReadonlyArray<{ org: string; role: string }>
  loading?: boolean
  onMutated: () => void
  post: GovernancePost
}) {
  const [creating, setCreating] = useState(false)
  const [showInbox, setShowInbox] = useState(false)
  const [invites, setInvites] = useState<Array<InviteRow>>([])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function loadInbox() {
    setBusy(true)
    setNote('')
    try {
      const page = (await post({ op: 'inbox', org: '', cursor: '' })) as Array<InviteRow>
      setInvites(page)
    } catch {
      setNote('無法載入邀請，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  async function createOrg(org: string, name: string) {
    setBusy(true)
    setNote('')
    try {
      await post({ op: 'create', org, name })
      setCreating(false)
      setNote('已建立組織')
      onMutated()
    } catch {
      setNote('建立失敗，請確認代號格式（英數與連字號）是否重複。')
    } finally {
      setBusy(false)
    }
  }

  async function respondInvite(op: 'accept' | 'decline', invite: InviteRow) {
    setBusy(true)
    setNote('')
    try {
      await post({ op, org: invite.org, id: invite.id, target: '' })
      const page = (await post({ op: 'inbox', org: '', cursor: '' })) as Array<InviteRow>
      setInvites(page)
      if (op === 'accept') onMutated()
      setNote(op === 'accept' ? '已接受邀請' : '已拒絕邀請')
    } catch {
      setNote('操作未完成，請確認邀請是否仍在效期內。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-w-0 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">組織</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={showInbox ? 'default' : 'outline'}
            onClick={() => {
              const next = !showInbox
              setShowInbox(next)
              if (next) void loadInbox()
            }}
          >
            收到的邀請
          </Button>
          <Button
            type="button"
            size="sm"
            variant={creating ? 'secondary' : 'outline'}
            onClick={() => setCreating((v) => !v)}
          >
            {creating ? '取消' : '新增組織'}
          </Button>
        </div>
      </div>

      {note && (
        <p role="status" className="text-xs text-muted-foreground">
          {note}
        </p>
      )}

      {creating && (
        <form
          className="grid gap-2 rounded-xl border border-border bg-card p-4 sm:grid-cols-[1fr_1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            const data = new FormData(form)
            void createOrg(field(data, 'org'), field(data, 'name')).then(() => form.reset())
          }}
        >
          <Input name="org" required maxLength={39} placeholder="組織代號（英數與連字號）" />
          <Input name="name" required maxLength={100} placeholder="組織名稱" />
          <Button type="submit" disabled={busy}>
            建立組織
          </Button>
        </form>
      )}

      {showInbox && (
        <section
          aria-label="收到的邀請"
          className="grid gap-3 rounded-xl border border-border bg-card p-4"
        >
          <h2 className="text-sm font-semibold">收到的邀請</h2>
          {invites.length > 0 ? (
            <div className="grid gap-2">
              {invites.map((invite) => (
                <div
                  key={invite.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2.5 text-sm"
                >
                  <span className="min-w-0 break-all">
                    {invite.org} · {formatInviteStatus(invite)}
                  </span>
                  {invite.status === 'pending' && invite.expires > Date.now() && (
                    <div className="flex gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy}
                        onClick={() => void respondInvite('accept', invite)}
                      >
                        接受
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void respondInvite('decline', invite)}
                      >
                        拒絕
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            !busy && <p className="text-sm text-muted-foreground">目前沒有收到的邀請。</p>
          )}
        </section>
      )}

      {organizations.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <ItemGroup className="gap-0">
            {organizations.map((o, idx) => (
              <div key={o.org}>
                {idx > 0 && <Separator />}
                <Item render={<Link to="/$owner" params={{ owner: o.org }} />} className="min-h-14">
                  <IconTile name="building" tone="amber" />
                  <ItemContent>
                    <ItemTitle>{o.org}</ItemTitle>
                    <ItemDescription>
                      /{o.org} · {roleLabels[o.role] ?? o.role}
                    </ItemDescription>
                  </ItemContent>
                  <Icon name="chevron-right" className="text-muted-foreground" />
                </Item>
              </div>
            ))}
          </ItemGroup>
        </div>
      ) : (
        !loading && (
          <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
            尚未加入任何組織。可點擊上方「新增組織」建立，或查看「收到的邀請」。
          </p>
        )
      )}
    </div>
  )
}

/** Single-organization member & sent-invitation management embedded inside `/$org`. */
export function OrganizationMembersPanel({
  org,
  canAdmin,
  post,
}: {
  org: string
  canAdmin: boolean
  post: GovernancePost
}) {
  const [view, setView] = useState<'members' | 'sent'>('members')
  const [members, setMembers] = useState<Array<MemberRow>>([])
  const [sent, setSent] = useState<Array<InviteRow>>([])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [hasMore, setHasMore] = useState(false)

  async function run(targetView: 'members' | 'sent', change?: Record<string, string>, cursor = '') {
    setBusy(true)
    setNote('')
    try {
      if (change) {
        await post(change)
        setNote('已完成')
      }
      const page = (await post({ op: targetView, org, cursor })) as Array<MemberRow | InviteRow>
      if (targetView === 'members') {
        const next = page as Array<MemberRow>
        setMembers((prev) => (cursor ? [...prev, ...next] : next))
      } else {
        const next = page as Array<InviteRow>
        setSent((prev) => (cursor ? [...prev, ...next] : next))
      }
      setHasMore(page.length === 25)
      setView(targetView)
    } catch {
      setNote('操作未完成。請確認權限、對象代號與登入時效。')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    void run('members')
  }, [org])

  function confirmAction(op: 'owner' | 'member' | 'remove' | 'revoke', target: string, id = '') {
    if (!window.confirm('確認執行這項成員權限變更？')) return
    void run(op === 'revoke' ? 'sent' : 'members', { op, org, id, target })
  }

  const lastMember = members.at(-1)
  const lastInvite = sent.at(-1)

  return (
    <fieldset disabled={busy} className="grid min-w-0 gap-4">
      <section className="grid min-w-0 gap-4 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">
            {view === 'members' ? '已加入成員' : '已送出邀請'}
          </h2>
          {canAdmin && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void run(view === 'sent' ? 'members' : 'sent')}
            >
              {view === 'sent' ? '查看已加入成員' : '查看已送出邀請'}
            </Button>
          )}
        </div>

        {canAdmin && (
          <form
            className="grid gap-2 sm:grid-cols-[1fr_auto]"
            onSubmit={(e) => {
              e.preventDefault()
              const form = e.currentTarget
              const target = field(new FormData(form), 'target')
              if (!target) return
              void run('sent', { op: 'invite', org, target }).then(() => form.reset())
            }}
          >
            <Input name="target" required placeholder="邀請對象的 @代號 或帳號 ID" />
            <Button type="submit">邀請成員</Button>
          </form>
        )}

        {view === 'members' ? (
          members.length > 0 ? (
            <div className="grid gap-2">
              {members.map((m) => (
                <div
                  key={m.userId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2.5 text-sm"
                >
                  <span className="min-w-0 break-all">
                    {m.label ?? m.userId} ·{' '}
                    <span className="text-muted-foreground">{roleLabels[m.role] ?? m.role}</span>
                  </span>
                  {canAdmin && (
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          confirmAction(m.role === 'owner' ? 'member' : 'owner', m.userId)
                        }
                      >
                        {m.role === 'owner' ? '降為成員' : '升為擁有者'}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        onClick={() => confirmAction('remove', m.userId)}
                      >
                        移除
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            !busy && <p className="text-sm text-muted-foreground">目前沒有成員資料。</p>
          )
        ) : sent.length > 0 ? (
          <div className="grid gap-2">
            {sent.map((invite) => (
              <div
                key={invite.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2.5 text-sm"
              >
                <span className="min-w-0 break-all">
                  {invite.label ?? invite.target ?? invite.id} · {formatInviteStatus(invite)}
                </span>
                {invite.status === 'pending' && invite.expires > Date.now() && (
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() => confirmAction('revoke', invite.target ?? '', invite.id)}
                  >
                    撤銷
                  </Button>
                )}
              </div>
            ))}
          </div>
        ) : (
          !busy && <p className="text-sm text-muted-foreground">目前沒有已送出的邀請。</p>
        )}

        {hasMore && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const cursor =
                view === 'members'
                  ? lastMember
                    ? org + '_' + lastMember.userId
                    : ''
                  : lastInvite
                    ? org + '_' + (lastInvite.target ?? lastInvite.id)
                    : ''
              if (cursor) void run(view, undefined, cursor)
            }}
          >
            載入更多
          </Button>
        )}

        {(busy || note) && (
          <p role="status" className="text-xs text-muted-foreground">
            {busy ? '處理中…' : note}
          </p>
        )}
      </section>
    </fieldset>
  )
}

/** Account sessions and bound login methods for `/profile/security`. */
export function AccountSecurityPanel({ userId, post }: { userId: string; post: GovernancePost }) {
  const [tab, setTab] = useState<'methods' | 'sessions'>('methods')
  const [rows, setRows] = useState<Array<SecurityRow>>([])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function run(view: 'methods' | 'sessions', change?: Record<string, string>) {
    setBusy(true)
    setNote('')
    try {
      if (change) {
        const result = await post(change)
        if (result.signedOut) {
          window.location.reload()
          return
        }
        setNote('已完成')
      }
      const page = (await post({ op: view, org: '', cursor: '' })) as Array<SecurityRow>
      setRows(page)
      setTab(view)
    } catch {
      setNote('操作未完成。請確認權限與登入時效。')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    void run('methods')
  }, [])

  function act(op: 'logoutAll' | 'end' | 'unlink', r?: SecurityRow) {
    if (
      (op === 'unlink' || op === 'logoutAll') &&
      !window.confirm('確認執行這項操作？解除綁定會登出所有裝置。')
    )
      return
    void run(tab, { op, org: '', id: r?.id ?? '', target: '' })
  }

  return (
    <fieldset disabled={busy} className="grid min-w-0 gap-5">
      <section className="grid min-w-0 gap-4 rounded-xl border border-border bg-card p-4">
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">帳號識別資訊</summary>
          <p className="mt-1 font-mono break-all">{userId}</p>
        </details>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <nav
            aria-label="安全性分頁"
            className="flex items-center gap-1 rounded-lg bg-muted/60 p-1"
          >
            {(['sessions', 'methods'] as const).map((t) => (
              <Button
                type="button"
                size="sm"
                variant={tab === t ? 'default' : 'ghost'}
                key={t}
                onClick={() => void run(t)}
              >
                {t === 'sessions' ? '登入紀錄' : '管理登入方式'}
              </Button>
            ))}
          </nav>
          {tab === 'sessions' && (
            <Button type="button" size="sm" variant="destructive" onClick={() => act('logoutAll')}>
              登出所有裝置
            </Button>
          )}
        </div>

        {tab === 'methods' && (
          <p className="text-xs text-muted-foreground">
            解除綁定需在登入後五分鐘內完成，至少保留一種登入方式。
          </p>
        )}

        {rows.length > 0 ? (
          <div className="grid gap-2">
            {rows.map((r) => (
              <div
                key={r.id ?? r.provider + String(r.boundAt)}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2.5 text-sm"
              >
                {tab === 'sessions' ? (
                  <>
                    <span className="text-xs tabular-nums">
                      {r.current ? '目前裝置' : '其他工作階段'} ·{' '}
                      {new Date(r.issued).toLocaleString()}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => act('end', r)}
                    >
                      登出此裝置
                    </Button>
                  </>
                ) : (
                  <>
                    <span className="text-xs tabular-nums">
                      {r.provider} · {new Date(r.boundAt).toLocaleString()}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={rows.length === 1}
                      onClick={() => act('unlink', r)}
                    >
                      解除綁定
                    </Button>
                  </>
                )}
              </div>
            ))}
          </div>
        ) : (
          !busy && <p className="text-sm text-muted-foreground">目前沒有資料。</p>
        )}

        {(busy || note) && (
          <p role="status" className="text-xs text-muted-foreground">
            {busy ? '處理中…' : note}
          </p>
        )}
      </section>
    </fieldset>
  )
}
