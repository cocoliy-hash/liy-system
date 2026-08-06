# Architecture

Liy System is a single-process Node.js application. Express serves the dashboard and API while the Discord client handles gateway events and interactions. SQLite stores configuration, sessions, audit events and operational records.

## Server modules

- `src/server/index.ts` — Express composition, middleware and API routes
- `src/server/bot.ts` — Discord gateway client and operational handlers
- `src/server/commands.ts` — built-in/custom command registry, execution and Discord synchronization
- `src/server/auth.ts` — OAuth state, sessions and CSRF tokens
- `src/server/config.ts` — environment parsing and startup checks
- `src/server/permissions.ts` — dashboard capabilities and authority levels
- `src/server/store.ts` — SQLite repositories, migrations, audit chain and backups
- `src/server/security.ts` — anti-spam, anti-raid and containment responses
- `src/server/sqlite.ts` — wrapper around Node's built-in SQLite API

## Shared modules

- `src/shared/types.ts` — application contracts
- `src/shared/validation.ts` — Zod schemas and safe templates
- `src/shared/roles.ts` — logical role model
- `src/shared/topology.ts` — non-mutating channel-name catalogue used for public-channel checks and reviewed archive cleanup

The topology module does not create, move or rewrite Discord resources.

## Request path

A protected write request follows this order:

```text
HTTP request
  → session lookup
  → live Discord membership and role resolution
  → capability check
  → CSRF validation
  → rate limit
  → Zod validation
  → store or Discord operation
  → audit event
```

The browser performs validation for feedback, but server-side schemas are authoritative.

## Custom commands

Saving a command writes a local draft. Publishing creates or patches one guild command through the Discord REST API and stores a published snapshot. Runtime execution reads the published snapshot, not the current draft. This keeps live behaviour stable while a new revision is being edited.

Startup reconciliation updates commands known to the local database. It does not delete unrelated commands and does not publish drafts.

## Discord structure

Roles and channels are user-managed. Feature pages store explicit Discord resource IDs. No endpoint creates a server layout or applies a permission matrix. Destructive maintenance is isolated behind an Owner-only preview and confirmation flow.

## Persistence

SQLite is opened with foreign keys, WAL mode, full synchronization and secure deletion. Schema changes run during store initialization. The audit table uses a chained HMAC so missing or modified entries can be detected.

## Dashboard

The dashboard uses browser-native ES modules and no frontend framework. Express serves the files from `dist/dashboard`.

- `dashboard/app.js` contains application state, API workflows and page rendering.
- `dashboard/config.js` contains navigation and human-readable metadata.
- `dashboard/icons.js` contains the local SVG icon catalogue.
- `dashboard/styles.css` contains the Obsidian Aurora design system.

Generated HTML escapes untrusted values before insertion. The CSP only permits same-origin scripts and styles.
