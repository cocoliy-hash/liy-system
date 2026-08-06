# Liy System

Liy System is a self-hosted Discord operations bot with a built-in web dashboard. It is designed for one Discord server per installation and keeps its data in SQLite.

The project includes moderation commands, role-aware dashboard access, automatic server setup, tickets, security controls, managed embeds and a custom slash-command builder.

## Features

- Discord OAuth2 dashboard with live guild and role verification
- Custom slash commands with draft and publish states
- Static, random and rule-based command responses
- Role and channel restrictions for custom commands
- Moderation commands, warnings and case history
- Ticket panels, private ticket channels and transcripts
- Configurable welcome messages, Auto Role and bot presence
- Server foundation setup with channel permission reconciliation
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

From the project directory:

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
5. Create or select four roles for Owner, Manager, Developer and Quarantine.
6. Put the bot role above every role it needs to assign or manage. The configured Owner role may remain above the bot.
7. Copy the server, role and application IDs into `.env`.

The bot does not require the Discord Administrator permission. Server setup needs Manage Channels, Manage Roles and View Audit Log. Individual moderation features require their corresponding Discord permissions.

## First run

After signing in:

1. Open **Role access** and verify the required mappings.
2. Open **Server setup** and review the planned foundation.
3. Apply the foundation only after checking the generated channels and permission model.
4. Configure logs, welcome messages, tickets and security settings.
5. Create custom commands as drafts, then publish them when they are ready.

The foundation is opinionated but not destructive. Existing matching resources are adopted, missing resources are created and unrelated channels are left alone.

## Development

```bash
npm run typecheck
npm run build
npm test
npm run smoke
```

The repository contains both TypeScript source and generated `dist` files. The generated files are committed intentionally so Pterodactyl-style hosts can start the bot without a local TypeScript installation. Run `npm run build` after changing server or dashboard code and include the updated `dist` output in the same pull request.

Project layout:

```text
src/server/       Express, Discord client, auth, commands and persistence
src/shared/       Shared types, role model, validation and foundation data
dashboard/        Browser dashboard without a frontend framework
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
