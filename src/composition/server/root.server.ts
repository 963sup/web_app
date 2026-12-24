import { projectStore } from '../../contexts/project/adapters/outbound/project.repository'
import { discussionStore } from '../../contexts/discussions/adapters/outbound/discussion.repository'
import { issueStore } from '../../contexts/issues/adapters/outbound/issue.repository'
import { resources } from '../../contexts/operations/adapters/outbound/resources.repository'
import { scheduleStore } from '../../contexts/operations/adapters/outbound/schedule.repository'
import { groups } from '../../contexts/enterprise/adapters/outbound/enterprise.repository'
import { catalog } from '../../contexts/collaboration/adapters/outbound/catalog.repository'
import { registry } from '../../contexts/organization/adapters/outbound/organization.repository'
import { accounts } from '../../contexts/identity/adapters/outbound/account.repository'
import { botStore } from '../../infrastructure/firebase/bot.server'
import { sequences } from '../../infrastructure/firebase/sequence.server'
import { sessions } from '../../infrastructure/firebase/session.server'
import { readConfig } from '../../infrastructure/config/env.server'
import { connectFirebase } from '../../infrastructure/firebase/admin.server'
import { logStartup } from '../../infrastructure/observability/logging.server'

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
    schedules: (
      org: string,
    ) => ReturnType<typeof scheduleStore> & { resources: ReturnType<typeof resources> },
    issues: ReturnType<typeof issueStore>,
    projects: ReturnType<typeof projectStore>,
    sequence: ReturnType<typeof sequences>,
    bots: ReturnType<typeof botStore>,
    discussions: ReturnType<typeof discussionStore>,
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
      (org) => ({ ...scheduleStore(db, tx, org), resources: resources(db, tx, org) }),
      issueStore(db, tx),
      projectStore(db, tx),
      sequences(db, tx),
      botStore(db, tx),
      discussionStore(db, tx),
    ),
  )
}
