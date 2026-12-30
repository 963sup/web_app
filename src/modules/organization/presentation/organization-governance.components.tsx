import { formatRelativeAge } from '@/interfaces/shadcn/format'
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
  org,
  canAdmin,
  onMutated,
  post,
}: {
  org: string
  canAdmin: boolean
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
                  {m.label ?? m.userId} ·{' '}
                  <span className="text-muted-foreground">{roleLabels[m.role] ?? m.role}</span>
                </span>
                {canAdmin && (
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
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setPendingAction({
                              key: `role:${m.userId}`,
                              op: m.role === 'owner' ? 'member' : 'owner',
                              target: m.userId,
                              id: '',
                            })
                          }
                        >
                          {m.role === 'owner' ? '降為成員' : '升為擁有者'}
                        </Button>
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
              {invite.status === 'pending' &&
                invite.expires > Date.now() &&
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

export type OrganizationAuditEntry = {
  id: string
  actorLabel: string
  action: string
  outcome: 'allowed' | 'denied'
  targetKind: string
  targetId: string
  occurredAtMs: number
  summary: Readonly<Record<string, string | number | boolean | null>>
}

const orgAuditActionLabels: Record<string, string> = {
  'organization.create': '建立組織',
  'organization.member-invited': '邀請成員',
  'organization.invitation-revoked': '撤銷邀請',
  'organization.invitation-accepted': '接受邀請',
  'organization.invitation-declined': '拒絕邀請',
  'organization.member-promoted': '升為組織擁有者',
  'organization.member-demoted': '降為一般成員',
  'organization.member-removed': '移除成員',
  'organization.discussion-source-changed': '更新組織討論來源',
  'organization.base-permission-changed': '更新預設儲存庫權限',
  'organization.team-created': '建立組織團隊',
  'organization.team-moved': '調整團隊層級',
  'organization.team-deleted': '刪除組織團隊',
  'organization.team-member-added': '加入團隊成員',
  'organization.team-member-removed': '移除團隊成員',
  'organization.team-member-promoted': '升為團隊維護者',
  'organization.team-member-demoted': '降為團隊成員',
  'repository.create': '建立儲存庫',
  'repository.edit': '更新儲存庫簡介',
  'repository.visibility-changed': '變更儲存庫可見度',
  'repository.archived': '封存儲存庫',
  'repository.unarchived': '解除封存儲存庫',
  'repository.transferred': '移轉儲存庫擁有權',
  'repository.access-granted': '授權個人協作',
  'repository.access-revoked': '撤銷個人協作',
  'repository.team-granted': '授權組織團隊',
  'repository.team-revoked': '撤銷組織團隊',
  'repository.enterprise-team-granted': '授權企業團隊',
  'repository.enterprise-team-revoked': '撤銷企業團隊',
}

/** Owner-only immutable governance audit log viewer for `/$org?section=audit`. */
export function OrganizationAuditPanel({
  org,
  canAdmin,
  onLoad,
}: {
  org: string
  canAdmin: boolean
  onLoad: () => Promise<Array<OrganizationAuditEntry>>
}) {
  const [entries, setEntries] = useState<Array<OrganizationAuditEntry> | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function refresh() {
    if (!canAdmin) return
    setLoading(true)
    setError('')
    try {
      setEntries(await onLoad())
    } catch {
      setError('無法載入組織稽核紀錄。')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!canAdmin) return
    let active = true
    setLoading(true)
    setError('')
    void onLoad()
      .then((rows) => {
        if (active) setEntries(rows)
      })
      .catch(() => {
        if (active) setError('無法載入組織稽核紀錄。')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [org, canAdmin])

  if (!canAdmin) {
    return <p className="text-sm text-muted-foreground">只有組織擁有者可檢視稽核紀錄。</p>
  }

  return (
    <section className="grid gap-3">
      <div className="flex items-center justify-end">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={loading}
          onClick={() => void refresh()}
        >
          <Icon name="refresh-cw" className="size-3.5" />
          重新整理
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {entries && entries.length > 0 ? (
        <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="flex min-h-13 flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
            >
              <div className="grid min-w-0 gap-0.5">
                <span className="font-medium">
                  {orgAuditActionLabels[entry.action] ?? entry.action}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {entry.actorLabel} · {entry.targetId}
                </span>
              </div>
              <span className="text-xs text-muted-foreground tabular-nums">
                {formatRelativeAge(entry.occurredAtMs)}
              </span>
            </div>
          ))}
        </div>
      ) : (
        !loading &&
        !error && <p className="text-sm text-muted-foreground">目前尚無任何組織治理稽核紀錄。</p>
      )}
    </section>
  )
}
