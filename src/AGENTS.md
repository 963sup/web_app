# Source layout

Consult architecture.config.mjs before adding a file. Choose its owner and use the narrowest existing layer.
Use kebab-case names. Keep framework-generated routes and localization output untouched.
Do not hide application code in tooling, generated output or generic helper folders.
Run pnpm check:architecture after moving files or changing imports.

Keep module edges statically visible. For runtime selection map known keys to loaders with
literal import paths. Never construct module specifiers from runtime values or use glob imports.

Use the registered platform areas for execution mechanisms only. Cross-area public data uses
type-only contracts. Keep server composition internal and business decisions with their owner.
