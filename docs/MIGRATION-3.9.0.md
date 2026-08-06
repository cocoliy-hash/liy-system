# Migrating to 3.9.0

Version 3.9.0 introduces a structure-safe Server setup tailored to the active Liy server model.

## Before upgrading

1. Back up `.env` and `data/`.
2. Confirm the current v3.8.0 build passes `npm run check`.
3. Ensure the bot's managed application role is above `mods`, `devs`, `bot`, `member` and `jailed`.
4. Keep the `liy` owner role above the bot.

## Role changes

The active role model is:

```text
liy
Liy System managed app role
mods
devs
bot
member
jailed
```

Discord's managed Server Booster role replaces the deleted custom Premium role. Leave `BOOSTER_ROLE_ID` empty unless you have a specific migration reason; the setup scan normally detects it.

The manual `bot` role is required and is not the bot's managed application role.

## Configuration migration

On startup:

- configuration version advances to 11
- the legacy `premium` slot is cleared
- custom-command access/rule keys named `premium` are normalized to `booster` when read
- SQLite schema version 5 creates the jail-assignment table

No manual SQL migration is required.

## Applying permissions

1. Start v3.9.0 and sign in as an Owner.
2. Open **Role access** and save the six manual role mappings.
3. Open **Server setup** and run **Scan server**.
4. Resolve required role, hierarchy and blocking permission issues.
5. Review every recognized/missing resource.
6. Type `APPLY PERMISSIONS` and apply.
7. Confirm Auto Role, log routes and managed content destinations.
8. Run `/setup-status` in Discord.

The setup does not create or delete resources. Missing channels/categories are skipped.

## Jail test

Use a disposable test account with `member` and, if available, Server Booster:

1. Run `/jail member:<test> reason:Permission test`.
2. Confirm only `start` and `jail/#jailed` remain accessible.
3. Run `/unjail member:<test>`.
4. Confirm `member`, previous editable roles and previous overwrites return.

Do not test jail on the server owner, a bot account or an equal/higher staff role.
