# Discord permission guide

Liy System does not create channels, roles or permission overwrites. The tables below are recommended access patterns for administrators who want a predictable layout. Configure Discord permissions manually, then select the relevant role and channel IDs in the dashboard.

The configured Quarantine role should be denied from normal member areas and allowed only in the quarantine channel. The bot role must remain above roles it assigns or removes.

## Recommended access modes

| Access mode | Suggested access | Behaviour |
|---|---|---|
| Public | Everyone, elevated roles and utility exceptions | Members can chat and use commands. Link and file permissions may be granted separately. |
| Read-only | Everyone reads; Manager, Developer, Admin and bot can write | Normal members cannot post, react, create threads or use commands. |
| Developer | Developer and Manager; Admin read-only | Private technical workspace. |
| Moderation | Manager and Admin; Developer read-only | Private operational coordination. |
| Premium | Premium, Manager and Admin | Private premium area. |
| Hosted | Hosted, Developer, Manager and Admin | Hosted-service area. |
| Logs / Security | Manager; Developer and Admin read-only | Bot writes and trusted roles review. |
| Quarantine | Quarantine, Manager and Admin; Developer read-only | Restricted communication only. |

## Example channel layout

This is an example, not a generated requirement. Rename or omit channels to suit your server and select the actual destination on each dashboard page.

| Category / channel | Suggested mode | Intended use |
|---|---|---|
| `#welcome` | Read-only | Join greeting and managed welcome card |
| `#rules` | Read-only | Managed rules panel |
| `#staff-only` | Moderation | Internal operations |
| `dev / #testing` | Developer | Bot and integration testing |
| `updates / #news` | Read-only | Official announcements |
| `updates / #changelog` | Read-only | Product and system changes |
| `support / #tickets` | Public | Ticket panel entry point |
| `community / #chat` | Public | Main conversation |
| `community / #commands` | Public | Command use and command guide |
| `premium / #chat` | Premium | Private premium chat |
| `hosted / #status` | Hosted | Service status |
| `logs / #security` | Logs / Security | Security alerts |
| `logs / #moderation` | Logs / Security | Moderation cases |
| `quarantine / #jailed` | Quarantine | Restricted communication |

## Dashboard capabilities

`commands.manage` is granted to Owner, Manager, Developer and Admin. It controls the Custom Commands API and command workspace. Command execution uses separate role-key and channel rules, checked against live Discord membership on every invocation.

`settings.cleanup` is limited to Owner. It controls destructive archived-resource cleanup and always requires a preview plus the exact confirmation phrase.

Utility and membership roles never grant dashboard access.
