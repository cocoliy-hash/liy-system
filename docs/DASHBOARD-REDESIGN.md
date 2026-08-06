# Obsidian Aurora dashboard

Version 3.8 keeps the framework-free frontend while replacing the previous control-center presentation and removing the automatic server-structure workflow.

## Interface changes

- Obsidian Aurora visual system with local SVG identity and favicon
- Grouped navigation for Workspace, Configuration, Content and Operations
- Active-guild selector, live bot state, breadcrumbs and last-refresh context
- Operational overview with connection health, database state, audit integrity and security posture
- Command palette with `Command + K` on macOS and `Ctrl + K` on Windows/Linux
- Arrow-key navigation and `Enter` selection inside the command palette
- Hash routes such as `#/overview`, `#/commands` and `#/security`
- Responsive desktop, tablet and mobile layouts
- Reduced-motion support, visible focus states and higher-contrast support
- No external fonts, icon packages, analytics or frontend dependencies

## Workflow changes

- The Server setup page and automatic structure reconciliation were removed.
- Roles and channels are selected on the feature that uses them.
- Saving managed content stores a draft; publishing is always a separate action.
- Maintenance contains only explicit, reviewable cleanup operations.
- Custom Commands warns before navigation can discard a modified draft.
- Changing guild context cancels stale requests and clears guild-specific editor state.

## Module layout

```text
dashboard/
├── index.html
├── app.js       state, routes, API workflows and page rendering
├── config.js    navigation, role descriptions and page metadata
├── icons.js     local SVG icon catalogue
├── styles.css   design tokens, layout and responsive components
└── favicon.svg
```

## Deployment

`npm run build:dashboard` copies the complete `dashboard/` directory to `dist/dashboard/`. Commit both directories in the same change.

## Security notes

- No inline `style` attributes are required.
- No remote scripts, stylesheets or fonts are loaded.
- Existing Helmet and CSP rules remain compatible.
- Authentication, CSRF, capability checks and server-side validation remain authoritative.
