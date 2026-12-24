# Platform: Execution (`src/platform/execution`)

## Role

Shared provider-neutral execution contracts and ports for repeated cross-context mechanics (`sequence.contract.ts`, `sequence.port.ts`, `bot.port.ts`).

## Rules

- `sequence.contract.ts` exposes `SequenceStore` for contexts (`issues`, `discussions`, `project`) via `import type`; `sequence.port.ts` re-exports it for `infrastructure/firebase/sequence.server.ts` (`counters`).
- `bot.port.ts` defines `BotStore` and group binding slot contracts implemented by `infrastructure/firebase/bot.server.ts` (`botReceipts`, `botGroups`) and wired in `composition/server/bot.server.ts`.
- Keep transaction boundaries, idempotency semantics, and accepted state changes with the owning business context.
- Add new contracts/ports only for proven, repeated execution primitives across multiple real use cases.

## Must Not

- Build generic workflow engines or hide business authorization rules inside execution helpers.
- Import `*.port.ts` from `src/contexts/` (contexts import `*.contract.ts` only via `import type`).
- Import external SDKs or `infrastructure/`.

## Verification

- `pnpm check:architecture`
- `pnpm test` (`tests/unit/bot.test.ts`, `tests/oracles/issues.test.ts`, `tests/oracles/discussions.test.ts`, `tests/oracles/projects.test.ts`)
