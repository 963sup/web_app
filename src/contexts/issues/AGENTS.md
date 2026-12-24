# issues

Own repository-scoped work items (`#1, #2, #3`) and discussion comments.
Authorize every read and write through `collaboration/repository-access.query` inside the same transaction.
Allocate monotonic per-repository numbers via `platform/execution/sequence.port`; never reuse numbers.
