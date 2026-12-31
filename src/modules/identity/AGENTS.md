# Context: Identity (`src/modules/identity`)

## Purpose
Own canonical account eligibility, external identity bindings, and `@handle` ownership.

## Owns
- Concepts: `account`, `identity-binding`.
- `accounts` — `Account` aggregate roots with up to 20 owner-synced shortcuts, keyed by UUID v4 `AccountId`.
- `identities` — unique external identity lookup index (commits atomically with `accounts`).
- `handles` — exclusive writer for user and organization slugs; reserve in the caller transaction.
- `proofs` — single-use external proof consumption receipts (5-minute TTL).
- `links` — single-use cross-device binding codes (2-minute TTL).
- (Browser `sessions` belong to `platform/session`, not `identity`.)
- **Publishes**: `identity/channel-binding.ports`, `identity/directory.ports`.

## Decides
- `exchange` — external proof verification, explicit registration, cross-device binding, and unlinking.
- `lifecycle` — server-only account status transitions (`changeStatus`: suspend/restore).

## Consumes
- None.

## Invariants
- `ExternalIdentity` equality compares all three fields: `(provider, issuer, subject)`.
- Verified login or registration creates an account for an unowned external identity; never auto-merge across providers by email or display name.
- Link code issuance requires an unbound source; claiming requires a valid session issued within 5 minutes and deletes the code on single use.
- Unlinking requires a recent session (within 5 minutes) and revokes both the unique index and all of the user's sessions.
- `changeStatus` is server-only and revokes all sessions on transition.

## Rejected Transitions
- Inferring ownership or merging accounts by email or display name.
- Foreign claim attempts, proof replay, or expired proof/link-code redemption.
- Suspended accounts reading protected state or adding bindings.
- Unlinking the final remaining login method.
- Exposing suspend/restore operations to public client endpoints.

## Failure Semantics
- `proofs` and `links` are consumed atomically on single use; replays or expired tokens (`>= TTL`) fail closed without mutating `accounts` or `identities`.
- Session revocation on unlink or status change prevents stale sessions from continuing across requests.

## Verification
- `tests/oracles/identity.test.ts`
- `tests/integration/identity.test.ts`, `tests/integration/login.test.ts`
- `tests/e2e/identity.spec.ts`
- `pnpm test` and `pnpm firebase:exec 'pnpm test:integration'`

## [七層功能分配](../../../ARCHITECTURE.md#seven-scopes)

帳號是登入及操作主體。組織會籍、企業席位、職位和庫權分別由來源模組判斷。個人頁可連結多個範圍，不複製其授權。
