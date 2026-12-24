import { expect, test, vi } from 'vitest'
import { IdentityPoolClient } from 'google-auth-library'
import { deleteApp } from 'firebase-admin/app'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'

test('Admin Auth obtains a bounded Google access token from workload identity and fails closed', async () => {
  const { auth, firestore } = connectFirebase('example-live', '123456789012')
  const exchange = vi
    .spyOn(IdentityPoolClient.prototype, 'getAccessToken')
    .mockImplementation(function (this: IdentityPoolClient) {
      expect(this.scopes).toContain('https://www.googleapis.com/auth/identitytoolkit')
      expect(this.scopes).toContain('https://www.googleapis.com/auth/datastore')
      this.credentials.expiry_date = Date.now() + 600000
      return Promise.resolve({ token: 'demo' })
    })
  try {
    const { serviceAccountId, credential } = auth.app.options
    expect(serviceAccountId).toBe('vercel-web-app@example-live.iam.gserviceaccount.com')
    if (!credential) throw Error('missing credential')
    const result = await credential.getAccessToken()
    expect(result.access_token).toBe('demo')
    expect(result.expires_in).toBeGreaterThan(0)
    expect(result.expires_in).toBeLessThanOrEqual(600)
    exchange.mockImplementationOnce(function (this: IdentityPoolClient) {
      this.credentials.expiry_date = Date.now() - 1
      return Promise.resolve({ token: 'expired' })
    })
    await expect(credential.getAccessToken()).rejects.toThrow()
    exchange.mockRejectedValueOnce(Error('unavailable'))
    await expect(credential.getAccessToken()).rejects.toThrow()
  } finally {
    exchange.mockRestore()
    await firestore.terminate()
    await deleteApp(auth.app)
  }
})
