import type { IdentitySessionPort } from '../../../modules/identity/ports/identity-session.ports'
import { resolvePrincipal } from '../../../platform/session/principal.server'
import { digest, issue, recentActor } from '../../../platform/session/session.server'
import type { SessionStore } from '../../../platform/session/store.port'
import { notificationStore } from '../../../modules/notifications/adapters/notifications-notification.outbound'
import { projectStore } from '../../../modules/project/adapters/project-project.outbound'
import { discussionStore } from '../../../modules/discussions/adapters/discussions-discussion.outbound'
import { issueStore } from '../../../modules/issues/adapters/issues-issue.outbound'
import { operationsStore } from '../../../modules/operations/infrastructure/operations-store.di'
import { groups } from '../../../modules/enterprise/adapters/enterprise-enterprise.outbound'
import { catalog } from '../../../modules/collaboration/adapters/collaboration-catalog.outbound'
import { registry } from '../../../modules/organization/adapters/organization-organization.outbound'
import { accounts } from '../../../modules/identity/adapters/identity-account.outbound'
import { auditSink } from '../../../infrastructure/firebase/audit.server'
import { botStore } from '../../../infrastructure/firebase/bot.server'
import { idempotencyStore } from '../../../infrastructure/firebase/idempotency.server'
import { outboxStore, outboxWriter } from '../../../infrastructure/firebase/outbox.server'
import { rateLimitStore } from '../../../infrastructure/firebase/rate-limit.server'
import { sequences } from '../../../infrastructure/firebase/sequence.server'
import { sessions } from '../../../infrastructure/firebase/session.server'
import { blobStore } from '../../../infrastructure/firebase/storage.server'
import { readConfig } from '../../../infrastructure/config/env.server'
import { connectFirebase } from '../../../infrastructure/firebase/admin.server'
import { logStartup } from '../../../infrastructure/observability/logging.server'

let services: ReturnType<typeof connectFirebase> | undefined

export function getServices() {
  if (services) return services
  try {
    const { projectId, projectNumber } = readConfig(process.env)
    services = connectFirebase(projectId, projectNumber)
    logStartup('firebase.initialized')
    return services
  } catch (error) {
    logStartup('firebase.failed')
    throw error
  }
}

export async function withIdentity<T>(
  run: (
    repository: ReturnType<typeof accounts>,
    store: ReturnType<typeof sessions>,
    organizations: ReturnType<typeof registry>,
    repositories: ReturnType<typeof catalog>,
    enterprises: ReturnType<typeof groups>,
    schedules: ReturnType<typeof operationsStore>,
    issues: ReturnType<typeof issueStore>,
    projects: ReturnType<typeof projectStore>,
    sequence: ReturnType<typeof sequences>,
    bots: ReturnType<typeof botStore>,
    discussions: ReturnType<typeof discussionStore>,
    notifications: ReturnType<typeof notificationStore>,
    outbox: ReturnType<typeof outboxWriter>,
  ) => Promise<T>,
) {
  const db = getServices().firestore
  return db.runTransaction((tx) =>
    run(
      accounts(db, tx),
      sessions(db, tx),
      registry(db, tx),
      catalog(db, tx),
      groups(db, tx),
      operationsStore(db, tx),
      issueStore(db, tx),
      projectStore(db, tx),
      sequences(db, tx),
      botStore(db, tx),
      discussionStore(db, tx),
      notificationStore(db, tx),
      outboxWriter(db, tx),
    ),
  )
}

export async function withPlatform<T>(
  run: (platform: {
    audit: ReturnType<typeof auditSink>
    idempotency: ReturnType<typeof idempotencyStore>
    outbox: ReturnType<typeof outboxWriter>
    rateLimits: ReturnType<typeof rateLimitStore>
    sequence: ReturnType<typeof sequences>
  }) => Promise<T>,
) {
  const db = getServices().firestore
  return db.runTransaction((tx) =>
    run({
      audit: auditSink(db, tx),
      idempotency: idempotencyStore(db, tx),
      outbox: outboxWriter(db, tx),
      rateLimits: rateLimitStore(db, tx),
      sequence: sequences(db, tx),
    }),
  )
}

export function platformOutbox() {
  return outboxStore(getServices().firestore)
}

export function platformStorage(bucketName?: string) {
  return blobStore(getServices().storage(), bucketName)
}

export function sessionPort(store: SessionStore): IdentitySessionPort {
  return {
    async list(userId, nowMs) {
      const entries = await store.list(userId)
      return entries.map((e) => ({
        key: e.key,
        issuedAtMs: e.value.issuedAtMs,
        expiresAtMs: e.value.expiresAtMs,
        active: Boolean(resolvePrincipal(e.value, nowMs)),
      }))
    },
    issue: (userId, nowMs) => issue(store, userId, nowMs),
    revoke: (key) => store.revoke(key),
    recentActor: (key, nowMs) => recentActor(store, key, nowMs),
    digest,
  }
}
