import { readInvites, readMembers } from '../application/organization-workspace.dtos'
import type { InviteRow, MemberRow } from '../application/organization-workspace.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import { Input } from '@/interfaces/shadcn/input'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/interfaces/shadcn/item'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/interfaces/shadcn/sheet'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/interfaces/shadcn/table'
import { useInfiniteQuery, useMutation } from '@tanstack/react-query'
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'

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

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric },
})
const helper = createColumnHelper<typeof features, MemberRow>()
const columns = helper.columns([
  helper.accessor('label', { header: '成員', sortFn: 'alphanumeric' }),
  helper.accessor('role', { header: '角色', sortFn: 'alphanumeric' }),
])
type MemberChange = { op: 'remove' | 'member' | 'owner'; target: string }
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
  const [pending, confirm] = useState<MemberChange | null>(null)
  const members = useInfiniteQuery({
    queryKey: ['workspace', 'members', org, canAdmin],
    gcTime: 0,
    retry: false,
    initialPageParam: '',
    queryFn: async ({ pageParam }) => {
      const page = await post({ op: 'members', org, cursor: pageParam })
      if (!readMembers(page)) throw Error('Invalid members')
      return page
    },
    getNextPageParam: (page) => (page.length === 25 ? org + '_' + page[24].userId : undefined),
  })
  const change = useMutation({
    retry: false,
    mutationFn: async (action: MemberChange) => {
      await post({ ...action, org, id: '' })
      if (action.op === 'remove') onMutated?.()
      confirm(null)
      await members.refetch()
    },
  })
  const data = useMemo(() => members.data?.pages.flat() ?? [], [members.data])
  const list = useTable({ features, columns, data, getRowId: (m) => m.userId })
  const busy = change.isPending || members.isFetching
  return (
    <fieldset disabled={busy} className="grid min-w-0 gap-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">已加入成員</h2>
        {canAdmin && (
          <Sheet>
            <SheetTrigger render={<Button variant="outline" />}>邀請成員</SheetTrigger>
            <SheetContent className="overflow-y-auto p-5">
              <SheetTitle>已送出邀請</SheetTitle>
              <Invitations org={org} post={post} />
            </SheetContent>
          </Sheet>
        )}
      </header>
      {members.isError ? (
        <p role="alert">
          無法讀取成員。<Button onClick={() => void members.refetch()}>重試</Button>
        </p>
      ) : members.isPending ? (
        <p role="status">載入成員中…</p>
      ) : (
        <Table>
          <TableHeader>
            {list.getHeaderGroups().map((g) => (
              <TableRow key={g.id}>
                {g.headers.map((h) => (
                  <TableHead key={h.id}>
                    <Button variant="ghost" onClick={h.column.getToggleSortingHandler()}>
                      <list.FlexRender header={h} /> ↕
                    </Button>
                  </TableHead>
                ))}
                <TableHead>操作</TableHead>
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {list.getRowModel().rows.map(({ original: m }) => (
              <TableRow key={m.userId}>
                <TableCell className="whitespace-normal break-all">
                  {m.label ?? m.userId}
                  {titles?.has(m.userId) ? ' · ' + titles.get(m.userId) : ''}
                </TableCell>
                <TableCell>{roleLabels[m.role] ?? m.role}</TableCell>
                <TableCell>
                  {m.canRemove && (
                    <div className="flex flex-wrap gap-2">
                      {pending?.target === m.userId ? (
                        <>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => change.mutate(pending)}
                          >
                            確認
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => confirm(null)}>
                            取消
                          </Button>
                        </>
                      ) : (
                        <>
                          {m.roleAction && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                m.roleAction && confirm({ op: m.roleAction, target: m.userId })
                              }
                            >
                              {m.role === 'owner' ? '降為成員' : '升為擁有者'}
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => confirm({ op: 'remove', target: m.userId })}
                          >
                            移除
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {members.isSuccess && !data.length && <p>目前沒有成員資料。</p>}
      {members.hasNextPage && (
        <Button variant="outline" onClick={() => void members.fetchNextPage()}>
          載入更多
        </Button>
      )}
      {change.isError && <p role="alert">操作未完成。請確認權限、對象代號與登入時效。</p>}
      {change.isSuccess && <p role="status">已完成</p>}
    </fieldset>
  )
}
function Invitations({ org, post }: { org: string; post: GovernancePost }) {
  const [pending, confirm] = useState<string>()
  const sent = useInfiniteQuery({
    queryKey: ['workspace', 'sent', org],
    initialPageParam: '',
    gcTime: 0,
    retry: false,
    queryFn: async ({ pageParam }) => {
      const page = await post({ op: 'sent', org, cursor: pageParam })
      if (!readInvites(page)) throw Error('Invalid invites')
      return page
    },
    getNextPageParam: (page) => {
      const last = page.at(-1)
      if (page.length === 25 && last) return org + '_' + (last.target ?? last.id)
      return undefined
    },
  })
  const change = useMutation({
    mutationFn: post,
    retry: false,
    onSuccess: async () => {
      confirm(undefined)
      await sent.refetch()
    },
  })
  const invites = sent.data?.pages.flat()
  return (
    <fieldset className="grid gap-4" disabled={change.isPending || sent.isFetching}>
      <form
        className="grid gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          const form = e.currentTarget
          const target = field(new FormData(form), 'target')
          if (target)
            change.mutate({ op: 'invite', org, target }, { onSuccess: () => form.reset() })
        }}
      >
        <Input name="target" required placeholder="邀請對象的 @代號 或帳號 ID" />
        <Button type="submit">邀請成員</Button>
      </form>
      {sent.isPending && <p role="status">載入邀請中…</p>}
      {sent.isError && (
        <p role="alert">
          無法取得邀請。<Button onClick={() => void sent.refetch()}>重試</Button>
        </p>
      )}
      {invites?.length === 0 && <p>目前沒有已送出的邀請。</p>}
      {invites?.map((i) => (
        <div key={i.id} className="flex flex-wrap justify-between gap-2 border-b py-2">
          <span>
            {i.label ?? i.target ?? i.id} · {formatInviteStatus(i)}
          </span>
          {i.canRevoke &&
            (pending === i.id ? (
              <>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() =>
                    change.mutate({ op: 'revoke', org, id: i.id, target: i.target ?? '' })
                  }
                >
                  確認撤銷
                </Button>
                <Button size="sm" variant="outline" onClick={() => confirm(undefined)}>
                  取消
                </Button>
              </>
            ) : (
              <Button size="sm" variant="destructive" onClick={() => confirm(i.id)}>
                撤銷
              </Button>
            ))}
        </div>
      ))}
      {sent.hasNextPage && <Button onClick={() => void sent.fetchNextPage()}>載入更多</Button>}
      {change.isError && <p role="alert">操作未完成。請確認權限、對象代號與登入時效。</p>}
      {change.isSuccess && <p role="status">已完成</p>}
    </fieldset>
  )
}
