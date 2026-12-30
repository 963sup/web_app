# Context: Tooling (`tooling`)

## Purpose
Isolated developer-tooling workspaces whose dependency constraints conflict with or must stay separated from the main application runtime.

## Owns
- Workspace boundaries under `tooling/` (currently `tooling/oracle-lint`).

## Decides
- Whether a tool requires an isolated workspace with documented version constraints and rationale.

## Consumes
- Root lockfile verification (`pnpm install --frozen-lockfile`) and repository target paths scanned by each tool.

## Invariants
- Tool-only dependencies remain completely isolated from root `package.json` `dependencies`.
- Every new workspace documents its exact version constraint and rationale before addition.

## Rejected Transitions
- Placing application source code or runtime helpers inside `tooling/`.
- Promoting tool-only dependencies into the application runtime manifest.

## Failure Semantics
- Lockfile mismatch or version drift fails `pnpm install --frozen-lockfile` and CI verification.

## Verification
- `pnpm install --frozen-lockfile`, `pnpm check:architecture`, and `pnpm check`
