import { fanoutAchievementActivity } from '../../modules/achievements/adapters/achievements-fanout.inbound'
import { achievementStore } from '../../modules/achievements/adapters/achievements-grant.outbound'
import { channelBindingQuery } from '../../modules/identity/application/identity-channel-binding.queries'
import { fanoutWorkspaceActivity } from '../../modules/notifications/adapters/notifications-fanout.inbound'
import { outboxWriter as createOutboxWriter } from '../../infrastructure/firebase/outbox.server'
import type { DiscussionActivityEvent } from '../../modules/discussions/domain/discussions-discussion-activity.events'
import { scopeQuery } from '../../modules/enterprise/application/enterprise-scope.queries'
import { isEligibleAccount } from '../../modules/identity/application/identity-account.services'
import type { IssueActivityEvent } from '../../modules/issues/domain/issues-issue-activity.events'
import { accessQuery } from '../../modules/organization/application/organization-access.queries'
import { firebaseTransaction } from '../../infrastructure/firebase/runtime.server'
import { notificationStore as notificationRepository } from '../../modules/notifications/adapters/notifications-notification.outbound'
import { groups } from '../../modules/enterprise/adapters/enterprise-enterprise.outbound'
import { catalog } from '../../modules/collaboration/adapters/collaboration-catalog.outbound'
import { registry } from '../../modules/organization/adapters/organization-organization.outbound'
import { accounts as accountStore } from '../../modules/identity/adapters/identity-account.outbound'
import { repositoryAssigneeEligibility } from '../../modules/collaboration/application/collaboration-repository.queries'

async function withNotificationFanoutStores<T>(
  run: (
    repository: ReturnType<typeof accountStore>,
    organizations: ReturnType<typeof registry>,
    repositories: ReturnType<typeof catalog>,
    enterprises: ReturnType<typeof groups>,
    notifications: ReturnType<typeof notificationRepository>,
    outbox: ReturnType<typeof createOutboxWriter>,
  ) => Promise<T>,
) {
  return firebaseTransaction((db, tx) =>
    run(
      accountStore(db, tx),
      registry(db, tx),
      catalog(db, tx),
      groups(db, tx),
      notificationRepository(db, tx),
      createOutboxWriter(db, tx),
    ),
  )
}

export async function fanoutCommittedActivity(
  pendingIssueEvents: ReadonlyArray<IssueActivityEvent>,
  pendingDiscussionEvents: ReadonlyArray<DiscussionActivityEvent>,
  now: number,
) {
  // Post-commit transactional fan-out: reads subscriptions/preferences/access before writing
  // notifications + outboxEvents atomically (zero Firestore read-after-write violation).
  if (pendingIssueEvents.length || pendingDiscussionEvents.length) {
    try {
      await withNotificationFanoutStores(
        async (accounts, organizations, repositories, enterprises, notifications, outbox) => {
          const eligible = (id: string) => isEligibleAccount(accounts, id)
          const access = accessQuery(organizations)
          const enterpriseScope = scopeQuery(enterprises, access)
          const canReadRepository = repositoryAssigneeEligibility(
            repositories,
            access,
            enterpriseScope,
            eligible,
          )
          const lookupChannel = channelBindingQuery(accounts)
          await fanoutWorkspaceActivity(
            { notifications, canReadRepository, lookupChannel, outbox },
            {
              issueEvents: pendingIssueEvents,
              discussionEvents: pendingDiscussionEvents,
              now,
            },
          )
        },
      )
    } catch {
      // Primary governance transaction already committed; notification fan-out failure never rolls it back.
    }
  }

  // Isolated achievement projection transaction so gamification failures never block notifications.
  if (pendingIssueEvents.length) {
    try {
      await firebaseTransaction((db, tx) =>
        fanoutAchievementActivity(achievementStore(db, tx), pendingIssueEvents, now),
      )
    } catch {
      // Primary governance transaction already committed; achievement projection failure never rolls it back.
    }
  }
}
