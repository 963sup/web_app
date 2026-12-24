import {
  handleDiscussionActivity,
  handleIssueActivity,
} from '../application/notifications-activity.event-handlers'

export async function fanoutWorkspaceActivity(
  deps: {
    notifications: Parameters<typeof handleIssueActivity>[0]
    canReadRepository: Parameters<typeof handleIssueActivity>[1]['canReadRepository']
    lookupChannel: Parameters<typeof handleIssueActivity>[1]['lookupChannel']
    outbox: Parameters<typeof handleIssueActivity>[1]['outbox']
  },
  events: {
    issueEvents: ReadonlyArray<Parameters<typeof handleIssueActivity>[2]>
    discussionEvents: ReadonlyArray<Parameters<typeof handleDiscussionActivity>[2]>
    now: number
  },
) {
  const handlerDeps = {
    canReadRepository: deps.canReadRepository,
    lookupChannel: deps.lookupChannel,
    outbox: deps.outbox,
  }
  for (const ev of events.issueEvents) {
    await handleIssueActivity(deps.notifications, handlerDeps, ev, events.now)
  }
  for (const ev of events.discussionEvents) {
    await handleDiscussionActivity(deps.notifications, handlerDeps, ev, events.now)
  }
}
