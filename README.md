# Liy System

Liy System is a self-hosted Discord operations bot with a built-in OAuth dashboard. It runs as one Node.js process, stores state in SQLite and is intended for one Discord server per installation.

The project combines moderation, tickets, security controls, managed Discord content, Auto Role, a custom slash-command builder and a structure-safe server access setup for a compact server layout.

## Highlights

- Discord OAuth2 dashboard with live guild membership and role verification
- Server access setup with preview, fingerprint and explicit confirmation
- Separate handling for the managed Liy System app role and the manual `bot` role
- Automatic detection of Discord's managed Server Booster role
- Automatic `member` role assignment without a verification gate
- `/jail`, `/unjail` and owner-only `/setup-status`
- Member-specific jail isolation with role and overwrite restoration
- Custom slash commands with draft/publish separation
- Static, random, rule-based, message, embed and ephemeral responses
- Moderation commands, warnings and case history
- Ticket panels, private ticket channels and integrity-checked transcripts
- Anti-spam, anti-raid and destructive-action containment
- Managed welcome, rules, repository, status and release content
- Audit trail, encrypted backups and SQLite integrity checks
- Helmet, CSP, CSRF protection, strict Zod validation and rate limits

Custom commands use a declarative response model. They cannot run JavaScript, shell commands or arbitrary HTTP requests.

## Requirements

- Node.js 22.13 or newer
- A Discord application and bot
- One Discord server
- A public HTTPS URL when the dashboard is accessed remotely

Enable the **Server Members Intent** and **Message Content Intent** in the Discord Developer Portal.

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

## Discord preparation

1. Create a Discord application and bot.
2. Enable Server Members Intent and Message Content Intent.
3. Add the exact dashboard callback URL ending in `/auth/callback`.
4. Invite the bot with the `bot` and `applications.commands` scopes.
5. Create or select the manual roles `liy`, `mods`, `devs`, `bot`, `member` and `jailed`.
6. Keep `liy` above the managed Liy System app role; keep every role the bot manages below it.
7. Copy the application, server and required role IDs into `.env`.
8. Create the categories/channels listed in [PERMISSIONS.md](PERMISSIONS.md), or use one of the documented aliases.

A custom Premium role is not needed. The dashboard detects Discord's managed Server Booster role automatically.

## First run

After signing in:

1. Open **Role access** and map `liy`, `mods`, `devs`, `bot`, `member` and `jailed`.
2. Open **Server setup** and run **Scan server**.
3. Resolve missing required roles, hierarchy problems and the blocking bot permissions shown by the preview.
4. Type `APPLY PERMISSIONS` and apply the reviewed permission profile.
5. Confirm that Auto Role points to `member` and that the log/content routes were linked.
6. Run `/setup-status` in Discord for a read-only operational summary.
7. Test `/jail` and `/unjail` with a non-privileged test account before relying on automatic containment.

Server setup standardizes the mapped manual role permissions and updates channel/category overwrites on recognized existing resources. It does not create, rename, move or delete roles, categories or channels. The managed Liy System app role permissions remain a manual Discord setting.

## Development

```bash
npm run typecheck
npm run build
npm test
npm run verify:release
npm run smoke
```

Or run the complete local gate:

```bash
npm run check
```

The repository includes TypeScript source and generated `dist` files so managed hosts can start the application without installing TypeScript.

```text
src/server/       Express, Discord client, setup, auth, commands and persistence
src/shared/       Shared contracts, role model, validation and channel topology
dashboard/        Browser-native dashboard modules and styles
dist/             Generated deployment files
scripts/          Build, diagnostics, release and backup tools
tests/            Runtime and release-integrity tests
docs/             Configuration, deployment, architecture and migration notes
```

## Security

Never commit `.env`, SQLite files, backups, tokens, secrets, server IDs or role IDs. Read [SECURITY.md](SECURITY.md) before exposing the dashboard to the internet.

## Contributing

Bug reports and focused pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## License

Liy System is available under the [MIT License](LICENSE).

## Community

Need help, want to report a bug, or follow development updates?

[Join the Liy Discord server](https://discord.gg/AQUjVubbBS)
