# Infrastructure (`src/infrastructure`)

## Role

External provider SDKs, environment configuration, structured observability, and technical implementations of `platform/*/*.port.ts`.

## Rules

- Choose an existing registered area from `architecture.config.mjs` (`config`, `firebase`, `redis`, `line`, `telegram`, `http`, `messaging`, `observability`) and read its `AGENTS.md` before editing.
- Keep modules flat inside each area and use explicit `*.server.ts` or `*.client.ts` suffixes (respecting `serverOnly` areas).
- Keep business collection names, domain mappers, and authorization in the owning context's `adapters/outbound/`.
- Implement platform ports strictly via `import type` on `src/platform/*/*.port.ts`.
- Inject configuration and cross-provider dependencies from `src/composition/`; keep emulator addresses aligned with `firebase.json`.
- Add a new area only for a distinct technical responsibility: register its runtime, `uses`, and `sdk` in `architecture.config.mjs`, write local `AGENTS.md`, and add valid + rejected cases in `tests/contracts/architecture.test.mjs`.

## Must Not

- Expose Admin SDKs or server credentials to browser/client modules.
- Import unregistered peer infrastructure areas (only self + `uses` in `architecture.config.mjs` are allowed).
- Import `contexts/`, `composition/`, or `interfaces/`.

## Verification

- `pnpm check:architecture`
- `pnpm test` (`tests/unit/infrastructure.test.ts`, `tests/unit/providers.test.ts`)
- `pnpm firebase:exec 'pnpm test:integration'`
