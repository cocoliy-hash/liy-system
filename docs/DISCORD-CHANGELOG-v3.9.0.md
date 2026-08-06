# ⚙️ LIY SYSTEM — v3.9.0
## server access profile

> A focused permissions and moderation update built around the actual Liy server layout — without rebuilding the server behind your back.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## 🧭 server setup

- added an owner-only **server setup** workspace
- scans existing roles, categories and channels before changing anything
- applies the reviewed base-role and channel/category permission profile
- requires a fresh scan and the exact phrase `APPLY PERMISSIONS`
- links auto role, logs, security alerts and managed content automatically
- never creates, renames, moves or deletes server resources

## 🧩 role model

- keeps `liy`, `mods`, `devs`, `bot`, `member` and `jailed` as the manual roles
- detects the managed **Liy System** app role separately
- detects Discord's managed **Server Booster** role automatically
- replaces the deleted custom Premium role with native Booster access
- keeps the manual `bot` role limited and separate from the real bot integration

## 🔒 jail system

- added `/jail`
- added `/unjail`
- added persistent role and channel-overwrite restoration
- applies member-specific isolation across the server
- keeps managed roles such as Server Booster without allowing them to bypass jail
- records jail and release actions as moderation cases

## 🛡️ protection

- raid containment can now use the same jail isolation path
- destructive-action bursts can remove operational access and isolate the actor
- `/unjail` now uses normal moderation hierarchy checks
- the setup endpoint is owner-only, CSRF-protected and rate-limited

## 🔎 owner tools

- added `/setup-status`
- reports missing resources, required role issues, Booster detection and bot permission blockers
- distinguishes blocking permissions from recommended operational permissions

## 📦 migration

> no manual SQL migration is required  
> existing roles and channels are not deleted  
> legacy custom-command `premium` access is migrated to `booster`

```diff
+ TypeScript source updated
+ Dashboard setup flow added
+ SQLite schema 5
+ App config version 11
+ Structure-safe release checks
```

**version:** `v3.9.0`  •  **status:** stable after local/CI validation
