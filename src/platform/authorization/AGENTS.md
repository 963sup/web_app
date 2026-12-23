# Authorization

Enforce a decision supplied by the owning use case. Require an authenticated principal and explicit approval.
Never infer permission from a session, role string or UI projection. Recheck mutable facts within the write transaction.
