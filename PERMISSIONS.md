# Discord permission matrix

The **Server setup** page applies this matrix to the default foundation. Matching resources are adopted, missing resources are created and unrelated channels are not removed. The configured Quarantine role is denied from every area except the quarantine channel.

## Access modes

| Access mode | Access | Behaviour |
|---|---|---|
| Public | Everyone, elevated roles and utility exceptions | Members can chat and use commands. Link and file permissions may be granted separately. |
| Read-only | Everyone reads; Manager, Developer, Admin and bot can write | Normal members cannot post, react, create threads or use commands. |
| Developer | Developer and Manager; Admin read-only | Private technical workspace. |
| Moderation | Manager and Admin; Developer read-only | Private operational coordination. |
| Premium | Premium, Manager and Admin | Private premium area. |
| Hosted | Hosted, Developer, Manager and Admin | Hosted-service area. |
| Logs / Security | Manager; Developer and Admin read-only | Bot writes and trusted roles review. |
| Quarantine | Quarantine, Manager and Admin; Developer read-only | Restricted communication only. |

## Default foundation

| Category / channel | Mode | Intended use |
|---|---|---|
| `#welc` | Read-only | Temporary join greeting and permanent welcome card |
| `#rules` | Read-only | Managed rules panel |
| `#staff-only` | Moderation | Internal operations |
| `dev / #testing` | Developer | Bot and integration testing |
| `updates / #news` | Read-only | Official announcements |
| `updates / #misc-updates` | Read-only | Smaller updates |
| `updates / #changelog` | Read-only | Product and system changes |
| `updates / #access` | Public | Access requests and related commands |
| `updates / #hosting` | Public | Hosting access and onboarding |
| `support / #reps` | Public | Community feedback |
| `support / #boosts` | Read-only | Booster information |
| `chill / #chat` | Public | Main conversation |
| `chill / #cmds` | Public | Command use and command guide |
| `chill / #vc` | Public | Voice chat |
| `premium / #chat` | Premium | Private premium chat |
| `hosted / #status` | Hosted | Service status |
| `hosted / #restarts` | Hosted | Maintenance and restart notices |
| `logs / #antinuke-logs` | Security | Destructive-action alerts |
| `logs / #antiraid-logs` | Security | Join-wave alerts |
| `logs / #jail-logs` | Logs | Containment actions |
| `logs / #modlogs` | Logs | Moderation cases |
| `logs / #logs` | Logs | General events |
| `jail / #jailed` | Quarantine | Restricted communication |

Older channel names from pre-public builds remain aliases so an existing installation can be adopted without duplicate categories.

## Dashboard capabilities

`commands.manage` is granted to Owner, Manager, Developer and Admin. It controls the Custom Commands API and command workspace. Command execution uses its own role-key and channel rules, checked against live Discord membership for every invocation.

Utility and membership roles never grant dashboard access.
