# Changelog

This file records released changes. Older internal builds were not maintained as public releases, so the public history starts with 3.7.0.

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
