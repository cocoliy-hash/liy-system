export type AccessLevel =
  | "owner"
  | "manager"
  | "developer"
  | "admin"
  | "head_moderator"
  | "moderator"
  | "trial_moderator"
  | "ticket_support"
  | "staff"
  | "helper";
export type GuildAccess = AccessLevel[];
export type GuildRoleKey =
  | "owner"
  | "manager"
  | "developer"
  | "admin"
  | "headModerator"
  | "moderator"
  | "trialModerator"
  | "ticketSupport"
  | "staff"
  | "helper"
  | "quarantine"
  | "member"
  | "serviceBot"
  | "media"
  | "booster"
  | "premium"
  | "hosted"
  | "vanity"
  | "tag";

export type GuildRoleAssignments = Record<GuildRoleKey, string>;

export type Capability =
  | "dashboard.view"
  | "tickets.read"
  | "tickets.respond"
  | "tickets.close"
  | "tickets.configure"
  | "moderation.read"
  | "moderation.warn"
  | "moderation.timeout"
  | "moderation.clear"
  | "moderation.kick"
  | "moderation.ban"
  | "moderation.channels"
  | "moderation.jail"
  | "incidents.read"
  | "incidents.resolve"
  | "logs.read"
  | "logs.configure"
  | "audit.read"
  | "settings.guild"
  | "settings.cleanup"
  | "settings.setup"
  | "settings.roles"
  | "settings.security"
  | "settings.bot"
  | "settings.autorole"
  | "settings.appearance"
  | "settings.rules"
  | "embeds.manage"
  | "commands.manage"
  | "system.backup";

export type BotStatus = "online" | "idle" | "dnd" | "invisible";
export type ActivityType = "Playing" | "Watching" | "Listening" | "Competing" | "Streaming";
export type TicketButtonStyle = "primary" | "secondary" | "success" | "danger";
export type TicketStatus = "creating" | "open" | "closed" | "deleted" | "failed";
export type IncidentSeverity = "low" | "medium" | "high" | "critical";
export type IncidentStatus = "open" | "resolved";
export type ModerationAction = "warn" | "timeout" | "kick" | "ban" | "unban" | "clear" | "lock" | "unlock" | "slowmode" | "jail" | "unjail";
export type WelcomeStyle = "text" | "embed";

export interface WelcomeSettings {
  enabled: boolean;
  channelId: string;
  message: string;
  style: WelcomeStyle;
  embedTitle: string;
  embedDescription: string;
  embedColor: string;
  thumbnailUrl: string;
  imageUrl: string;
  footerText: string;
  deleteAfterSeconds: 5;
}

export interface AutoRoleSettings {
  enabled: boolean;
  roleId: string;
  delaySeconds: number;
}

export interface AppearanceSettings {
  dashboardName: string;
  embedAuthor: string;
  embedAuthorIconUrl: string;
  embedFooter: string;
  embedFooterIconUrl: string;
  primaryColor: string;
  successColor: string;
  warningColor: string;
  dangerColor: string;
  neutralColor: string;
}

export interface TicketSettings {
  enabled: boolean;
  panelChannelId: string;
  categoryId: string;
  reportProfileCategoryId: string;
  archiveCategoryId: string;
  logChannelId: string;
  panelMessageId?: string;
  panelMessageChannelId?: string;
  panelTitle: string;
  panelDescription: string;
  panelAccent: string;
  panelAuthor: string;
  privacyTitle: string;
  privacyDescription: string;
  buttonLabel: string;
  buttonEmoji: string;
  buttonStyle: TicketButtonStyle;
  openingTitle: string;
  openingDescription: string;
  footerText: string;
  supportLabel: string;
  supportDescription: string;
  supportEmoji: string;
  reportLabel: string;
  reportDescription: string;
  reportEmoji: string;
  pingStaff: boolean;
}

export interface CustomEmbedField {
  name: string;
  value: string;
  inline: boolean;
}

export interface CustomEmbedLinkButton {
  label: string;
  url: string;
  emoji: string;
}

export interface CustomEmbedMessage {
  channelId: string;
  content: string;
  title: string;
  url: string;
  description: string;
  color: string;
  authorName: string;
  authorUrl: string;
  authorIconUrl: string;
  thumbnailUrl: string;
  imageUrl: string;
  footerText: string;
  footerIconUrl: string;
  timestamp: boolean;
  fields: CustomEmbedField[];
  buttons: CustomEmbedLinkButton[];
}


export type CustomCommandResponseMode = "static" | "random" | "rules";
export type CustomCommandSyncState = "local" | "pending" | "synced" | "failed";

export interface CustomCommandEmbed {
  title: string;
  description: string;
  color: string;
  authorName: string;
  authorIconUrl: string;
  thumbnailUrl: string;
  imageUrl: string;
  footerText: string;
  footerIconUrl: string;
  timestamp: boolean;
  fields: CustomEmbedField[];
}

