# Changelog

This file records public releases. Older internal builds were not maintained as public releases, so the public history starts with 3.7.0.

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
