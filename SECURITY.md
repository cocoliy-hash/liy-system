# Security policy

## Supported version

Security fixes are applied to the latest release.

## Reporting a vulnerability

Use GitHub private vulnerability reporting when it is enabled for the repository. Do not publish exploit details, credentials, private Discord data or database contents in a public issue.

Include:

- affected version or commit
- affected route, command or component
- reproduction steps with secrets removed
- expected and observed behaviour
- practical impact
- suggested mitigation, when available

For an urgent report when private reporting is unavailable, open a public issue containing only a request for a private contact channel. Do not include the vulnerability details there.

## Deployment model

The dashboard binds to `127.0.0.1` by default. Remote access requires an exact HTTPS origin, a matching OAuth callback and secure cookies. Put the dashboard behind a trusted reverse proxy or use the optional ngrok integration.

Protected dashboard requests use:

- server-side sessions
- live Discord membership and role checks
- session-bound CSRF tokens
- host and origin validation
- capability checks
- global, authentication and write rate limits
- strict Zod schemas
- Helmet and Content Security Policy headers

## Secrets

Keep these values outside the repository:

- `DISCORD_TOKEN`
- `DISCORD_CLIENT_SECRET`
- `SESSION_SECRET`
- `DATA_ENCRYPTION_KEY`
- `NGROK_AUTHTOKEN`

Generate `SESSION_SECRET` and `DATA_ENCRYPTION_KEY` as two different 32-byte random values:

```bash
openssl rand -hex 32
```

If a secret is exposed, stop the process and rotate it immediately. Review Discord and application audit logs before restoring service. Keep an old data-encryption key only as long as it is required to decrypt retained backups.

## Stored data

- SQLite uses WAL mode, foreign keys, full synchronization and integrity checks.
- Audit entries form an HMAC chain.
- Backups use AES-256-GCM.
- Ticket transcripts include SHA-256 checksums.
- Browser session identifiers are hashed before storage.

No security control makes a bot immune to a compromised host or Discord account. Keep the host updated and grant the bot only the permissions it needs.
