const emulators = {
  FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:19099',
  FIRESTORE_EMULATOR_HOST: '127.0.0.1:18080',
} as const

export function readConfig(env: NodeJS.ProcessEnv) {
  const mode = env.WEB_APP_ENV
  const projectId = env.WEB_APP_FIREBASE_PROJECT
  if (mode === 'local') {
    if (
      projectId !== 'demo-web-app' ||
      env.VERCEL ||
      env.NODE_ENV === 'production' ||
      Object.entries(emulators).some(([key, host]) => env[key] !== host)
    ) {
      throw new Error('Local Firebase requires the demo project and both loopback emulators')
    }
  } else {
    if (
      (mode !== 'preview' && mode !== 'production') ||
      (env.VERCEL_ENV && env.VERCEL_ENV !== mode) ||
      !projectId ||
      !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId) ||
      projectId.startsWith('demo-') ||
      Object.keys(env).some((key) => key.endsWith('_EMULATOR_HOST'))
    ) {
      throw new Error('Invalid deployment or Firebase configuration')
    }
  }
  const projectNumber = env.WEB_APP_WIF_PROJECT_NUMBER
  if (projectNumber !== undefined) {
    if (
      mode !== 'production' ||
      env.VERCEL_ENV !== 'production' ||
      !/^[1-9]\d{5,19}$/.test(projectNumber)
    )
      throw new Error('Invalid workload identity configuration')
    return { mode, projectId, projectNumber } as const
  }
  return { mode, projectId } as const
}
