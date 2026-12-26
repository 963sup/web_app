import { Avatar, AvatarFallback } from '@/interfaces/shadcn/avatar'
import { Button } from '@/interfaces/shadcn/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/interfaces/shadcn/card'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import type { IconName, IconTone } from '@/interfaces/shadcn/icon'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/interfaces/shadcn/item'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { Repositories } from '../../modules/collaboration/presentation/collaboration-repositories.components'
import { Enterprises } from '../../modules/enterprise/presentation/enterprise-enterprises.components'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import { OrganizationGovernancePanel } from '../../modules/organization/presentation/organization-governance.components'
import { Teams } from '../../modules/organization/presentation/organization-teams.components'
import { loginProof, sendIdentity } from '../web/identity-login'
import { callWorkspace, postIdentity } from '../web/workspace-api'
import { useWorkspace } from './-workspace'

const manageIdentity = (operation: Record<string, string | number>) =>
  postIdentity({ action: 'manage', operation })

export const Route = createFileRoute('/')({ component: Home })

type OrgEntry = { org: string; role: string }
type RepoEntry = { owner: string; name: string; permission: string }

type HomeSummary = {
  userId: string
  handle: string | null
  organizations: Array<OrgEntry>
  personalRepos: Array<RepoEntry>
  sharedRepos: Array<RepoEntry>
  personalProjects: Array<{ number: number; title: string; closed: boolean }>
  enterprises: Array<string>
}

type DomainKey = 'organization' | 'team' | 'enterprise' | 'repository'

const domainLabels: Record<DomainKey, string> = {
  organization: '組織',
  team: '團隊',
  enterprise: '企業',
  repository: '儲存庫',
}

function OrgLinks({
  organizations,
  columns = false,
}: {
  organizations: Array<OrgEntry>
  columns?: boolean
}) {
  return (
    <ItemGroup className={columns ? 'grid gap-2 sm:grid-cols-2' : 'gap-1.5'}>
      {organizations.map((o) => (
        <Item
          key={o.org}
          variant="outline"
          size="sm"
          render={<Link to="/$owner" params={{ owner: o.org }} />}
        >
          <IconTile name="building" tone="amber" />
          <ItemContent>
            <ItemTitle>/{o.org}</ItemTitle>
            <ItemDescription>
              {o.role === 'owner' ? '擁有者' : '成員'} · 出勤與薪資帶
            </ItemDescription>
          </ItemContent>
          <Icon name="chevron-right" className="text-muted-foreground" />
        </Item>
      ))}
    </ItemGroup>
  )
}

function RepoLinks({ repos, columns = false }: { repos: Array<RepoEntry>; columns?: boolean }) {
  return (
    <ItemGroup className={columns ? 'grid gap-2 sm:grid-cols-2' : 'gap-1.5'}>
      {repos.map((r) => (
        <Item
          key={r.owner + '/' + r.name}
          variant="outline"
          size="sm"
          render={<Link to="/$owner/$repo" params={{ owner: r.owner, repo: r.name }} />}
        >
          <IconTile name="book" tone="zinc" />
          <ItemContent>
            <ItemTitle>
              {r.owner}/{r.name}
            </ItemTitle>
            <ItemDescription>{r.permission}</ItemDescription>
          </ItemContent>
          <Icon name="chevron-right" className="text-muted-foreground" />
        </Item>
      ))}
    </ItemGroup>
  )
}

function Home() {
  return (
    <main className="mx-auto grid w-full max-w-5xl min-w-0 gap-6 px-4 py-5 text-foreground sm:px-6 sm:py-6">
      <Login
        loginProof={loginProof}
        send={sendIdentity}
        panel={(userId) => <WorkspaceHub key={userId} userId={userId} />}
      />
    </main>
  )
}

