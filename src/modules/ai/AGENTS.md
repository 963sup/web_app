# Context: AI Assistant (`src/modules/ai`)

## Purpose
Present single-turn AI prompt drafting and assistant conversation views without owning domain records or provider SDK connections.

## Owns
- Concept: `assistant-draft` (client presentation projection only; zero owned Firestore collections; quota ledgers stay in `infrastructure/firebase/ai-usage.server.ts`).

## Decides
- `assistant-session` — client prompt draft assembly, task selection, and review-before-send UX.

## Consumes
- None directly; routes inject authorized preview loaders and SSE chat callbacks.

## Invariants
- Never send workspace data automatically without explicit user preview and confirmation.
- Never import provider SDKs or `@tanstack/ai-react` inside `src/modules/ai/presentation/`.
- Enforce the 1024-character prompt boundary on both preview and submission.

## Rejected Transitions
- Automatically submitting workspace snapshots without user review.
- Storing secrets, raw errors, or unbounded transcripts in the assistant view.

## Failure Semantics
- Preview denials and incomplete/failed responses surface explicit alerts without exposing internal errors or faking answers.

## Verification
- `tests/oracles/ai.test.ts`
- `pnpm check:architecture`
