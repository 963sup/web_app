import { getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { Firestore, getFirestore } from 'firebase-admin/firestore'
import { getVercelOidcToken } from '@vercel/oidc'
import { IdentityPoolClient } from 'google-auth-library'

function workloadIdentity(projectId: string, number: string) {
  const email = 'vercel-web-app@' + projectId + '.iam.gserviceaccount.com'
  return new IdentityPoolClient({
    audience:
      '//iam.googleapis.com/projects/' +
      number +
      '/locations/global/workloadIdentityPools/vercel-web-app/providers/production',
    subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
    token_url: 'https://sts.googleapis.com/v1/token',
    service_account_impersonation_url:
      'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/' +
      email +
      ':generateAccessToken',
    subject_token_supplier: { getSubjectToken: () => getVercelOidcToken() },
    scopes: ['https://www.googleapis.com/auth/datastore'],
  })
}

export function connectFirebase(projectId: string, projectNumber?: string) {
  const client = projectNumber ? workloadIdentity(projectId, projectNumber) : undefined
  const name = 'web-app'
  const app =
    getApps().find((candidate) => candidate.name === name) ?? initializeApp({ projectId }, name)
  if (app.options.projectId !== projectId)
    throw new Error('Firebase project changed during runtime')
  return {
    auth: getAuth(app),
    firestore: client ? new Firestore({ projectId, authClient: client }) : getFirestore(app),
  }
}

export type Database = ReturnType<typeof connectFirebase>['firestore']
export type Transaction = Parameters<Parameters<Database['runTransaction']>[0]>[0]
