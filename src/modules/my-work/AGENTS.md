# Context: My Work (`src/modules/my-work`)

## Purpose
Aggregate user-centric cross-repository issues and discussions for My Work views without duplicating source data.

## Owns
- Concept: `work-feed-view` (read model projection only; zero owned Firestore collections).

## Decides
- `work-feed` — cross-repository feed aggregation and repository/user label enrichment.

## Consumes
- `collaboration/repository-access.ports`
- `issues/issue-access.ports`
- `discussions/discussion-access.ports`
- `identity/directory.ports`

## Invariants
- Cross-repository queries execute in one server request; never iterate per repository from the client.
- Resolve accessible repositories once via `collaboration/repository-access.ports` (`AccessibleRepositories`), then pass that allowlist to `issues/issue-access.ports` or `discussions/discussion-access.ports`.
- Domain filtering (`state`, `scope`, `label`, `category`, `answered`, `locked`, `author`, `assignee`, `search`, `sort`, pagination) remains inside `issues` and `discussions`.
- Deduplicate user-label lookups per request via `identity/directory.ports`.

## Rejected Transitions
- Importing internal aggregates, stores, or outbound adapters from `collaboration`, `issues`, `discussions`, or `identity`.
- Duplicating Issue/Discussion filtering rules inside `my-work`.
- Serving a repository directory interstitial for My Work Issues or Discussions.

## Failure Semantics
- Filtering by an unauthorized or unknown repository key fails closed with an empty feed (never falls back to all repositories).

## Verification
- `tests/oracles/my-work.test.ts`
- `pnpm test`
