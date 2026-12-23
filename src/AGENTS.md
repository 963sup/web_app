# Source layout

Consult architecture.config.mjs before adding a file. Choose its owner and use the narrowest existing layer.
Use kebab-case names. Keep framework-generated routes and localization output untouched.
Do not hide application code in tooling, generated output or generic helper folders.
Run pnpm check:architecture after moving files or changing imports.
