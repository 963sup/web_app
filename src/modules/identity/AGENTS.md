# Context: Identity (`src/modules/identity`)

## Registry

- **Purpose**: Own account eligibility and login methods
- **Owns**: `account`, `identity-binding`
- **Decides**: `exchange`, `lifecycle`
- **Consumes**: none
- **Publishes**: `identity/channel-binding.ports` (`ports/identity-channel-binding.ports.ts`), `identity/directory.ports` (`ports/identity-directory.ports.ts`)

## Data Ownership

- `accounts` — `Account` aggregate roots keyed by UUID v4 `AccountId`
- `identities` — unique external identity lookup index (commits atomically with `accounts`)
- `handles` — shared unique `@handle` reservation namespace (also checked by `organization`)
- `proofs` — short-lived external proof consumption receipts (5-minute TTL, single-use)
- `links` — short-lived cross-device binding codes (2-minute TTL, single-use)
- Browser sessions belong to `platform/session` (`sessions`), not `identity`

## Vocabulary & Invariants

- `Account` is the aggregate root owning one or more `IdentityBinding` records.
- `ExternalIdentity` equality compares all three fields: `(provider, issuer, subject)`.
- Account creation requires explicit user registration; accounts never auto-merge across providers by email or display name.
- Link code issuance requires an unbound source; claiming requires a valid session issued within 5 minutes and deletes the code on single use.
- Unlinking requires a recent session (within 5 minutes) and revokes the unique index plus all of the user's sessions.
- Account status changes (`changeStatus` suspend/restore) are server-only and revoke all sessions on transition.

## Rejected Transitions

- Inferring ownership or merging accounts from email or display name.
- Foreign claim attempts, proof replay, or expired proof/link-code redemption.
- Suspended accounts reading protected state or adding bindings.
- Unlinking the final remaining login method.
- Exposing suspend/restore operations to public client endpoints.

## Verification

- `tests/oracles/identity.test.ts`
- `tests/integration/identity.test.ts`, `tests/integration/login.test.ts`
- `tests/e2e/identity.spec.ts`
- Run `pnpm test` and `pnpm firebase:exec 'pnpm test:integration'`
