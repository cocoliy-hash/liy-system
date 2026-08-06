# Configuration

Liy System reads configuration from environment variables. Copy `.env.example` to `.env` for local use. On managed hosts, the same values may be entered in the host's secret or environment editor.

## Discord application

| Variable | Required | Description |
|---|---:|---|
| `DISCORD_TOKEN` | yes | Bot token from the Discord Developer Portal |
| `DISCORD_CLIENT_ID` | yes | Discord application ID |
| `DISCORD_CLIENT_SECRET` | yes | OAuth2 client secret |
| `DISCORD_REDIRECT_URI` | yes | Exact OAuth callback URL ending in `/auth/callback` |

The redirect URI must match the value configured in the Discord Developer Portal exactly.

## Dashboard

| Variable | Default | Description |
|---|---|---|
| `DASHBOARD_HOST` | `127.0.0.1` | Address used by Express |
| `DASHBOARD_PORT` | `8787` | Local HTTP port |
| `DASHBOARD_ORIGIN` | local dashboard URL | Exact public or local origin without a trailing slash |
| `COOKIE_SECURE` | `false` | Must be `true` for remote HTTPS access |
| `ALLOW_REMOTE_DASHBOARD` | `false` | Allows a public HTTPS origin while Express still binds locally |

For a remote dashboard, use an HTTPS origin and set both `COOKIE_SECURE=true` and `ALLOW_REMOTE_DASHBOARD=true`.

## Cryptographic keys

| Variable | Required | Description |
|---|---:|---|
| `SESSION_SECRET` | yes | 32-byte hex value used for session and OAuth state signing |
| `DATA_ENCRYPTION_KEY` | yes | Different 32-byte hex value used for audit chaining and encrypted backups |

Generate each value separately:

```bash
openssl rand -hex 32
```

Changing `SESSION_SECRET` signs users out. Changing `DATA_ENCRYPTION_KEY` prevents new code from decrypting backups created with the old key.

## ngrok

| Variable | Required | Description |
|---|---:|---|
| `NGROK_AUTHTOKEN` | no | ngrok account token |
| `NGROK_DOMAIN` | no | Reserved domain without `https://` |

Both variables must be set together. The dashboard origin must be `https://` followed by the same domain. Only one active tunnel may claim a reserved domain at a time.

## Guild and roles

| Variable | Required | Description |
|---|---:|---|
| `GUILD_ID` | yes | Discord server ID |
| `GUILD_LABEL` | no | Friendly label used before the live guild name is available |
| `OWNER_ROLE_ID` | yes | Full dashboard access |
| `MANAGER_ROLE_ID` | yes | Operational dashboard access |
| `DEVELOPER_ROLE_ID` | yes | Technical dashboard access |
| `QUARANTINE_ROLE_ID` | yes | Restricted role used by security controls |

Optional mappings:

- `ADMIN_ROLE_ID`
- `SERVICE_BOT_ROLE_ID`
- `MEDIA_ROLE_ID`
- `PREMIUM_ROLE_ID`
- `HOSTED_ROLE_ID`
- `VANITY_ROLE_ID`
- `TAG_ROLE_ID`
- `MEMBER_ROLE_ID`

Every configured role ID must be unique. Discord-managed roles, including application and Server Booster roles, cannot be used in the role matrix.

Legacy role variables remain accepted for upgrades from older installations but are not required for a new setup.

## Demo mode

Set `DEMO_MODE=true` to run the dashboard with generated data and no Discord connection. Demo mode is intended for local UI development and smoke tests, not production.