export interface CustomCommandReply {
  content: string;
  ephemeral: boolean;
  embed: CustomCommandEmbed | null;
}

export interface CustomCommandRule {
  roleKeys: GuildRoleKey[];
  channelIds: string[];
  reply: CustomCommandReply;
}

export interface CustomCommandAccess {
  everyone: boolean;
  roleKeys: GuildRoleKey[];
  channelIds: string[];
}

export interface CustomCommandInput {
  name: string;
  description: string;
  enabled: boolean;
  responseMode: CustomCommandResponseMode;
  response: CustomCommandReply;
  variants: CustomCommandReply[];
  rules: CustomCommandRule[];
  fallback: CustomCommandReply;
  access: CustomCommandAccess;
}

export interface CustomCommand extends CustomCommandInput {
  id: string;
  guildId: string;
  discordCommandId?: string;
  published: boolean;
  syncState: CustomCommandSyncState;
  syncError?: string;
  revision: number;
  invocationCount: number;
  createdAt: string;
  updatedAt: string;
  lastSyncedAt?: string;
  lastInvokedAt?: string;
}

export type ServerContentKey = "welcome" | "commands" | "news" | "changelog" | "repo" | "status";

export interface ServerContentMessage {
  key: ServerContentKey;
  enabled: boolean;
  channelId: string;
  messageId?: string;
  messageChannelId?: string;
  title: string;
  description: string;
  color: string;
  footerText: string;
  thumbnailUrl: string;
  imageUrl: string;
  timestamp: boolean;
}

export interface ServerContentSettings {
  messages: ServerContentMessage[];
}

export interface RulesSettings {
  enabled: boolean;
  channelId: string;
  panelMessageId?: string;
  panelMessageChannelId?: string;
  panelTitle: string;
  panelDescription: string;
  panelColor: string;
  panelImageUrl: string;
  buttonLabel: string;
  buttonEmoji: string;
  buttonStyle: TicketButtonStyle;
  rulesTitle: string;
  rulesDescription: string;
  rulesColor: string;
  rulesThumbnailUrl: string;
  rulesImageUrl: string;
  rulesFooter: string;
}

export interface LoggingSettings {
  channelId: string;
  joinChannelId: string;
  leaveChannelId: string;
  moderationChannelId: string;
  ticketChannelId: string;
  antiNukeChannelId: string;
  antiRaidChannelId: string;
  jailChannelId: string;
  memberEvents: boolean;
  moderationEvents: boolean;
  ticketEvents: boolean;
  securityEvents: boolean;
}

export interface SecuritySettings {
  enabled: boolean;
  alertChannelId: string;
  antiSpamEnabled: boolean;
  spamMessageLimit: number;
  spamWindowSeconds: number;
  repeatedMessageLimit: number;
  mentionLimit: number;
  timeoutMinutes: number;
  antiRaidEnabled: boolean;
  raidJoinLimit: number;
  raidWindowSeconds: number;
  minimumAccountAgeHours: number;
  quarantineMinutes: number;
  dangerousFiles: boolean;
  blockServerInvites: boolean;
}

export interface GuildSettings {
  id: string;
  label: string;
  kind: "main" | "tickets";
  ownerRoleId: string;
  staffRoleId: string;
  roles: GuildRoleAssignments;
  autoRole: AutoRoleSettings;
  appearance: AppearanceSettings;
  rulesPanel: RulesSettings;
  welcome: WelcomeSettings;
  tickets: TicketSettings;
  logging: LoggingSettings;
  security: SecuritySettings;
  serverContent: ServerContentSettings;
}

export interface PresenceActivity {
  type: ActivityType;
  text: string;
  streamUrl: string;
}

export interface PresenceSettings {
  status: BotStatus;
  rotationEnabled: boolean;
  intervalSeconds: number;
  activities: PresenceActivity[];
}

export interface AppConfig {
  version: 11;
  presence: PresenceSettings;
  guilds: GuildSettings[];
}

export interface TicketRecord {
  id: string;
  guildId: string;
  channelId: string;
  creatorId: string;
  creatorName: string;
  status: TicketStatus;
  createdAt: string;
  claimedAt?: string;
  claimedBy?: string;
  closedAt?: string;
  closedBy?: string;
  failureReason?: string;
}

export interface TranscriptRecord {
  id: string;
  ticketId: string;
  guildId: string;
  createdAt: string;
  messageCount: number;
  byteCount: number;
  sha256: string;
}

export interface WarningRecord {
  id: string;
  guildId: string;
  memberId: string;
  moderatorId: string;
  reason: string;
  createdAt: string;
}

