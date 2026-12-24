export type ClientCredentialProvider = 'firebase' | 'line' | 'telegram'

type ClientCredentialErrorCode =
  | 'missing_config'
  | 'invalid_config'
  | 'unauthorized_domain'
  | 'provider_disabled'
  | 'not_mini_app'
  | 'expired_or_used'
  | 'popup_closed'
  | 'network_error'
  | 'iframe_blocked'
  | 'auth_failed'

export type ClientCredentialResult =
  | { status: 'proof'; credential: string }
  | { status: 'redirect' }
  | { status: 'error'; code: ClientCredentialErrorCode }
