# Gemini repository guidance

@AGENTS.md

Use the root and applicable local AGENTS.md files as the repository instructions. Use package.json for canonical commands.

## Retirement gate

When migrating server wiring, move Oracle coverage to the registered replacement boundaries before removing legacy rules. Preserve binding/alias checks, named exports and server-client isolation; do not disable checks to make migration pass.
