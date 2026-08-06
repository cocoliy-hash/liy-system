# Validation rules

Server-side Zod schemas are authoritative. Browser validation exists only to provide immediate feedback.

## General rules

- API request objects are strict and reject unknown keys.
- Discord IDs must be 17 to 20 decimal digits.
- External URLs must use HTTPS.
- `@everyone` and `@here` are rejected in managed content.
- Discord embed field counts and total character limits are enforced.
- State-changing requests require a valid session, capability and CSRF token.

## Custom slash commands

- Names use 1–32 lowercase ASCII letters, numbers, hyphens or underscores.
- Built-in command names are reserved.
- Descriptions use 1–100 characters.
- Each guild may store up to 50 custom commands.
- Message content is limited to 2,000 characters.
- A command may contain up to 10 random variants and 10 response rules.
- Role keys must exist in the shared role model.
- Channel IDs must be Discord snowflakes.
- Supported variables are `{user}`, `{mention}`, `{server}`, `{channel}` and `{memberCount}`.
- Unknown variables and mass mentions are rejected.
- Updates require the current revision number.

## Server setup

- Preview is read-only and identifies existing roles/channels only.
- Apply accepts exactly `APPLY PERMISSIONS` plus the current 64-character SHA-256 fingerprint.
- Only Owner capability may scan/apply through the dashboard.
- Required manual roles are `liy`, `mods`, `devs`, `bot`, `member` and `jailed`.
- Server Booster and the Liy System app role are detected from Discord-managed roles.
- Missing resources are skipped; setup never creates roles or channels.

## Jail

- `/jail` and `/unjail` require `moderation.jail`.
- Normal moderation hierarchy and bot-role hierarchy checks apply.
- Jail assignments persist removed roles and previous member-specific overwrites.

## Release checks

Run the full local check before publishing a release:

```bash
npm run check
```

This performs type checking, rebuilds generated output, runs the Node test suite and starts a demo-mode smoke test against the health and readiness endpoints.
