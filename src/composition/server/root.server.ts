import { readConfig } from '../../infrastructure/config/env.server'
import { connectFirebase } from '../../infrastructure/firebase/admin.server'
import { logStartup } from '../../infrastructure/observability/logging.server'

let services: ReturnType<typeof connectFirebase> | undefined

export function getServices() {
  if (services) return services
  try {
    const { projectId } = readConfig(process.env)
    services = connectFirebase(projectId)
    logStartup('firebase.initialized')
    return services
  } catch (error) {
    logStartup('firebase.failed')
    throw error
  }
}