function WorkspaceHub({ userId }: { userId: string }) {
  const { data } = useWorkspace<HomeSummary>('home:' + userId, () =>
    callWorkspace<HomeSummary>({ op: 'home' }),
  )
  const organizations = Array.isArray(data?.organizations) ? data.organizations : []
  const personalRepos = Array.isArray(data?.personalRepos) ? data.personalRepos : []
  const sharedRepos = Array.isArray(data?.sharedRepos) ? data.sharedRepos : []
  const personalProjects = Array.isArray(data?.personalProjects) ? data.personalProjects : []
  const enterprises = Array.isArray(data?.enterprises) ? data.enterprises : []
  const allRepos = [...personalRepos, ...sharedRepos]
  const selfSlug = data?.handle ?? userId
  const avatarText = (data?.handle ?? userId).slice(0, 2).toUpperCase()

  const [section, setSection] = useState<DomainKey | null>(null)
  const [teamOrg, setTeamOrg] = useState('')
  const [repoScope, setRepoScope] = useState('')

  const activeTeamOrg =
    organizations.find((o) => o.org === teamOrg)?.org ?? organizations.at(0)?.org ?? ''
  const activeTeamOwner = organizations.find((o) => o.org === activeTeamOrg)?.role === 'owner'
  const activeRepoOrg = organizations.find((o) => o.org === repoScope)

  const workItems: ReadonlyArray<{
    key: DomainKey
    label: string
    icon: IconName
    tone: IconTone
    count?: number
  }> = [
    {
      key: 'organization',
      label: '組織',
      icon: 'building',
      tone: 'amber',
      count: organizations.length,
    },
    { key: 'team', label: '團隊', icon: 'users', tone: 'violet' },
    { key: 'enterprise', label: '企業', icon: 'globe', tone: 'blue', count: enterprises.length },
    { key: 'repository', label: '儲存庫', icon: 'book', tone: 'zinc', count: allRepos.length },
  ]

  return (
    <div className="grid min-w-0 gap-5">
      <header className="flex items-center justify-between gap-3">
        {section ? (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="返回工作區"
              onClick={() => setSection(null)}
            >
              <Icon name="arrow-left" className="size-5" />
            </Button>
            <h1 className="text-xl font-semibold tracking-tight">{domainLabels[section]}</h1>
          </div>
        ) : (
          <h1 className="text-2xl font-semibold tracking-tight">工作區</h1>
        )}

        <Link
          to="/profile"
          aria-label="個人檔案"
          className="inline-flex size-10 items-center justify-center rounded-full transition-opacity hover:opacity-85"
        >
          <Avatar className="size-8">
            <AvatarFallback className="text-xs">{avatarText}</AvatarFallback>
          </Avatar>
        </Link>
      </header>

      {section === null && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
          <section aria-label="我的工作" className="grid gap-2">
            <h2 className="px-1 text-sm font-semibold text-foreground">我的工作</h2>
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              {workItems.map((item, idx) => (
                <div key={item.key}>
                  {idx > 0 && <Separator />}
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-14 w-full justify-between rounded-none px-4 font-normal"
                    onClick={() => setSection(item.key)}
                  >
                    <span className="flex items-center gap-3.5 text-sm font-medium">
                      <IconTile name={item.icon} tone={item.tone} />
                      <span>{item.label}</span>
                    </span>
                    <span className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
                      {item.count !== undefined && <span>{item.count}</span>}
                      <Icon name="chevron-right" className="size-4" />
                    </span>
                  </Button>
                </div>
              ))}
              <Separator />
              <Button
                variant="ghost"
                nativeButton={false}
                role="link"
                render={<Link to="/$owner" params={{ owner: selfSlug }} />}
                className="h-14 w-full justify-between rounded-none px-4 font-normal"
              >
                <span className="flex items-center gap-3.5 text-sm font-medium">
                  <IconTile name="folder" tone="emerald" />
                  <span>個人空間</span>
                </span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
                  <span>{personalRepos.length + personalProjects.length}</span>
                  <Icon name="chevron-right" className="size-4" />
                </span>
              </Button>
            </div>
          </section>

          <section aria-label="快速進入" className="grid gap-4">
            <h2 className="px-1 text-sm font-semibold text-foreground">快速進入</h2>
            {organizations.length > 0 || allRepos.length > 0 ? (
              <div className="grid gap-4">
                {organizations.length > 0 && (
                  <Card size="sm">
                    <CardHeader>
                      <CardTitle>組織空間</CardTitle>
                      <CardDescription>出勤打卡與薪資帶管理</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <OrgLinks organizations={organizations} />
                    </CardContent>
                  </Card>
                )}
                {allRepos.length > 0 && (
                  <Card size="sm">
                    <CardHeader>
                      <CardTitle>常用儲存庫</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <RepoLinks repos={allRepos} />
                    </CardContent>
                  </Card>
                )}
              </div>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle>開始建立工作空間</CardTitle>
                  <CardDescription>
                    建立組織或接受邀請，即可使用出勤、薪資帶與協作功能
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 w-full"
                    onClick={() => setSection('organization')}
                  >
                    前往組織管理
                  </Button>
                </CardContent>
              </Card>
            )}
          </section>
        </div>
      )}

      {section === 'organization' && (
        <div className="grid gap-5">
          {organizations.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>組織空間</CardTitle>
                <CardDescription>
                  進入組織執行出勤打卡、薪資帶、儲存庫、專案與團隊操作
                </CardDescription>
              </CardHeader>
              <CardContent>
                <OrgLinks organizations={organizations} columns />
              </CardContent>
            </Card>
          )}
          <OrganizationGovernancePanel key={userId} userId={userId} post={manageIdentity} />
        </div>
      )}

      {section === 'team' && (
        <Card>
          <CardHeader>
            <CardTitle>組織團隊</CardTitle>
            <CardDescription>團隊隸屬於特定組織，用於階層分組與儲存庫團隊授權</CardDescription>
            {activeTeamOrg && (
              <CardAction>
                <Button
                  variant="outline"
                  size="sm"
                  nativeButton={false}
                  role="link"
                  render={<Link to="/$owner" params={{ owner: activeTeamOrg }} />}
                >
                  前往 /{activeTeamOrg} →
                </Button>
              </CardAction>
            )}
          </CardHeader>
          <CardContent className="grid gap-4">
            {organizations.length > 0 ? (
              <>
                <NativeSelect
                  aria-label="選擇所屬組織"
                  value={activeTeamOrg}
                  onChange={(event) => setTeamOrg(event.target.value)}
                  className="w-full sm:max-w-xs"
                >
                  {organizations.map((o) => (
                    <NativeSelectOption key={o.org} value={o.org}>
                      /{o.org} · {o.role === 'owner' ? '擁有者' : '成員'}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <Teams
                  key={activeTeamOrg}
                  org={activeTeamOrg}
                  owner={activeTeamOwner}
                  post={manageIdentity}
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                尚無所屬組織，請先在「組織」建立組織或接受邀請。
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {section === 'enterprise' && (
        <div className="grid gap-5">
          {enterprises.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>企業空間</CardTitle>
                <CardDescription>檢視企業關聯組織與跨組織企業團隊</CardDescription>
              </CardHeader>
              <CardContent>
                <ItemGroup className="grid gap-2 sm:grid-cols-2">
                  {enterprises.map((ent) => (
                    <Item
                      key={ent}
                      variant="outline"
                      size="sm"
                      render={<Link to="/enterprises/$enterprise" params={{ enterprise: ent }} />}
                    >
                      <IconTile name="globe" tone="blue" />
                      <ItemContent>
                        <ItemTitle>/enterprises/{ent}</ItemTitle>
                        <ItemDescription>企業總覽</ItemDescription>
                      </ItemContent>
                      <Icon name="chevron-right" className="text-muted-foreground" />
                    </Item>
                  ))}
                </ItemGroup>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardContent>
              <Enterprises
                post={manageIdentity}
                renderRepositories={(scope) => (
                  <Repositories
                    key={scope}
                    org={scope}
                    user={userId}
                    owner={false}
                    post={manageIdentity}
                  />
                )}
              />
            </CardContent>
          </Card>
        </div>
      )}

      {section === 'repository' && (
        <div className="grid gap-5">
          {allRepos.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>我的儲存庫</CardTitle>
                <CardDescription>
                  儲存庫歸屬於個人或組織，內含總覽、議題、討論與專案
                </CardDescription>
              </CardHeader>
              <CardContent>
                <RepoLinks repos={allRepos} columns />
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle>建立與權限管理</CardTitle>
              <CardDescription>切換個人或組織歸屬，建立私人儲存庫或管理協作授權</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              {organizations.length > 0 && (
                <NativeSelect
                  aria-label="選擇儲存庫歸屬"
                  value={activeRepoOrg?.org ?? ''}
                  onChange={(event) => setRepoScope(event.target.value)}
                  className="w-full sm:max-w-xs"
                >
                  <NativeSelectOption value="">個人空間 /{selfSlug}</NativeSelectOption>
                  {organizations.map((o) => (
                    <NativeSelectOption key={o.org} value={o.org}>
                      組織 /{o.org}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              )}
              <Repositories
                key={activeRepoOrg ? activeRepoOrg.org : userId + ':'}
                org={activeRepoOrg?.org ?? ''}
                user={userId}
                owner={activeRepoOrg?.role === 'owner'}
                post={manageIdentity}
              />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