export interface ModerationCase {
  id: string;
  caseNumber: number;
  guildId: string;
  action: ModerationAction;
  targetId?: string;
  targetName?: string;
  moderatorId: string;
  moderatorName: string;
  reason: string;
  durationSeconds?: number;
  createdAt: string;
}

export interface SecurityIncident {
  id: string;
  guildId: string;
  type: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  actorId?: string;
  targetId?: string;
  detail: string;
  actionTaken: string;
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

export interface AppState {
  version: 3;
  tickets: TicketRecord[];
  warnings: WarningRecord[];
  moderationCases: ModerationCase[];
  incidents: SecurityIncident[];
}

export interface AuditEntry {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  guildId?: string;
  action: string;
  result: "success" | "denied" | "failed";
  detail?: string;
  requestId?: string;
}

export interface ChannelOption {
  id: string;
  name: string;
  type: "text" | "category" | "forum" | "voice";
  parentName?: string;
}

export interface RoleOption {
  id: string;
  name: string;
  position: number;
  color: string;
  managed: boolean;
  belowBot: boolean;
  managedKind?: "bot" | "booster" | "integration";
  currentBot?: boolean;
}

export interface GuildSummary {
  id: string;
  label: string;
  iconUrl?: string;
  memberCount: number;
  access: AccessLevel;
  botPresent: boolean;
}

export interface ArchivedCleanupTarget {
  id: string;
  name: string;
  kind: "category" | "channel";
  parentId?: string;
  parentName?: string;
  matchedBy: "archived-name" | "archived-parent";
}

export interface ArchivedCleanupPreview {
  confirmation: "DELETE ARCHIVED";
  fingerprint: string;
  targetCount: number;
  categoryCount: number;
  channelCount: number;
  targets: ArchivedCleanupTarget[];
  protectedActiveTicketIds: string[];
  protectedTicketArchiveIds: string[];
}

export interface ArchivedCleanupResult {
  deleted: ArchivedCleanupTarget[];
  failed: Array<{ target: ArchivedCleanupTarget; error: string }>;
  protectedActiveTicketIds: string[];
  protectedTicketArchiveIds: string[];
}

export type ServerSetupResourceState = "ready" | "missing" | "type-mismatch";
export type ServerSetupRoleState = "ready" | "missing" | "hierarchy";

export interface ServerSetupResourcePreview {
  key: string;
  label: string;
  expectedName: string;
  kind: "category" | "text" | "announcement" | "forum" | "voice";
  parentKey?: string;
  id?: string;
  actualName?: string;
  parentName?: string;
  state: ServerSetupResourceState;
}

export interface ServerSetupRolePreview {
  key: "owner" | "manager" | "developer" | "member" | "quarantine" | "serviceBot" | "appBot" | "booster";
  label: string;
  id?: string;
  name?: string;
  state: ServerSetupRoleState;
  source: "mapped" | "discord-managed";
  note?: string;
}

export interface ServerSetupPreview {
  confirmation: "APPLY PERMISSIONS";
  fingerprint: string;
  canApply: boolean;
  plannedResources: number;
  readyResources: number;
  missingResources: number;
  resources: ServerSetupResourcePreview[];
  roles: ServerSetupRolePreview[];
  missingBotPermissions: string[];
  blockingBotPermissions: string[];
  warnings: string[];
}

export interface ServerSetupResult {
  updated: Array<{ id: string; name: string; key: string }>;
  skipped: Array<{ key: string; name: string; reason: string }>;
  failed: Array<{ key: string; name: string; error: string }>;
  configured: string[];
  warnings: string[];
}

export interface JailAssignment {
  guildId: string;
  memberId: string;
  removedRoleIds: string[];
  overwriteSnapshots: Record<string, { allow: string; deny: string } | null>;
  actorId: string;
  reason: string;
  jailedAt: string;
}

export interface SessionUser {
  id: string;
  username: string;
  avatarUrl?: string;
}

export interface SystemHealth {
  databaseOk: boolean;
  auditChainOk: boolean;
  databaseSizeBytes: number;
  lastBackupAt?: string;
}

export interface DashboardPayload {
  user: SessionUser;
  csrfToken: string;
  demoMode: boolean;
  capabilities: Capability[];
  bot: {
    online: boolean;
    ping: number | null;
    uptimeSeconds: number;
    presence: PresenceSettings;
  };
  health: SystemHealth;
  guilds: GuildSummary[];
  selectedGuild: GuildSettings;
  channels: ChannelOption[];
  roles: RoleOption[];
  tickets: TicketRecord[];
  moderationCases: ModerationCase[];
  incidents: SecurityIncident[];
  audit: AuditEntry[];
  metrics: {
    openTickets: number;
    actionsToday: number;
    warnings: number;
    openIncidents: number;
    casesToday: number;
    securityScore: number;
  };
}
