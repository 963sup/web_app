# Context

## Purpose

Server-only text inference.

## Owns

OpenAI transport and deterministic offline responses.

## Decides

Send one bounded text request without tools or retries.

## Consumes

TanStack AI and its OpenAI adapter.

## Invariants

Never expose provider metadata or credentials to clients.

## Rejected Transitions

No client-selected providers or external fallback from mock.

## Failure Semantics

Return sanitized errors and keep the reservation on ambiguous failures.

## Verification

Run the AI oracle suite and architecture checks.
