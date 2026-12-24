import { readConfig } from '../config/env.server'
import { logStartup } from '../observability/logging.server'
import { connectFirebase } from './admin.server'
import type { Database, Transaction } from './admin.server'
import { outboxStore } from './outbox.server'
import { blobStore } from './storage.server'
import { verifyGoogleIdentity } from './identity.server'

let services: ReturnType<typeof connectFirebase> | undefined

function firebaseRuntime() {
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

export function firebaseTransaction<T>(run: (db: Database, tx: Transaction) => Promise<T>) {
  const db = firebaseRuntime().firestore
  return db.runTransaction((tx) => run(db, tx))
}

export function firebaseOutbox() {
  return outboxStore(firebaseRuntime().firestore)
}

export function firebaseStorage(bucketName?: string) {
  return blobStore(firebaseRuntime().storage(), bucketName)
}

export function firebaseGoogleLogin(raw: string) {
  return verifyGoogleIdentity(
    (credential, checkRevoked) => firebaseRuntime().auth.verifyIdToken(credential, checkRevoked),
    raw,
    Date.now,
  )
}
