# Infrastructure: Config (`src/infrastructure/config`)

## Role

Server-only environment parsing, validation, and emulator target configuration (`env.server.ts`, `identity.server.ts`).

## Rules

- Use `*.server.ts` filenames only (`serverOnly: true`, `uses: []`).
- Accept explicit inputs and fail closed on missing, invalid, or contradictory environment values (e.g. emulator hosts in non-local environments).
- Keep SDK client construction in provider areas (`firebase/`, `line/`, `telegram/`, etc.).

## Must Not

- Log secrets, tokens, or raw environment dumps.
- Add `*.client.ts` files or import other infrastructure areas.

## Verification

- `tests/unit/infrastructure.test.ts`
- Run `pnpm test` and `pnpm check:architecture`
