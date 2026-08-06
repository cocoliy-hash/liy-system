# Discord permission profile

Liy System 3.9.0 can apply the permission profile below from **Dashboard → Server setup**. The setup is deliberately structure-safe: it recognizes existing resources, standardizes the mapped manual role permissions, updates channel/category overwrites and links known destinations. It does not create, rename, move or delete Discord roles or channels.

## Required role order

```text
liy
Liy System managed app role
mods
devs
bot
member
jailed
@everyone
```

- `liy` is the owner role and stays above the bot.
- Discord creates the managed Liy System app role. It is not the same as the manual `bot` role.
- `bot` is a manual role for other service bots and has limited channel access only.
- `member` is assigned automatically after the join security check.
- Discord's managed **Server Booster** role is detected automatically. A custom `premium` role is not required.
- `jailed` is the containment role. Member-specific denies prevent a Booster or another retained managed role from reopening normal channels.

Only the owner role should have Discord's `Administrator` permission. Liy System itself should receive the native permissions required by enabled features, including Manage Roles and Manage Channels for setup, Auto Role and jail isolation.

## Base role permissions applied by setup

The setup writes an exact, conservative base profile to roles below the bot:

- `mods` — normal member communication plus audit-log view, kick, ban, timeout, nickname/message/thread management and voice moderation
- `devs` — normal member communication/voice permissions; technical management stays limited to the `dev` and `#help` overwrites
- `member` — normal text, embed/file, application-command and voice permissions, but no global `View Channels`
- `bot` — no global permissions; only the controlled channel overwrites listed below
- `jailed` — no global permissions

The setup never edits `liy`, Discord Server Booster or the managed Liy System app role. Grant the bot application's native operational permissions manually in Discord.

## Recognized server structure

The scanner accepts the primary names and the aliases documented in `src/shared/topology.ts`.

```text
start
├── #welc
└── #rules

liy
├── #news
├── #chlog
├── #repo
└── #status

dev
├── #cfg
└── #test

hub
├── #chat
├── #cmds
├── #help       forum
└── 🔊 vc

boost
└── #p-chat

ops
├── #mod-only
├── #mod-log
├── #sec-log
└── #bot-log

jail
└── #jailed
```

## Category and channel access

`R` means read-only, `RW` means normal text/voice access, `M` means moderation/management access and `—` means hidden.

| Area | @everyone | member | mods | devs | bot | Server Booster | jailed | Liy System |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `start` | R | R | R | R | R | inherited | R | M |
| `liy` | — | R | `#news` RW, rest R | RW except `#status` R | `#status` RW, rest R | inherited | — | M |
| `dev` | — | — | — | M | `#test` RW | — | — | M |
| `hub` | — | RW | M | RW | RW | inherited through `member` | — | M |
| `boost` | — | — | M | — | — | RW | — | M |
| `ops` | — | — | `#mod-only` M, logs R | `#sec-log` and `#bot-log` R | `#bot-log` RW | — | — | M |
| `jail` | — | — | M | — | — | — | RW | M |

### Special channel behaviour

- `#welc` and `#rules` are read-only for members.
- `#status`, `#mod-log`, `#sec-log` and `#bot-log` are bot feeds; readers do not receive message-management rights.
- `#help` is expected to be a Forum channel. Members can open and reply to posts; mods and devs can manage support threads.
- `#cmds` allows application commands but does not need public/private thread creation.
- `vc` grants normal voice access to members and movement/mute controls to mods.
- `#p-chat` is unlocked by Discord's managed Server Booster role. Boosters still need the automatic `member` role for the normal `hub` area.
- `#jailed` allows plain text only for contained members. Attachments, embeds, reactions, threads, application commands and voice access are denied.

## What the setup button links

After a successful permission run, Liy System also connects recognized resources to its configuration:

- Auto Role → `member`
- welcome destination → `#welc`
- rules panel → `#rules`
- managed content → `#welc`, `#cmds`, `#news`, `#chlog`, `#repo`, `#status`
- general/member logs → `#bot-log`
- moderation and jail logs → `#mod-log`
- anti-raid, anti-nuke and security alerts → `#sec-log`

The scan skips missing or type-mismatched resources and shows them in the dashboard. It never creates replacements.

## Jail behaviour

`/jail` stores the member's removable role IDs and existing member-specific overwrites, removes access roles, adds `jailed` and applies member-specific channel isolation. Discord-managed roles such as Server Booster are not removed.

`/unjail` removes the isolation overwrites, restores the saved roles where possible, restores `member` and removes `jailed`.

## Dashboard capabilities

- `settings.setup` is owner-only.
- `moderation.jail` is available to configured moderation roles.
- `commands.manage` is available to owner, manager and developer access levels.
- `bot`, `member`, `jailed` and Server Booster never grant dashboard access.
