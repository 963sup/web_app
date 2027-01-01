# Repository guide

## Purpose
Implement the smallest complete user workflow. Read only the applicable guidance, once.

## Owns
Root [SPEC](SPEC.md) defines shared behavior. [DESIGN](DESIGN.md) explains interaction and recovery. Keep local exceptions in the owning area.

## Decides
Change the module that owns the decision. Reuse its contracts across Web, LINE and Telegram. Verify GitHub Mobile parity on the target platform before shipping matching controls.

## Consumes
Use `architecture.config.mjs` for boundaries and dependencies, `package.json` for scripts and [ARCHITECTURE](ARCHITECTURE.md) for the system map.

## Invariants
- Use declared ports. Recheck authorization, eligibility and versions inside the transaction.
- Keep server SDKs and credentials off clients. Never log secrets, personal data or raw provider errors. Keep emulator data local to `demo-web-app`.
- Show real loading and error states. Expose only supported actions.

## Rejected Transitions
Do not edit generated routes, translations or architecture blocks by hand. Do not bypass architecture, domain or test checks.

## Failure Semantics
Reject invalid state and missing authority. Preserve atomicity and replay safety. Confirm uncertain outcomes before retrying.

## Verification
Run `pnpm agent verify [paths]` for affected changes or `pnpm agent full` for releases and cross-system work. Reuse unchanged results. Cover rejections, races and replay. Update affected contracts and tests together.
