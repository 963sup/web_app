# Context: Platform (`src/platform`)

## Purpose
Provider-independent runtime mechanisms shared across entry points (`request`, `session`, `authorization`, `execution`, `audit`).

## Owns
- Cross-entry runtime contracts (`*.contract.ts`), infrastructure port interfaces (`*.port.ts`), and private runtime helpers (`*.server.ts`).

## Decides
- Unidirectional internal layering and whether a mechanism qualifies as a cross-entry platform capability.

## Consumes
- Only `src/shared/` and peer `platform/` contracts declared in `architecture.config.mjs`.

## Invariants
- Strict internal dependency direction: `*.contract.ts` → registered peer contracts only; `*.port.ts` → contracts only; `*.server.ts` → contracts and ports.
- New capabilities require a concrete cross-entry consumer, peer dependency declaration in `architecture.config.mjs`, and accepted + rejected tests.

## Rejected Transitions
- Importing external npm packages, `infrastructure/`, `modules/`, or `interfaces/`.
- Placing business decisions or stored domain facts inside `platform/`.
- Exposing SDKs, global mutable request state, service registries, or cross-context data access.

## Failure Semantics
- Platform mechanisms fail closed on invalid contracts, missing principals, or boundary violations without inventing business defaults.

## Verification
- `pnpm check:architecture`
- `pnpm test` (`tests/unit/platform.test.ts`)
