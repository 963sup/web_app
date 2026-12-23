export async function google() {
  const { getApps, initializeApp } = await import('firebase/app')
  const {
    initializeAuth,
    inMemoryPersistence,
    browserPopupRedirectResolver,
    GoogleAuthProvider,
    signInWithPopup,
    signOut,
  } = await import('firebase/auth')
  const config = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT,
  }
  if (!config.apiKey || !config.authDomain || !config.projectId)
    throw Error('Missing configuration')
  const app = getApps()[0] ?? initializeApp(config)
  const auth = initializeAuth(app, {
    persistence: inMemoryPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  })
  try {
    const result = await signInWithPopup(auth, new GoogleAuthProvider())
    return await result.user.getIdToken()
  } finally {
    await signOut(auth)
  }
}
