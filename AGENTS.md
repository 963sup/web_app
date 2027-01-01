# Repository guide

Read this file and the applicable area guide once. Use `pnpm agent plan [paths]` when scope is unclear. See [architecture](ARCHITECTURE.md) for ownership and `architecture.config.mjs` for enforced boundaries.

- Change the owning module. Use its ports across Web, LINE and Telegram. Keep dependencies statically visible.
- Recheck identity, authority, eligibility and versions in the write transaction. Reject invalid state. Preserve atomicity, replay safety and history. Verify uncertain outcomes before retrying.
- Keep credentials, administrator SDKs and sensitive data off clients and out of logs. Never commit emulator data.
- Do not edit generated routes, translations or architecture blocks by hand. Preserve architecture and business checks.
- Run `pnpm agent verify` once for changed inputs. Target emulator and browser tests when behavior changes. CI runs the full suite. Use `pnpm agent full` for an uncached local release check.
