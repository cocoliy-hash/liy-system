# Architecture

Liy System is a single-process Node.js application. Express serves the dashboard and API, the Discord client handles gateway events and interactions, and SQLite stores configuration, sessions, audit events and operational records.

## Server modules

- `src/server/index.ts` — Express middleware and API routes
- `src/server/bot.ts` — Discord gateway client and operational handlers
- `src/server/commands.ts` — built-in/custom command registry, execution and Discord synchronization
- `src/server/setup.ts` — permission preview/application, Booster/app-role detection and jail restoration
- `src/server/auth.ts` — OAuth state, sessions and CSRF tokens
- `src/server/config.ts` — environment parsing and startup checks
- `src/server/permissions.ts` — dashboard capabilities and authority levels
- `src/server/store.ts` — SQLite repositories, migrations, audit chain and backups
- `src/server/security.ts` — anti-spam, anti-raid and containment responses
- `src/server/sqlite.ts` — wrapper around Node's built-in SQLite API

## Shared modules

- `src/shared/types.ts` — application contracts
- `src/shared/validation.ts` — strict Zod schemas and safe templates
- `src/shared/roles.ts` — active and legacy logical role keys
- `src/shared/topology.ts` — recognized category/channel names and aliases

## Protected request path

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

Browser validation improves feedback; server-side schemas remain authoritative.

## Permission-only Server setup

The dashboard first requests a read-only preview. The server fetches current Discord roles/channels, detects the managed Liy System app role and Server Booster role, checks hierarchy and native bot permissions, resolves known topology aliases and returns a SHA-256 fingerprint.

Applying requires the same fingerprint and the exact phrase `APPLY PERMISSIONS`. The setup:

- applies exact conservative base permissions to the mapped `mods`, `devs`, `bot`, `member` and `jailed` roles
- updates category/channel permission overwrites on recognized existing resources
- distinguishes the managed Liy System app role from the manual `bot` role
- gives the actual bot member operational access where Discord protects its managed role
- detects and stores the managed Server Booster role
- enables Auto Role for `member`
- links known log, security, welcome, rules and content destinations

It does not create, rename, move or delete Discord roles/channels and does not edit the owner, Server Booster or managed app role. Missing and type-mismatched resources are skipped and reported.

## Jail isolation

`/jail` stores removable role IDs and existing member-specific overwrites in `jail_assignments`. It removes editable access roles, adds `jailed` and applies member-specific read-only/deny rules across the recognized topology. Managed roles, including Server Booster, are retained but cannot bypass member-specific denies.

`/unjail` restores saved overwrites and editable roles, ensures `member` is present, removes `jailed` and deletes the stored assignment.

The security engine can use the same isolation path for qualifying raid joins or destructive-action bursts.

## Custom commands

Saving writes a local draft. Publishing creates or patches one guild command through Discord REST and stores a published snapshot. Runtime execution reads the published snapshot, so live behaviour stays stable while a draft is edited.

Legacy custom-command rules using the removed `premium` key are normalized to `booster` when read.

## Persistence

SQLite uses foreign keys, WAL mode, full synchronization and secure deletion. Schema version 5 adds jail assignments. App configuration version 11 normalizes the active Booster/member/bot role model. The audit table uses a chained HMAC so missing or changed entries can be detected.

## Dashboard

The dashboard uses browser-native ES modules and no frontend framework. Express serves `dist/dashboard`.

- `dashboard/app.js` — state, API workflows and page rendering
- `dashboard/config.js` — navigation and human-readable metadata
- `dashboard/icons.js` — local SVG icon catalogue
- `dashboard/styles.css` — Obsidian Aurora design system

Generated HTML escapes untrusted values. The CSP only permits same-origin scripts and styles.
