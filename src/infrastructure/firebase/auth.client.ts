import type { Auth } from 'firebase/auth'

type ProofResult =
  | { status: 'proof'; credential: string }
  | {
      status: 'error'
      code:
        | 'missing_config'
        | 'invalid_config'
        | 'unauthorized_domain'
        | 'provider_disabled'
        | 'popup_closed'
        | 'network_error'
        | 'iframe_blocked'
        | 'auth_failed'
    }

let cachedAuth: Auth | null = null

export async function google(): Promise<ProofResult> {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim()
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT?.trim()
  if (!apiKey || !authDomain || !projectId) return { status: 'error', code: 'missing_config' }
  const { getApps, initializeApp } = await import('firebase/app')
  const {
    getAuth,
    initializeAuth,
    inMemoryPersistence,
    browserPopupRedirectResolver,
    GoogleAuthProvider,
    signInWithPopup,
    signOut,
  } = await import('firebase/auth')
  const app = getApps()[0] ?? initializeApp({ apiKey, authDomain, projectId })
  let auth = cachedAuth
  if (!auth) {
    try {
      auth = initializeAuth(app, {
        persistence: inMemoryPersistence,
        popupRedirectResolver: browserPopupRedirectResolver,
      })
    } catch {
      auth = getAuth(app)
    }
    cachedAuth = auth
  }
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  try {
    const result = await signInWithPopup(auth, provider)
    const credential = await result.user.getIdToken(true)
    return { status: 'proof', credential }
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : ''
    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/popup-blocked'
    )
      return { status: 'error', code: 'popup_closed' }
    if (code === 'auth/unauthorized-domain') return { status: 'error', code: 'unauthorized_domain' }
    if (code === 'auth/operation-not-allowed') return { status: 'error', code: 'provider_disabled' }
    if (
      code === 'auth/invalid-api-key' ||
      code === 'auth/configuration-not-found' ||
      code === 'auth/argument-error'
    )
      return { status: 'error', code: 'invalid_config' }
    if (code === 'auth/network-request-failed') return { status: 'error', code: 'network_error' }
    if (code === 'auth/internal-error' || code === 'auth/web-storage-unsupported')
      return { status: 'error', code: 'iframe_blocked' }
    return { status: 'error', code: 'auth_failed' }
  } finally {
    await signOut(auth).catch(() => undefined)
  }
}
