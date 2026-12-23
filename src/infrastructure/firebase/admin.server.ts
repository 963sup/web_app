import { getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

export function connectFirebase(projectId: string) {
  const name = 'web-app'
  const app =
    getApps().find((candidate) => candidate.name === name) ?? initializeApp({ projectId }, name)
  if (app.options.projectId !== projectId)
    throw new Error('Firebase project changed during runtime')
  return { auth: getAuth(app), firestore: getFirestore(app) }
}

export type Database = ReturnType<typeof connectFirebase>['firestore']
export type Transaction = Parameters<Parameters<Database['runTransaction']>[0]>[0]
