# Context: Interfaces — LINE Webhook (`src/interfaces/line/webhook`)

## Purpose
Trusted LINE webhook server entry point (`*.server.ts`) receiving external Bot/webhook callbacks.

## Owns
- Incoming LINE HTTP webhook request parsing and dispatch handoff.

## Decides
- Whether an incoming LINE webhook request is authenticated before entering shared messaging/use-case dispatch.

## Consumes
- LINE verification in `src/infrastructure/line/` and registered trusted use cases / `src/interfaces/messaging/`.

## Invariants
- Verify incoming LINE webhook signatures before dispatching any command or mutation.

## Rejected Transitions
- Executing business logic here or dispatching unverified webhook payloads.

## Failure Semantics
- Signature verification failures reject immediately without mutating state or emitting replies.

## Verification
- `pnpm check:architecture` and `pnpm test`
