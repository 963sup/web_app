# Platform: Authorization (`src/platform/authorization`)

## Role

Provider-neutral authorization gate (`gate.server.ts`) that enforces an owner-supplied decision against an authenticated `RequestContext`.

## Rules

- Require an authenticated principal and explicit boolean `true` approval from the owning context's `decide` callback.
- Return `null` on denial and propagate unexpected exceptions from `decide`.
- Recheck mutable authorization facts inside the owning context's write transaction; request-time gating never replaces write-time checks.

## Must Not

- Infer permissions from session fields, role strings, or UI projections.
- Import `contexts/`, `platform/session/`, or `infrastructure/`.

## Verification

- `tests/unit/platform.test.ts`
- Run `pnpm test` and `pnpm check:architecture`
