# Session

Translate an already verified server-side session snapshot to the current principal. Reject malformed,
expired, not-yet-active and revoked sessions. Keep user lifecycle and provider verification outside this area.
Use explicit epoch milliseconds in tests and exercise exact boundaries.
