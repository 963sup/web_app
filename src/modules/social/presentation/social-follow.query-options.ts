import { queryOptions } from '@tanstack/react-query'
import type { SocialListDto, SocialSummaryDto } from '../application/social-follow.dtos'

export const socialQueryKeys = {
  all: ['workspace', 'social'] as const,
  summary: (target: string) => ['workspace', 'social', 'summary', target] as const,
  list: (target: string, kind: 'followers' | 'following') =>
    ['workspace', 'social', 'list', target, kind] as const,
}

export function socialSummaryQueryOptions(
  target: string,
  fetcher: () => Promise<SocialSummaryDto>,
  enabled = true,
) {
  return queryOptions({
    queryKey: socialQueryKeys.summary(target),
    queryFn: fetcher,
    enabled: Boolean(target) && enabled,
  })
}

export function socialListQueryOptions(
  target: string,
  kind: 'followers' | 'following',
  fetcher: () => Promise<SocialListDto>,
  enabled = true,
) {
  return queryOptions({
    queryKey: socialQueryKeys.list(target, kind),
    queryFn: fetcher,
    enabled: Boolean(target) && enabled,
  })
}
