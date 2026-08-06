const ROLE_DEFS = [
  ["owner", "liy", "Server owner. Full dashboard, setup, security and backup control.", true],
  ["manager", "mods", "Moderation, jail controls, tickets and day-to-day operations.", true],
  ["developer", "devs", "Bot settings, custom commands, embeds and the private development workspace.", true],
  ["serviceBot", "bot", "Manual role for service bots. Used for controlled channel access only.", true],
  ["member", "member", "Automatic community access role assigned after the join security check.", true],
  ["quarantine", "jailed", "Containment role used by /jail and the security engine.", true],
  ["booster", "Server Booster", "Discord-managed booster role. Detected automatically by Server setup.", false],
];

const NAV = [
  ["overview", "home", "Overview", [], "Workspace"],
  ["commands", "command", "Custom commands", ["commands.manage"], "Workspace"],
  ["roles", "users", "Role access", ["settings.roles"], "Configuration"],
  ["setup", "wrench", "Server setup", ["settings.setup"], "Configuration"],
  ["autorole", "userPlus", "Auto role", ["settings.autorole"], "Configuration"],
  ["appearance", "palette", "Appearance & embeds", ["settings.appearance", "embeds.manage"], "Configuration"],
  ["welcome", "sparkles", "Welcome", ["settings.guild"], "Content"],
  ["content", "fileText", "Server content", ["settings.guild"], "Content"],
  ["tickets", "ticket", "Tickets", ["tickets.read"], "Content"],
  ["rules", "scroll", "Rules", ["settings.rules"], "Content"],
  ["moderation", "gavel", "Moderation & logs", ["moderation.read", "logs.read"], "Operations"],
  ["security", "shield", "Security", ["incidents.read", "settings.security"], "Operations"],
  ["activity", "radio", "Bot activity", ["settings.bot"], "Operations"],
  ["maintenance", "wrench", "Maintenance", ["settings.cleanup"], "Operations"],
  ["audit", "history", "Audit trail", ["audit.read"], "Operations"],
];

const PAGE_META = {
  overview: ["Workspace", "Operational overview", "home"],
  commands: ["Workspace", "Custom commands", "command"],
  roles: ["Configuration", "Role access", "users"],
  setup: ["Configuration", "Server setup", "wrench"],
  autorole: ["Configuration", "Auto role", "userPlus"],
  appearance: ["Configuration", "Appearance & embeds", "palette"],
  welcome: ["Content", "Welcome", "sparkles"],
  content: ["Content", "Server content", "fileText"],
  tickets: ["Content", "Tickets", "ticket"],
  rules: ["Content", "Rules", "scroll"],
  moderation: ["Operations", "Moderation & logs", "gavel"],
  security: ["Operations", "Security", "shield"],
  activity: ["Operations", "Bot activity", "radio"],
  maintenance: ["Operations", "Maintenance", "wrench"],
  audit: ["Operations", "Audit trail", "history"],
};

const CONTENT_META = {
  welcome: ["Welcome card", "#welc", "Permanent orientation message. The short join greeting remains separate."],
  commands: ["Command guide", "#cmds", "A clean overview of public and role-gated commands."],
  news: ["News introduction", "#news", "Sets expectations for official announcements without filling the channel."],
  changelog: ["Changelog format", "#chlog", "Provides a reusable structure for future releases."],
  repo: ["Repository card", "#repo", "Links members to the source code, releases and issue tracker."],
  status: ["Bot status", "#status", "A single feed for availability, maintenance and restarts."],
};

const COMMAND_ROLE_DEFS = [
  ["owner", "liy"], ["manager", "mods"], ["developer", "devs"],
  ["quarantine", "jailed"], ["booster", "Server Booster"], ["member", "member"],
];

export { ROLE_DEFS, NAV, PAGE_META, CONTENT_META, COMMAND_ROLE_DEFS };
