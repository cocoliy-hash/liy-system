# Configuration

Copy `.env.example` to `.env`. On a managed host, enter the same values in its environment/secret editor.

## Discord application

| Variable | Required | Description |
|---|---:|---|
| `DISCORD_TOKEN` | yes | Bot token from the Discord Developer Portal |
| `DISCORD_CLIENT_ID` | yes | Discord application ID |
| `DISCORD_CLIENT_SECRET` | yes | OAuth2 client secret |
| `DISCORD_REDIRECT_URI` | yes | Exact callback URL ending in `/auth/callback` |

Enable Server Members Intent and Message Content Intent for production use.

## Dashboard

| Variable | Default | Description |
|---|---|---|
| `DASHBOARD_HOST` | `127.0.0.1` | Express bind address |
| `DASHBOARD_PORT` | `8787` | Local HTTP port |
| `DASHBOARD_ORIGIN` | local URL | Exact public/local origin without a trailing slash |
| `COOKIE_SECURE` | `false` | Set to `true` behind remote HTTPS |
| `ALLOW_REMOTE_DASHBOARD` | `false` | Allows a public HTTPS origin while Express binds locally |

For a remote dashboard, use HTTPS and set both `COOKIE_SECURE=true` and `ALLOW_REMOTE_DASHBOARD=true`.

## Cryptographic keys

| Variable | Required | Description |
|---|---:|---|
| `SESSION_SECRET` | yes | 32-byte hex value for sessions and OAuth state |
| `DATA_ENCRYPTION_KEY` | yes | Different 32-byte hex value for audit chaining and backups |

Generate each separately:

```bash
openssl rand -hex 32
```

## ngrok

| Variable | Required | Description |
|---|---:|---|
| `NGROK_AUTHTOKEN` | no | ngrok account token |
| `NGROK_DOMAIN` | no | Reserved domain without `https://` |

Both must be set together. Only one active tunnel may claim a reserved domain at a time.

## Guild and active role model

| Variable | Required | Discord role |
|---|---:|---|
| `GUILD_ID` | yes | Target server |
| `GUILD_LABEL` | no | Fallback label before live guild data is available |
| `OWNER_ROLE_ID` | yes | `liy` |
| `MANAGER_ROLE_ID` | yes | `mods` |
| `DEVELOPER_ROLE_ID` | yes | `devs` |
| `SERVICE_BOT_ROLE_ID` | yes | manual `bot` role |
| `MEMBER_ROLE_ID` | yes | Auto Role target `member` |
| `QUARANTINE_ROLE_ID` | yes | `jailed` |
| `BOOSTER_ROLE_ID` | no | Usually left empty; Server setup detects Discord's managed Server Booster role |

The managed Liy System app role is detected from the bot integration and is not configured by ID. The manual `bot` role is separate and is used for controlled access by other service bots.

A custom `premium` role is not part of the active model. Older installations may still contain legacy role slots internally; version 3.9 migrates legacy custom-command references from `premium` to `booster`.

Optional/legacy IDs remain accepted for upgrade compatibility, but they are not needed for a new installation.

## Demo mode

Set `DEMO_MODE=true` to run generated dashboard data without a Discord connection. Demo mode is for UI development and smoke tests only.
