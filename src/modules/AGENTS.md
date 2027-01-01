# Business modules

Keep layers flat. Domain rules and DTOs stay pure. Application services coordinate ports. Outbound adapters validate stored data. UI state lives in presentation. Use peer `contracts.ts` for types and `policy.ts` for shared domain rules. Expose named exports through `contracts.ts`, `server.ts` and `ui.ts` only when consumed. Keep internal imports direct.

## Decisions that span modules

- Identity uses provider, issuer and subject. Never merge by email. Preserve a final login method and the last organization or enterprise owner. Rejoining does not restore old assignments or grants.
- Check repository visibility at the source, including project links, counts, feeds and notifications. Scope keys by owner kind. Allocate issue, discussion and project numbers atomically and never reuse them.
- Pin automation definitions and grants. Recheck access before dispatch and deduplicate delivery. Achievement unlocks are server-only and monotonic.
- Preserve immutable document revisions, reject stale edits and recheck membership for history. Require explicit preview and confirmation before sending workspace data to AI.
- Separate jobs, membership and privileges. Appoint direct team members only. Enforce one primary job per organization and user and preserve assignment history. Require independent salary approval and consent references for reductions.
- Keep one active attendance per account and continuous segments. Settle only verified attendance, approved paid leave or independently approved exceptions under one valid rate and membership revision. Freeze the approved snapshot. Use safe integer amounts, independent approval and one atomic ledger transfer per settlement.
