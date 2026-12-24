# Platform (`src/platform`)

## Role

Provider-independent runtime mechanisms shared across entry points (`request`, `session`, `authorization`, `execution`, `audit`, `storage`, `tenancy`).

## Rules

- Use strict role suffixes: `*.contract.ts` for public types, `*.port.ts` for capabilities implemented by `infrastructure/`, and `*.server.ts` for private runtime logic.
- Maintain unidirectional dependency order: `*.contract.ts` -> nothing in `platform/` (except registered peer contracts); `*.port.ts` -> contracts only; `*.server.ts` -> contracts and ports.
- Keep business decisions and stored domain facts inside `src/contexts/`, never in `platform/`.
- Register any new capability in `architecture.config.mjs` only after proving a concrete cross-entry consumer, with peer dependency declarations plus accepted and rejected tests.

## Must Not

- Import external npm packages, `infrastructure/`, `contexts/`, `composition/`, or `interfaces/`.
- Expose SDKs, global mutable request state, service registries, or cross-context data access.

## Verification

- `pnpm check:architecture`
- `pnpm test` (`tests/unit/platform.test.ts`)
