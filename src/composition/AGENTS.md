# Composition

Assemble concrete providers and adapters here. Construct services lazily and keep request state out of singletons.
Return narrow operations to handlers. Never serialize service instances into route data.

Keep raw root services internal. Bind consumer ports to provider operations here.
Expose narrow server functions to handlers and map results to public projections.

Export named function declarations for operations. Do not re-export bindings or return a client,
service container or raw SDK result. Map the result to the public contract inside the operation.

Use named static imports. Access getServices through an immediate client method call only.
Do not retain a getter reference, extract clients or pass them through closures. Map results
to explicit data before returning. Preserve the getter's binding when reviewing aliases.
