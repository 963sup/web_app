import type { OrganizationAuditEntry } from '../application/organization-workspace.dtos'
import { formatRelativeAge } from '@/interfaces/shadcn/format'
import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import { useEffect, useState } from 'react'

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
  'document.create': '建立組織文件',
  'document.update': '更新組織文件',
}

/** Owner-only immutable governance audit log viewer for `/$org?section=audit`. */
export function OrganizationAuditPanel({
  org,
  canAdmin,
  onLoad,
}: {
  org: string
  canAdmin: boolean
  onLoad: (input: {
    op: 'audit'
    scopeKind: 'organization'
    scopeId: string
  }) => Promise<Array<OrganizationAuditEntry>>
}) {
  const [entries, setEntries] = useState<Array<OrganizationAuditEntry> | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function refresh() {
    if (!canAdmin) return
    setLoading(true)
    setError('')
    try {
      setEntries(await onLoad({ op: 'audit', scopeKind: 'organization', scopeId: org }))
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
    void onLoad({ op: 'audit', scopeKind: 'organization', scopeId: org })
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
