# app

Own app-wide presentation and provider setup. Defer platform startup. Keep generated localization and global styling in their dedicated directories.

Use bootstrap.client.ts to wire client composition when needed. Expose narrow capabilities to views.

Do not import or re-export feature code here. Assemble sibling views in routes and pass data through props.
