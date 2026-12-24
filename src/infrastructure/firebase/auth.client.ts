import type { Auth } from 'firebase/auth'

type ProofResult =
  | { status: 'proof'; credential: string }
  | { status: 'error'; code: 'missing_config' | 'popup_closed' | 'auth_failed' }

let cachedAuth: Auth | null = null

export async function google(): Promise<ProofResult> {
  const config = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT,
  }
  if (!config.apiKey || !config.authDomain || !config.projectId)
    return { status: 'error', code: 'missing_config' }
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
  const app = getApps()[0] ?? initializeApp(config)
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
    return { status: 'error', code: 'auth_failed' }
  } finally {
    await signOut(auth).catch(() => undefined)
  }
}
