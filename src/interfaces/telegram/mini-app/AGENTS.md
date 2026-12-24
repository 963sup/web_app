# Interfaces: telegram/mini-app

## Role

Channel-specific client entry adapter.

## Rules

- Delegate SDK operations to the matching infrastructure adapter.
- Keep business rules in modules and compose channels in routes.

## Must Not

- Import server code, other channels, or module internals.

## Verification

- `pnpm build` and `pnpm check:architecture`
