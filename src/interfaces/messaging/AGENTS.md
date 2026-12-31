# Context: Interfaces — Messaging (`src/interfaces/messaging`)

## Purpose
Shared LINE and Telegram Bot command parsing, execution coordination, and reply assembly (`bot-command.server.ts`, `bot.server.ts`, `bot-account.server.ts`).

## Owns
- `bot-command.server.ts` — pure command syntax and help text.
- `bot.server.ts` — composed command execution and channel reply coordination.
- `bot-account.server.ts` — composed account lookup.

## Decides
- Command syntax parsing and reply formatting shared across LINE and Telegram.

## Consumes
- Strictly registered dependencies in `architecture.config.mjs` (`serverScopes` for `bot.server.ts` and `bot-account.server.ts`).

## Invariants
- Authorization stays in resource-owning modules. Web and messaging invoke the same Issue, Discussion and Project application commands. Resolve mentions through Identity inside authorized create and comment operations.
- Mutations require a message ID. Scope the receipt to the external identity, chat type, chat ID and message ID. A group binding only supplies a target. Recheck the sender's current authority on each new operation.
- Webhook verification stays in the owning channel (`line/webhook`, `telegram/webhook`).
- Replay receipt writes commit atomically with the business mutation.

## Rejected Transitions
- Bypassing registered `serverScopes` or duplicating authorization logic inside bot handlers.

## Failure Semantics
- Duplicate webhook deliveries are deduplicated atomically via replay receipts so mutations execute at most once.

## Verification
- `pnpm check` and `pnpm firebase:exec 'pnpm test:integration'`
