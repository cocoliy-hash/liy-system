# Liy System

Liy System is a self-hosted Discord operations bot with a built-in web control center. It runs as one Node.js process, stores state in SQLite and is intended for one Discord server per installation.

The project covers moderation, tickets, security controls, managed Discord content, role-aware dashboard access and a custom slash-command builder. It deliberately does **not** create or rewrite a server structure. Administrators choose the Discord roles and channels used by each feature.

## Features

- Discord OAuth2 dashboard with live guild membership and role verification
- Custom slash commands with separate draft and published revisions
- Static, random and rule-based command responses
- Message, embed and ephemeral responses
- Role and channel restrictions evaluated against live Discord state
- Moderation commands, warnings and case history
- Ticket panels, private ticket channels and transcripts
- Configurable welcome messages, Auto Role and bot presence
- Managed rules and channel information cards
- Explicit maintenance preview for archived resources
- Audit trail, encrypted backups and SQLite integrity checks
- Helmet, CSP, CSRF protection, strict Zod validation and rate limits

Custom commands use a declarative response model. They cannot run JavaScript, shell commands or arbitrary HTTP requests.

## Requirements

- Node.js 22.13 or newer
- A Discord application and bot
- One Discord server
- A public HTTPS URL when the dashboard is accessed remotely

The bot uses the Guild Members and Message Content privileged intents. Enable both in the Discord Developer Portal before starting a production instance.

## Quick start

```bash
npm install
cp .env.example .env
npm run doctor
npm start
```

Fill in `.env` before running `doctor`. The local dashboard defaults to:

```text
http://127.0.0.1:8787
```

For production deployment, read [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Environment variables are documented in [docs/CONFIGURATION.md](docs/CONFIGURATION.md).

## Discord setup

1. Create a Discord application and bot.
2. Enable **Server Members Intent** and **Message Content Intent**.
3. Add this redirect URI to the OAuth2 settings:

   ```text
   http://127.0.0.1:8787/auth/callback
   ```

   Replace it with your exact HTTPS dashboard origin in production.

4. Invite the bot with the `bot` and `applications.commands` scopes.
5. Create or select roles for Owner, Manager, Developer and Quarantine.
6. Put the bot role above every role it needs to assign or manage. The configured Owner role may remain above the bot.
7. Copy the application, server and role IDs into `.env`.
8. Create the channels you want to use, then select them in the relevant dashboard pages.

The bot does not require Discord's Administrator permission. Grant only the permissions used by the features you enable. Moderation actions, role assignment, ticket channels and message publishing each require their corresponding native Discord permissions.

## First run

After signing in:

1. Open **Role access** and verify the required role mappings.
2. Configure log, welcome, security and ticket channels on their respective pages.
3. Save managed server content, review the preview and publish it explicitly.
4. Create custom commands as drafts and publish them when ready.
5. Use **Maintenance** only for reviewed cleanup operations. It never creates channels, roles or permission overwrites.

Existing Discord structure is left untouched unless a specific feature performs an explicit, confirmed action.

## Development

```bash
npm run typecheck
npm run build
npm test
npm run smoke
```

Or run the full local gate:

```bash
npm run check
```

The repository contains both TypeScript source and generated `dist` files. Generated files are committed intentionally so Pterodactyl-style hosts can start the application without installing TypeScript. Run `npm run build` after changing server or dashboard code and commit the matching `dist` output.

Project layout:

```text
src/server/       Express, Discord client, auth, commands and persistence
src/shared/       Shared contracts, role model, validation and channel topology
dashboard/        Browser-native dashboard modules and styles
dist/             Generated deployment files
scripts/          Build, diagnostics, smoke test and backup tools
tests/            Runtime tests against the generated server build
docs/             Configuration, deployment and architecture notes
```

## Security

Do not commit `.env`, SQLite files, backups, tokens, secrets, server IDs or role IDs. Read [SECURITY.md](SECURITY.md) before exposing the dashboard to the internet.

## Contributing

Bug reports and focused pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## License

Liy System is available under the [MIT License](LICENSE).
