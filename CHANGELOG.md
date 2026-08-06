# Changelog

## 3.10.1 — 2026-08-06

- Fixed Server Setup falsely reporting a connection timeout while Discord permissions were still being applied.
- Reduced setup API calls by applying each channel permission matrix in one bulk request.
- Added a dedicated two-minute dashboard timeout for the reviewed Server Setup action.
- Preserved unrelated channel and member overwrites during permission setup.

## 3.10.0 — 2026-08-06

- Rebuilt the dashboard visual system around a strict black-and-white palette.
- Removed purple gradients, colored glows and decorative background effects.
- Reduced page-header height and overall vertical spacing.
- Fixed the custom command studio width so the editor no longer starts after a large empty area.
- Tightened side navigation, panels, forms and action bars for better information density.
- Improved responsive behavior for narrower desktop and mobile layouts.

This file records public releases. Older internal builds were not maintained as public releases, so the public history starts with 3.7.0.

## 3.9.0 — 2026-08-06

### Added

- Owner-only **Server setup** page with a read-only scan, signed preview fingerprint and explicit `APPLY PERMISSIONS` confirmation
- Base-role and channel permission profiles for the compact `start`, `liy`, `dev`, `hub`, `boost`, `ops` and `jail` structure
- Separate detection and handling for the managed Liy System app role and the manual `bot` role
- Automatic detection of Discord's managed Server Booster role; no custom Premium role is required
- Automatic linking of `member` Auto Role, log channels, security alerts, welcome/rules destinations and managed content channels
- `/jail`, `/unjail` and owner-only `/setup-status` slash commands
- Persistent jail assignments containing removed roles and member-specific overwrite snapshots
- Automatic jail isolation for qualifying raid joins and destructive-action bursts
- Release checks covering structure-safe setup, role separation and setup-free resource creation

### Changed

- Restored Server setup as a structure-safe access-profile workflow rather than a structure generator
- Updated the active role model to `liy`, `mods`, `devs`, `bot`, `member`, `jailed` plus Discord Server Booster
- Migrated legacy custom-command access rules from `premium` to `booster` when loaded
- Made `member` the default Auto Role target after a successful setup run
- Consolidated runtime routing around `#bot-log`, `#mod-log` and `#sec-log`
- Updated dashboard role mapping to show managed roles as detected, non-editable identities

### Security

- Setup never creates, renames, moves or deletes Discord roles, categories or channels
- Setup requires Owner capability, CSRF validation, a write limiter, a fresh preview fingerprint and an exact confirmation phrase
- Jail isolation uses member-specific overwrites so retained managed roles such as Server Booster cannot reopen normal channels
- `/unjail` applies the same moderation authority checks as other member-targeting commands
- The manual `bot` role never grants dashboard access or broad server-management rights

### Migration notes

- Database schema version 5 adds `jail_assignments` automatically.
- App configuration version 11 clears the deleted custom Premium mapping. Server Booster is detected independently from Discord.
- Existing roles and channels are not created or deleted. Create/rename the desired resources yourself, then run the dashboard scan.
- Review the detected managed Liy System app role and Server Booster role before applying permissions.

## 3.8.0 — 2026-08-06

### Added

- Obsidian Aurora dashboard design system with a local SVG icon set and no external frontend dependencies
- Multi-guild context selector for installations where the authenticated account can access more than one configured guild
- Keyboard command palette with arrow-key navigation and `Enter` selection
- Dedicated Maintenance workspace for explicit archived-resource review and deletion
- Last-refresh indicator, stronger empty states and clearer operational health summaries
- Browser-side request timeout and stale-request cancellation
- Unsaved-change protection when leaving the Custom Commands editor

### Changed

- Split static dashboard metadata and icons out of the main application module
- Reworked dashboard navigation into Workspace, Configuration, Content and Operations groups
- Made managed content publishing explicit; saving a draft never publishes it to Discord
- Improved responsive layouts, keyboard focus, reduced-motion behaviour and high-contrast rendering
- Reduced the dashboard bootstrap payload by removing server-structure reconciliation data
- Renamed the remaining internal channel-name catalogue to topology terminology
- Updated documentation around manual role and channel selection

### Removed

- Automatic server setup and channel/category creation
- Automatic permission-overwrite reconciliation
- The `settings.structure` capability and server-setup API endpoint
- Automatic content publishing tied to server setup
- The Server setup dashboard page

Existing Discord roles, channels and permission overwrites are not modified or deleted by this update.

### Fixed

- Corrected dashboard uptime rendering to use the server's `uptimeSeconds` field
- Prevented late dashboard responses from replacing data for a newly selected guild
- Replaced a misleading command-palette hint with functional keyboard selection
- Prevented unsaved command drafts from being discarded by hash navigation without confirmation
- Removed stale Foundation references from source, tests, generated files and public documentation

### Migration notes

- No manual SQLite migration is required.
- Existing Discord structure remains untouched.
- Configure channels directly on the feature pages after upgrading.
- Integrations that called the removed server-setup endpoint must stop using it.

## 3.7.0 — 2026-08-05

### Added

- Custom slash-command builder with local drafts and explicit publishing
- Static, random and rule-based responses
- Message, embed and ephemeral responses
- Role and channel access rules for custom commands
- Individual Discord create, update and delete operations
- Published response snapshots and startup reconciliation
- Revision checks for concurrent dashboard edits
- Command usage counters and synchronization diagnostics
- `commands.manage` capability
- SQLite schema version 4

### Changed

- Built-in and custom commands now share one command registry
- Discord synchronization no longer uses destructive bulk overwrite
- Published commands keep their live response until a new draft is published
- Dashboard command management now uses a dedicated responsive workspace
- API validation errors include field paths for inline dashboard feedback

### Fixed

- Drafts are no longer published during startup reconciliation
- Failed Discord synchronization no longer discards local changes
- Duplicate command creation is avoided during reconciliation
- Stale dashboard tabs cannot silently overwrite newer command revisions
- Dashboard color controls no longer depend on CSP-incompatible inline styles
