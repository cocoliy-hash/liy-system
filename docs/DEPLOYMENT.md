# Deployment

## Local development

```bash
npm install
cp .env.example .env
npm run doctor
npm start
```

The dashboard listens on `127.0.0.1:8787` by default.

## Reverse proxy

Keep `DASHBOARD_HOST=127.0.0.1` and proxy the local port through Caddy, nginx, Traefik or another trusted HTTPS reverse proxy.

Example environment values:

```env
DASHBOARD_HOST=127.0.0.1
DASHBOARD_PORT=8787
DASHBOARD_ORIGIN=https://bot.example.com
DISCORD_REDIRECT_URI=https://bot.example.com/auth/callback
COOKIE_SECURE=true
ALLOW_REMOTE_DASHBOARD=true
```

Forward the original `Host` header and terminate TLS at the proxy. Do not expose the local Express port directly to the internet.

## ngrok

Liy System can start an ngrok tunnel itself:

```env
DASHBOARD_HOST=127.0.0.1
DASHBOARD_PORT=8787
DASHBOARD_ORIGIN=https://your-reserved-domain.ngrok-free.app
DISCORD_REDIRECT_URI=https://your-reserved-domain.ngrok-free.app/auth/callback
COOKIE_SECURE=true
ALLOW_REMOTE_DASHBOARD=true
NGROK_AUTHTOKEN=<ngrok-token>
NGROK_DOMAIN=your-reserved-domain.ngrok-free.app
```

Do not start a second tunnel with the same reserved domain. ngrok will reject the duplicate endpoint and the bot will stop during startup.

## Pterodactyl and similar hosts

The repository includes generated `dist` files. A typical startup configuration is:

```text
MAIN_FILE=src/index.js
```

Recommended update procedure:

1. Stop the server.
2. Back up `.env` and the `data` directory.
3. Replace the application files.
4. Delete `node_modules` when dependency versions changed.
5. Run `npm install`.
6. Run `npm run doctor` from the console when available.
7. Start the server and check `/healthz` and `/readyz` through the local proxy.

Do not overwrite `.env` or `data` during an update.

## Docker

A Docker image is not included yet. Contributions should preserve the current SQLite file ownership and keep the dashboard bound to localhost unless an internal container network is used.

## Backups

Encrypted backups are written under the runtime data directory. Store copies outside the application host. To decrypt a backup:

```bash
DATA_ENCRYPTION_KEY=<64-character-hex> npm run backup:decrypt -- path/to/backup.liydb output.sqlite
```

Keep the encryption key separate from the backup files.
