# Platform: Tenancy (`src/platform/tenancy`)

## Role

Reserved capability for verified isolation scope; currently specification-only with no runtime files.

## Rules

- Define the exact isolation unit and threat model with the product owner before activating any contract or implementation.
- Pair any future addition with registered dependencies in `architecture.config.mjs` plus accepted and rejected boundary tests.

## Must Not

- Infer tenant boundaries from organization IDs, URL parameters, or a selected UI profile.
- Add speculative empty modules or unused contracts.

## Verification

- `pnpm check:architecture`
