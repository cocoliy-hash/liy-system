const ROLE_DEFS = [
  ["owner", "liy", "Owner role. Full dashboard, security, maintenance and backup control.", true],
  ["manager", "*", "Operations role and staff replacement. Full day-to-day control below the owner.", true],
  ["developer", "devs", "Technical dashboard access, bot activities, embeds, rules and development channels.", true],
  ["admin", "vain", "Optional community administration and moderation.", false],
  ["serviceBot", "bot", "Optional role for non-integration service bots. No dashboard access.", false],
  ["media", "media", "Media identity role. No dashboard or moderation access.", false],
  ["premium", "premium", "Unlocks the private premium category.", false],
  ["hosted", "hosted", "Unlocks hosted status and restart channels.", false],
  ["vanity", "vanity (links only)", "Utility role for members allowed to post links.", false],
  ["tag", "tag (files only)", "Utility role for members allowed to attach files.", false],
  ["quarantine", "Jailed", "Containment role. Sees only the jail area and staff replies.", true],
  ["member", "Member / Auto Role", "Optional regular member role. Never grants dashboard access.", false],
];

const NAV = [
  ["overview", "home", "Overview", [], "Workspace"],
  ["commands", "command", "Custom commands", ["commands.manage"], "Workspace"],
  ["roles", "users", "Role access", ["settings.roles"], "Configuration"],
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
  changelog: ["Changelog format", "#changelog", "Provides a reusable structure for future releases."],
  status: ["Service status", "#status", "A managed status card for hosted members."],
  restarts: ["Restart notices", "#restarts", "A managed maintenance and restart information card."],
};

const COMMAND_ROLE_DEFS = [
  ["owner", "Owner"], ["manager", "Manager"], ["developer", "Developer"], ["admin", "Admin"],
  ["quarantine", "Quarantine"], ["premium", "Premium"], ["hosted", "Hosted"],
  ["vanity", "Vanity"], ["tag", "Tag"], ["member", "Member"],
];

export { ROLE_DEFS, NAV, PAGE_META, CONTENT_META, COMMAND_ROLE_DEFS };
