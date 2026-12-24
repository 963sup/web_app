import { getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { Firestore, getFirestore } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { getVercelOidcToken } from '@vercel/oidc'
import { IdentityPoolClient } from 'google-auth-library'

function workloadIdentity(projectId: string, number: string) {
  const email = 'vercel-web-app@' + projectId + '.iam.gserviceaccount.com'
  const client = new IdentityPoolClient({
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
    scopes: [
      'https://www.googleapis.com/auth/datastore',
      'https://www.googleapis.com/auth/identitytoolkit',
      'https://www.googleapis.com/auth/devstorage.read_write',
    ],
  })
  const credential = {
    async getAccessToken() {
      const { token } = await client.getAccessToken()
      const remaining = Math.floor(((client.credentials.expiry_date ?? 0) - Date.now()) / 1000)
      if (!token || !Number.isSafeInteger(remaining) || remaining <= 0)
        throw Error('No valid workload identity access token')
      return { access_token: token, expires_in: remaining }
    },
  }
  return { client, options: { serviceAccountId: email, credential } }
}

export function connectFirebase(projectId: string, projectNumber?: string) {
  const federation = projectNumber ? workloadIdentity(projectId, projectNumber) : undefined
  const name = federation ? 'web-app-wif-' + projectNumber : 'web-app'
  const app =
    getApps().find((candidate) => candidate.name === name) ??
    initializeApp(
      { projectId, storageBucket: projectId + '.appspot.com', ...federation?.options },
      name,
    )
  if (app.options.projectId !== projectId)
    throw new Error('Firebase project changed during runtime')
  return {
    auth: getAuth(app),
    firestore: federation
      ? new Firestore({ projectId, authClient: federation.client })
      : getFirestore(app),
    storage: () => getStorage(app),
  }
}

export type Database = ReturnType<typeof connectFirebase>['firestore']
export type Transaction = Parameters<Parameters<Database['runTransaction']>[0]>[0]
export type StorageService = ReturnType<typeof getStorage>
