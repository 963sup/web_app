# Composition

Assemble concrete providers and adapters here. Construct services lazily and keep request state out of singletons.
Return narrow operations to handlers. Never serialize service instances into route data.

Keep raw root services internal. Bind consumer ports to provider operations here.
Expose narrow server functions to handlers and map results to public projections.
