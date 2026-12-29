import { queryOptions } from '@tanstack/react-query'

export type IdentityLoginProvider = 'firebase' | 'line' | 'telegram'

export type IdentitySessionAccount = {
  userId: string
  handle?: string | null
  providers: Array<IdentityLoginProvider>
}

export const identitySessionQueryKey = ['identity', 'current'] as const

/** Shared TanStack Query definition for the active browser identity session. */
export function identitySessionQueryOptions(load: () => Promise<IdentitySessionAccount | null>) {
  return queryOptions({
    queryKey: identitySessionQueryKey,
    queryFn: load,
    staleTime: 60_000,
    enabled: typeof window !== 'undefined',
  })
}
