# Tooling (`tooling`)

## Role

Isolated repository developer-tooling workspaces (such as `tooling/oracle-lint`) whose dependency constraints differ from the main application runtime.

## Rules

- Keep tool-only dependencies completely isolated from the root application runtime (`package.json` `dependencies`).
- Document the exact version constraint and rationale before adding any new workspace under `tooling/`.
- Verify clean installation with `pnpm install --frozen-lockfile`.

## Must Not

- Place application source code or runtime helpers inside `tooling/`.

## Verification

- `pnpm check:architecture` and `pnpm check`
