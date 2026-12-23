# Business contexts

Register purpose, owned facts and direct dependencies before adding the first use case.
Document vocabulary and invariants with the decision that owns them. Test each rejected transition.
Keep domain decisions pure. Application orchestrates ports. Publish only stable contracts across boundaries.
Keep persistence mappings in outbound adapters. Never write another context's collections.

Ask who may reject a transition. Record that owner's command in decides and facts in owns.
Keep domain and application flat. Put each file directly in its layer. Name it for the business concept and role.
Declare each consumed provider operation in consumes. Use a command for a requested change,
a query for authoritative facts, a projection for display, an integration event for an accepted fact.
Check freshness inside sensitive transactions. Specify replay and failure behavior for async delivery.
Keep translation at the consumer boundary. Never re-export a provider's private model.

Every activated context must include AGENTS.md with its vocabulary, rejected transitions,
data ownership, public interactions and verification entry points. Instantiate only layers used
by the first vertical slice. Do not create a second repository interface for the same operation.

Keep published contracts local to their owner. Translate consumed contracts inside the use case or adapter rather than forwarding another owner's types through a public barrel.

Register each decision once in decides. Its command and policy use that exact slug and may
each occur once in their respective layers. For refund-order, define canRefundOrder
in refund-order.policy.ts only. Return its result to other consumers through projections.
Test the threshold and both adjacent values against independent expected outcomes.

Application and adapters may consume platform contract types. Keep domain, public contracts
and ports independent of platform. The owner decides access and rechecks mutable facts on writes.
