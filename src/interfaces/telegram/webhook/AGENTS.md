# Context: Interfaces — Telegram Webhook (`src/interfaces/telegram/webhook`)

## Purpose
Trusted Telegram webhook server entry point (`*.server.ts`) receiving external Bot/webhook callbacks.

## Owns
- Incoming Telegram HTTP webhook request parsing and dispatch handoff.

## Decides
- Whether an incoming Telegram webhook request is authenticated before entering shared messaging/use-case dispatch.

## Consumes
- Telegram verification in `src/infrastructure/telegram/` and registered trusted use cases / `src/interfaces/messaging/`.

## Invariants
- Verify incoming Telegram webhook `secret_token` / credentials before dispatching any command or mutation.

## Rejected Transitions
- Executing business logic here or dispatching unverified webhook payloads.

## Failure Semantics
- Credential verification failures reject immediately without mutating state or emitting replies.

## Verification
- `pnpm check:architecture` and `pnpm test`
