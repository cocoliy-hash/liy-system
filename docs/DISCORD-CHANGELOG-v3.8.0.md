# ✦ LIY SYSTEM — v3.8.0
### Obsidian Aurora

> A focused control-center release: cleaner workflows, stronger safeguards and no automatic Discord structure changes.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## ◈ New control center

- Rebuilt the dashboard around the **Obsidian Aurora** design system
- Added a clearer navigation structure for workspace, configuration, content and operations
- Added a fast command palette with `⌘ K` / `Ctrl + K`
- Added keyboard navigation inside the palette
- Added live connection, database, audit and security summaries
- Added responsive desktop, tablet and mobile layouts
- Added a visible last-refresh state and clearer empty/error screens

## ◇ Safer workflows

- Added protection against losing unsaved Custom Command changes
- Added request timeouts and stale-request cancellation
- Added an Owner-only Maintenance workspace for reviewed cleanup tasks
- Managed Discord content now uses an explicit **Save draft → Publish** workflow
- Changing guild context now resets guild-specific editor state safely

## − Removed

- Removed automatic server setup
- Removed automatic channel and category creation
- Removed automatic permission-overwrite reconciliation
- Removed the Server setup dashboard page and API endpoint
- Removed automatic content publishing tied to setup

> **Nothing in your existing Discord server is deleted or rearranged by this update.** Roles and channels are now selected directly on the feature that uses them.

## ⚙ Engineering

- Split dashboard metadata and SVG icons into dedicated modules
- Reduced the dashboard bootstrap payload
- Replaced legacy Foundation terminology with a non-mutating channel topology catalogue
- Kept the frontend dependency-free and compatible with the existing strict CSP
- Updated public documentation, migration notes and generated deployment files

## ✓ Fixed

- Corrected uptime display on the overview page
- Prevented delayed requests from replacing data for the wrong guild
- Fixed misleading command-palette controls
- Prevented hash navigation from silently discarding command drafts
- Removed stale server-setup references from code and documentation

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

**Version:** `3.8.0`  •  **Status:** Stable  •  **Migration:** Automatic

> Keep your existing `.env` and `data/` directory when updating.
