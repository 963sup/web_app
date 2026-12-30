import {
  createServerEntry,
  createStartHandler,
  defaultStreamHandler,
} from '@tanstack/react-start/server'
import { identityRequest } from './http.server'

const render = createStartHandler(defaultStreamHandler)
export default createServerEntry({
  fetch(request, options) {
    const path = new URL(request.url).pathname
    if (
      [
        '/api/identity',
        '/api/ai',
        '/api/hooks/line',
        '/api/hooks/telegram',
        '/api/internal/notifications/flush',
      ].includes(path)
    )
      return identityRequest(request)
    return render(request, options)
  },
})
