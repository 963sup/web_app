# Operations

Keep the five resource categories in the vocabulary. Use flat domain and application files
with their existing business names and role suffixes. Do not add category prefixes.

Own organization workers, engagements, assignments, assets and allocations.
Read current organization and repository authority through registered queries in the same transaction.
A worker need not have a login. Assignment never grants access. Only owners manage resources.
Keep names and links out of repository summaries. Reject overlapping physical allocations,
out-of-term assignments and replay with different intent. Preserve closed records.
Run operations oracles and emulator integration tests before changing transitions.

Operations also owns work locations, attendance and movement. Owner controls locations.
Only the linked worker changes duty. Use the same transaction for duty, immutable changes
and replay receipts. Never project coordinates in history or chat. Keep exit possible
with the entry fence after assignment expiry. Run attendance oracles, integration and E2E.

Finance owns budgets and funding, Information owns documents and immutable revisions,
Intangible owns licenses and membership-bound seats. Use resource ports within the same
request transaction. Never trust client permissions or expose account rosters in lists.
Preserve the observed document head, integer currency units and seat bounds under races.
Run tests/oracles/resources.test.ts, tests/integration/resources.test.ts and operations E2E.
