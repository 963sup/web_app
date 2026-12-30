# Context: Interfaces — LINE Mini App (`src/interfaces/line/mini-app`)

## Purpose
LINE Mini App client entry adapter (`*.client.ts`).

## Owns
- Browser-side LINE Mini App entry wiring bridging LIFF lifecycle into app navigation/auth.

## Decides
- Client-side LINE Mini App initialization handoff only.

## Consumes
- Matching LINE client adapter in `src/infrastructure/line/`.

## Invariants
- Delegate all SDK operations to `src/infrastructure/line/`.

## Rejected Transitions
- Importing server code, other channels (`telegram/`, `web/`), or module internals.

## Failure Semantics
- LIFF initialization or token retrieval failures surface explicitly to the entry flow without falling back to unverified identity.

## Verification
- `pnpm build` and `pnpm check:architecture`
