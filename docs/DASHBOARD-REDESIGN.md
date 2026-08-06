# Obsidian Aurora dashboard

The framework-free Obsidian Aurora dashboard remains the presentation layer in 3.9.0. This release adds a controlled Server setup workspace without returning to automatic structure generation.

## Interface

- grouped navigation for Workspace, Configuration, Content and Operations
- active-guild selector, live bot state, breadcrumbs and refresh context
- operational overview for bot, database, audit and security health
- `Command + K` / `Ctrl + K` command palette
- hash routes such as `#/overview`, `#/commands` and `#/setup`
- responsive desktop, tablet and mobile layouts
- reduced-motion, visible focus and high-contrast support
- no external fonts, analytics or frontend dependencies

## Server setup workflow

- Owner opens **Configuration → Server setup**.
- **Scan server** loads a read-only role/channel preview.
- Required manual roles, the managed Liy System app role and Server Booster are shown separately.
- Missing/mismatched resources are marked as skipped.
- Blocking native bot permissions are distinguished from recommended permissions.
- Applying requires `APPLY PERMISSIONS` and the current preview fingerprint.
- The result reports updated resources, skipped resources, failures and linked settings.

The page never creates, renames, moves or deletes Discord resources.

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

`npm run build:dashboard` copies `dashboard/` to `dist/dashboard/`. Commit both directories together.

## Security

- no inline style attributes
- no remote scripts, stylesheets or fonts
- same-origin CSP remains compatible
- authentication, CSRF, capability checks, rate limits and server-side validation remain authoritative
