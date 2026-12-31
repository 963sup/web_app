# Context: Tooling (`tooling`)

## Purpose
Repository-local Oxlint architecture rules and independent source checks.

## Owns
- Architecture plugin, suppression guard and vendored probe rule.

## Decides
- Keep architecture checks on the root Oxlint toolchain.

## Consumes
- Root lockfile verification (`pnpm install --frozen-lockfile`) and repository target paths scanned by each tool.

## Invariants
- Tool-only dependencies remain completely isolated from root `package.json` `dependencies`.
- Preserve the MIT license for vendor/probe-form.mjs from @tanstack/eslint-plugin-oracles 0.0.2. Review upstream changes explicitly.

## Rejected Transitions
- Placing application source code or runtime helpers inside `tooling/`.
- Promoting tool-only dependencies into the application runtime manifest.

## Failure Semantics
- Lockfile mismatch or version drift fails `pnpm install --frozen-lockfile` and CI verification.

## Verification
- `pnpm install --frozen-lockfile`, `pnpm check:architecture`, and `pnpm check`
