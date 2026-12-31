import { readInvites, readMembers } from '../application/organization-workspace.dtos'
import type { InviteRow, MemberRow } from '../application/organization-workspace.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import { Input } from '@/interfaces/shadcn/input'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/interfaces/shadcn/item'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

export type GovernancePost = (operation: Record<string, string | number>) => Promise<unknown>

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
  if (row.expired) return '已到期'
  return statusLabels[row.status] ?? row.status
}

/** GitHub-style organization directory: primary tap enters `/$org` directly. */
export function OrganizationDirectory({
  creating,
  setCreating,
  organizations,
  loading = false,
  onMutated,
  post,
}: {
  creating: boolean
  setCreating: (open: boolean) => void
  organizations: ReadonlyArray<{ org: string; role: string }>
  loading?: boolean
  onMutated: () => void
  post: GovernancePost
}) {
  const [showInbox, setShowInbox] = useState(false)
  const [invites, setInvites] = useState<Array<InviteRow>>([])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function loadInbox() {
    setBusy(true)
    setNote('')
    try {
      const page = await post({ op: 'inbox', cursor: '' })
      if (!readInvites(page)) throw Error('Invalid inbox')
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
      const page = await post({ op: 'inbox', cursor: '' })
      if (!readInvites(page)) throw Error('Invalid inbox')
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
            onClick={() => setCreating(!creating)}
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
                  {invite.canRespond && (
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
        <div className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
          <ItemGroup className="gap-0">
            {organizations.map((o, idx) => (
              <div key={o.org}>
                {idx > 0 && <Separator inset />}
                <Item
                  render={<Link to="/$owner" params={{ owner: o.org }} />}
                  className="min-h-14 rounded-none px-4"
                >
                  <IconTile name="building" tone="amber" />
                  <ItemContent>
                    <ItemTitle>{o.org}</ItemTitle>
                    <ItemDescription>{roleLabels[o.role] ?? o.role}</ItemDescription>
                  </ItemContent>
                  <Icon name="chevron-right" className="text-muted-foreground/70" />
                </Item>
              </div>
            ))}
          </ItemGroup>
        </div>
      ) : (
        !loading && (
          <p className="text-sm text-muted-foreground">
            尚未加入任何組織。可點擊上方「新增組織」建立，或查看「收到的邀請」。
          </p>
        )
      )}
    </div>
  )
}

/** Single-organization member & sent-invitation management embedded inside `/$org`. */
export function OrganizationMembersPanel({
  titles,
  org,
  canAdmin,
  onMutated,
  post,
}: {
  org: string
  canAdmin: boolean
  titles?: ReadonlyMap<string, string>
  onMutated?: () => void
  post: GovernancePost
}) {
  const [view, setView] = useState<'members' | 'sent'>('members')
  const [members, setMembers] = useState<Array<MemberRow>>([])
  const [sent, setSent] = useState<Array<InviteRow>>([])
  const [pendingAction, setPendingAction] = useState<{
    key: string
    op: 'owner' | 'member' | 'remove' | 'revoke'
    target: string
    id: string
  } | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [hasMore, setHasMore] = useState(false)

  async function run(targetView: 'members' | 'sent', change?: Record<string, string>, cursor = '') {
    setBusy(true)
    setNote('')
    setPendingAction(null)
    try {
      if (change) {
        await post(change)
        if (change.op === 'remove') onMutated?.()
        setNote('已完成')
      }
      const page = await post({ op: targetView, org, cursor })
      if (targetView === 'members') {
        if (!readMembers(page)) throw Error('Invalid members')
        const next = page
        setMembers((prev) => (cursor ? [...prev, ...next] : next))
      } else {
        if (!readInvites(page)) throw Error('Invalid invites')
        const next = page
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
    void run(op === 'revoke' ? 'sent' : 'members', { op, org, id, target })
  }

  const lastMember = members.at(-1)
  const lastInvite = sent.at(-1)

  return (
    <fieldset disabled={busy} className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">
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
          <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
            {members.map((m) => (
              <div
                key={m.userId}
                className="flex min-h-13 flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
              >
                <span className="min-w-0 break-all">
                  {m.label ?? m.userId}
                  {titles?.has(m.userId) ? ' · ' + titles.get(m.userId) : ''} ·{' '}
                  <span className="text-muted-foreground">{roleLabels[m.role] ?? m.role}</span>
                </span>
                {m.canRemove && (
                  <div className="flex flex-wrap gap-1.5">
                    {pendingAction &&
                    (pendingAction.key === `role:${m.userId}` ||
                      pendingAction.key === `remove:${m.userId}`) ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() =>
                            confirmAction(pendingAction.op, pendingAction.target, pendingAction.id)
                          }
                        >
                          確認
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setPendingAction(null)}
                        >
                          取消
                        </Button>
                      </>
                    ) : (
                      <>
                        {m.roleAction && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              m.roleAction &&
                              setPendingAction({
                                key: `role:${m.userId}`,
                                op: m.roleAction,
                                target: m.userId,
                                id: '',
                              })
                            }
                          >
                            {m.role === 'owner' ? '降為成員' : '升為擁有者'}
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() =>
                            setPendingAction({
                              key: `remove:${m.userId}`,
                              op: 'remove',
                              target: m.userId,
                              id: '',
                            })
                          }
                        >
                          移除
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          !busy && <p className="text-sm text-muted-foreground">目前沒有成員資料。</p>
        )
      ) : sent.length > 0 ? (
        <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
          {sent.map((invite) => (
            <div
              key={invite.id}
              className="flex min-h-13 flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
            >
              <span className="min-w-0 break-all">
                {invite.label ?? invite.target ?? invite.id} · {formatInviteStatus(invite)}
              </span>
              {invite.canRevoke &&
                (pendingAction?.key === `revoke:${invite.id}` ? (
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => confirmAction('revoke', invite.target ?? '', invite.id)}
                    >
                      確認撤銷
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setPendingAction(null)}
                    >
                      取消
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() =>
                      setPendingAction({
                        key: `revoke:${invite.id}`,
                        op: 'revoke',
                        target: invite.target ?? '',
                        id: invite.id,
                      })
                    }
                  >
                    撤銷
                  </Button>
                ))}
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
    </fieldset>
  )
}
