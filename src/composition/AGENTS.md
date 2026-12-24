# Composition (`src/composition`)

## Role

Environment-specific wiring layer (`server/` and `client/`) that lazily constructs providers, binds adapters to ports, and exposes narrow operations to `interfaces/`.

## Rules

- Construct services lazily and keep all per-request state out of process-level singletons.
- Export named static function declarations (`export async function ...`) for narrow operations, using named static imports only.
- Access `getServices()` strictly through an immediate client method call (e.g. `getServices().db.runTransaction(...)`) and map results to explicit public projections inside the operation.
- Keep raw root services internal to `src/composition/server/root.server.ts`.

## Must Not

- Re-export bindings, use default exports, or retain/pass `getServices` getters or extracted SDK clients through variables or closures.
- Return raw service instances, SDK results, or unmapped internal records to handlers or route loaders.
- Use dynamic imports or mix `client/` and `server/` runtime boundaries.

## Verification

- `pnpm check:architecture` (includes Oracle ESLint `getServices` binding checks)
- `pnpm firebase:exec 'pnpm test:integration'`
