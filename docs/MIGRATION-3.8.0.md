# Migrating to 3.8.0

Version 3.8.0 removes automatic Discord server-structure management.

## What is removed

- Server setup dashboard page
- server-setup API endpoint
- automatic category and channel creation
- automatic permission-overwrite reconciliation
- content auto-publishing tied to setup
- `settings.structure` dashboard capability

## What is preserved

- Existing Discord roles, channels and permission overwrites
- Stored guild settings and command data
- Published custom commands
- Tickets, warnings, moderation cases and audit history
- Encrypted backup compatibility

## After upgrading

1. Keep your existing `.env` and `data/` directory.
2. Start the bot and sign in to the dashboard.
3. Review Role access.
4. Select the desired channels on Welcome, Server content, Tickets, Security and other feature pages.
5. Save drafts and publish managed messages explicitly.
6. Test one custom command and one protected dashboard write.

No manual SQLite migration is required. Unknown legacy JSON properties are ignored during normalization.
