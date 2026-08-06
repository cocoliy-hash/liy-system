import { createCipheriv, createHmac, randomBytes, randomUUID } from "node:crypto";
import { chmod, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { SqliteDatabase } from "./sqlite.js";
import type {
  AppConfig,
  AppState,
  AppearanceSettings,
  AuditEntry,
  AutoRoleSettings,
  CustomCommand,
  CustomCommandInput,
  GuildAccess,
  GuildRoleAssignments,
  GuildRoleKey,
  GuildSettings,
  JailAssignment,
  LoggingSettings,
  ModerationCase,
  RulesSettings,
  ServerContentMessage,
  ServerContentSettings,
  SecurityIncident,
  SecuritySettings,
  SessionUser,
  SystemHealth,
  TicketRecord,
  TicketSettings,
  TranscriptRecord,
  WarningRecord,
  WelcomeSettings,
} from "../shared/types.js";
import { EMPTY_ROLE_ASSIGNMENTS } from "../shared/roles.js";
import { runtime } from "./config.js";

const DATA_DIR = path.resolve(process.cwd(), "data");
const DATABASE_PATH = path.join(DATA_DIR, "liy-system.sqlite");
const LEGACY_CONFIG_PATH = path.join(DATA_DIR, "config.json");
const LEGACY_STATE_PATH = path.join(DATA_DIR, "state.json");
const LEGACY_AUDIT_PATH = path.join(DATA_DIR, "audit.jsonl");
const ZERO_HASH = "0".repeat(64);

interface StoredSession {
  sessionHash: string;
  user: SessionUser;
  access: Record<string, GuildAccess>;
  createdAt: number;
  lastSeenAt: number;
  expiresAt: number;
}

interface TicketRow {
  id: string;
  guild_id: string;
  channel_id: string;
  creator_id: string;
  creator_name: string;
  status: TicketRecord["status"];
  created_at: string;
  claimed_at: string | null;
  claimed_by: string | null;
  closed_at: string | null;
  closed_by: string | null;
  failure_reason: string | null;
}

interface WarningRow {
  id: string;
  guild_id: string;
  member_id: string;
  moderator_id: string;
  reason: string;
  created_at: string;
}

interface TranscriptRow {
  id: string;
  ticket_id: string;
  guild_id: string;
  created_at: string;
  message_count: number;
  byte_count: number;
  sha256: string;
}

interface CaseRow {
  id: string;
  case_number: number;
  guild_id: string;
  action: ModerationCase["action"];
  target_id: string | null;
  target_name: string | null;
  moderator_id: string;
  moderator_name: string;
  reason: string;
  duration_seconds: number | null;
  created_at: string;
}

interface IncidentRow {
  id: string;
  guild_id: string;
  type: string;
  severity: SecurityIncident["severity"];
  status: SecurityIncident["status"];
  actor_id: string | null;
  target_id: string | null;
  detail: string;
  action_taken: string;
  created_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
}

interface JailAssignmentRow {
  guild_id: string;
  member_id: string;
  removed_role_ids_json: string;
  overwrite_snapshots_json: string;
  actor_id: string;
  reason: string;
  jailed_at: string;
}

interface CustomCommandRow {
  id: string;
  guild_id: string;
  name: string;
  description: string;
  enabled: number;
  response_mode: CustomCommand["responseMode"];
  response_json: string;
  variants_json: string;
  rules_json: string;
  fallback_json: string;
  access_json: string;
  discord_command_id: string | null;
  published: number;
  published_payload_json: string | null;
  sync_state: CustomCommand["syncState"];
  sync_error: string | null;
  revision: number;
  invocation_count: number;
  created_at: string;
  updated_at: string;
  last_synced_at: string | null;
  last_invoked_at: string | null;
}

interface AuditRow {
  id: string;
  at: string;
  actor_id: string;
  actor_name: string;
  guild_id: string | null;
  action: string;
  result: AuditEntry["result"];
  detail: string | null;
  request_id: string | null;
  previous_hash: string;
  entry_hash: string;
}

const demoChannel = (suffix: string) => `10000000000000${suffix.padStart(4, "0")}`;

function defaultGuild(
  id: string,
  label: string,
  ownerRoleId: string,
  staffRoleId: string,
  configuredRoles: Partial<GuildRoleAssignments> = {},
): GuildSettings {
  const demo = runtime.demoMode;
  const serverLabel = label || "My Discord Server";
  const logChannelId = demo ? demoChannel("0111") : "";
  const roles: GuildRoleAssignments = {
    ...EMPTY_ROLE_ASSIGNMENTS,
    ...configuredRoles,
    owner: configuredRoles.owner || ownerRoleId,
    staff: configuredRoles.staff || staffRoleId,
  };
  return {
    id,
    label,
    kind: "main",
    ownerRoleId,
    staffRoleId,
    roles,
    autoRole: {
      enabled: Boolean(roles.member),
      roleId: roles.member,
      delaySeconds: 2,
    },
    appearance: {
      dashboardName: "Liy System",
      embedAuthor: "Liy System",
      embedAuthorIconUrl: "",
      embedFooter: `Liy System · ${serverLabel}`,
      embedFooterIconUrl: "",
      primaryColor: "#8B5CF6",
      successColor: "#22C55E",
      warningColor: "#F59E0B",
      dangerColor: "#EF4444",
      neutralColor: "#58616F",
    },
    rulesPanel: {
      enabled: true,
      channelId: demo ? demoChannel("0101") : "",
      panelTitle: "Server Rules",
      panelDescription: `A short, clear standard for everyone in ${serverLabel}.`,
      panelColor: "#8B5CF6",
      panelImageUrl: "",
      buttonLabel: "View rules",
      buttonEmoji: "📘",
      buttonStyle: "secondary",
      rulesTitle: `${serverLabel} · Rules`,
      rulesDescription: "**1 · Respect people**\nNo harassment, hate speech, threats or targeted provocation.\n\n**2 · Keep it safe**\nNo scams, malware, phishing, doxxing or illegal content.\n\n**3 · No spam or disruption**\nAvoid flooding, excessive pings, unsolicited ads and raid behaviour.\n\n**4 · Use channels properly**\nFollow channel topics and reasonable staff instructions.\n\n**5 · Protect privacy**\nDo not share private messages, credentials or personal information without permission.\n\n**6 · Follow Discord rules**\nDiscord Terms and Community Guidelines always apply. Moderation depends on context and severity.",
      rulesColor: "#8B5CF6",
      rulesThumbnailUrl: "",
      rulesImageUrl: "",
      rulesFooter: "Respect the space · Protect each other · Use common sense",
    },
    welcome: {
      enabled: demo,
      channelId: demo ? demoChannel("0100") : "",
      message: "hi {mention}",
      style: "text",
      embedTitle: "Welcome to {server}",
      embedDescription: "Welcome {mention}. You are member **#{memberCount}**.",
      embedColor: "#8B5CF6",
      thumbnailUrl: "",
      imageUrl: "",
      footerText: "Liy System",
      deleteAfterSeconds: 5,
    },
    tickets: {
      enabled: false,
      panelChannelId: "",
      categoryId: "",
      reportProfileCategoryId: "",
      archiveCategoryId: "",
      logChannelId: "",
      panelTitle: "How can we help?",
      panelDescription: "Choose the request type below to open a private conversation with our team.",
      panelAccent: "#8B5CF6",
      panelAuthor: "Liy Support",
      privacyTitle: "Private by design",
      privacyDescription: "Only you and the support team can see your ticket.",
      buttonLabel: "Select a ticket type",
      buttonEmoji: "🎫",
      buttonStyle: "primary",
      openingTitle: "Your support request",
      openingDescription: "Tell us what happened and include the details we need. A team member will respond here.",
      footerText: "One active ticket per member · Private and logged",
      supportLabel: "Support",
      supportDescription: "General questions or technical assistance.",
      supportEmoji: "🎫",
      reportLabel: "Report Profile",
      reportDescription: "Report a profile or user privately.",
      reportEmoji: "🛡️",
      pingStaff: true,
    },
    logging: {
      channelId: demo ? demoChannel("0129") : logChannelId,
      joinChannelId: demo ? demoChannel("0129") : "",
      leaveChannelId: demo ? demoChannel("0129") : "",
      moderationChannelId: demo ? demoChannel("0128") : "",
      ticketChannelId: demo ? demoChannel("0129") : "",
      antiNukeChannelId: demo ? demoChannel("0125") : "",
      antiRaidChannelId: demo ? demoChannel("0126") : "",
      jailChannelId: demo ? demoChannel("0127") : "",
      memberEvents: true,
      moderationEvents: true,
      ticketEvents: false,
      securityEvents: true,
    },
    security: {
      enabled: demo || Boolean(logChannelId),
      alertChannelId: demo ? demoChannel("0125") : "",
      antiSpamEnabled: true,
      spamMessageLimit: 7,
      spamWindowSeconds: 8,
      repeatedMessageLimit: 3,
      mentionLimit: 6,
      timeoutMinutes: 10,
      antiRaidEnabled: true,
      raidJoinLimit: 8,
      raidWindowSeconds: 12,
      minimumAccountAgeHours: 24,
      quarantineMinutes: 30,
      dangerousFiles: true,
      blockServerInvites: false,
    },
    serverContent: {
      messages: [
        {
          key: "welcome",
          enabled: true,
          channelId: demo ? demoChannel("0100") : "",
          title: `Welcome to ${serverLabel}`,
          description: "Glad to have you here.\n\nRead `#rules`, use `#chat` for conversation, `#cmds` for bot commands and `#help` for support. Releases are posted in `#chlog`.\n\nKeep it respectful, stay safe and enjoy the server.",
          color: "#8B5CF6",
          footerText: "Liy System · Welcome",
          thumbnailUrl: "",
          imageUrl: "",
          timestamp: false,
        },
        {
          key: "commands",
          enabled: true,
          channelId: demo ? demoChannel("0114") : "",
          title: "Bot Commands",
          description: "**General**\n`/help` — show commands available to you\n`/server` — show a compact server overview\n\n**Moderation**\n`/clear` · `/timeout` · `/warn` · `/warnings` · `/kick` · `/ban` · `/unban` · `/jail` · `/unjail` · `/lock` · `/unlock` · `/slowmode`\n\nOnly members with the required Discord role can use moderation commands.",
          color: "#8B5CF6",
          footerText: "Commands are permission-aware",
          thumbnailUrl: "",
          imageUrl: "",
          timestamp: false,
        },
        {
          key: "news",
          enabled: true,
          channelId: demo ? demoChannel("0104") : "",
          title: "News & Announcements",
          description: "Major announcements, releases and important community updates will be posted here. Follow the channel to stay informed without unnecessary noise.",
          color: "#8B5CF6",
          footerText: "Official updates only",
          thumbnailUrl: "",
          imageUrl: "",
          timestamp: false,
        },
        {
          key: "changelog",
          enabled: true,
          channelId: demo ? demoChannel("0106") : "",
          title: "Changelog",
          description: "This channel tracks meaningful changes to the bot, dashboard and hosted services.\n\n**Format**\n• Added — new features\n• Changed — improvements and adjustments\n• Fixed — resolved issues",
          color: "#8B5CF6",
          footerText: "Clear changes, no filler",
          thumbnailUrl: "",
          imageUrl: "",
          timestamp: false,
        },
        {
          key: "status",
          enabled: true,
          channelId: demo ? demoChannel("0118") : "",
          title: "Liy System Status",
          description: "Bot availability, planned maintenance and restart notices are posted here.\n\n**Operational** — the bot and dashboard are available.\n**Degraded** — some functions may be delayed.\n**Maintenance** — planned work is in progress.",
          color: "#22C55E",
          footerText: "Managed through Liy System",
          thumbnailUrl: "",
          imageUrl: "",
          timestamp: true,
        },
        {
          key: "repo",
          enabled: true,
          channelId: demo ? demoChannel("0107") : "",
          title: "Liy System on GitHub",
          description: "Source code, releases and technical documentation are published in this channel. Use GitHub issues for reproducible bugs and feature requests.",
          color: "#22D3EE",
          footerText: "Open source · Self-hosted",
          thumbnailUrl: "",
          imageUrl: "",
          timestamp: false,
        },
      ],
    },
  };
}

function initialConfig(): AppConfig {
  return {
    version: 11,
    presence: {
      status: "dnd",
      rotationEnabled: true,
      intervalSeconds: 45,
      activities: [
        { type: "Watching", text: `over ${runtime.guild.label}`, streamUrl: "" },
        { type: "Listening", text: "to the community", streamUrl: "" },
        { type: "Playing", text: "/help", streamUrl: "" },
      ],
    },
    guilds: [
      defaultGuild(runtime.guild.id, runtime.guild.label, runtime.guild.ownerRoleId, runtime.guild.staffRoleId, runtime.guild.roles),
    ].filter((guild) => Boolean(guild.id)),
  };
}

function normalizeConfig(raw: unknown): AppConfig {
  const defaults = initialConfig();
  if (!raw || typeof raw !== "object") return defaults;
  const candidate = raw as Partial<AppConfig> & { guilds?: Array<Partial<GuildSettings>> };
  const guilds = defaults.guilds.map((fallback) => {
    const existing = candidate.guilds?.find((guild) => guild.id === fallback.id) ?? candidate.guilds?.find((guild) => guild.kind === "main") ?? candidate.guilds?.[0];
    if (!existing) return fallback;
    const existingRoles = (existing.roles && typeof existing.roles === "object" ? existing.roles : {}) as Partial<GuildRoleAssignments>;
    const roles: GuildRoleAssignments = {
      ...fallback.roles,
      ...existingRoles,
      booster: existingRoles.booster || fallback.roles.booster,
      premium: "",
      owner: existingRoles.owner || existing.ownerRoleId || fallback.roles.owner,
      staff: existingRoles.staff || existing.staffRoleId || fallback.roles.staff,
    };
    return {
      ...fallback,
      ...existing,
      id: fallback.id,
      label: fallback.label,
      kind: fallback.kind,
      ownerRoleId: roles.owner,
      staffRoleId: roles.staff,
      roles,
      autoRole: { ...fallback.autoRole, ...(existing.autoRole ?? {}) },
      appearance: { ...fallback.appearance, ...(existing.appearance ?? {}) },
      rulesPanel: { ...fallback.rulesPanel, ...(existing.rulesPanel ?? {}) },
      welcome: { ...fallback.welcome, ...(existing.welcome ?? {}), deleteAfterSeconds: 5 },
      tickets: { ...fallback.tickets, ...(existing.tickets ?? {}) },
      logging: { ...fallback.logging, ...(existing.logging ?? {}) },
      security: { ...fallback.security, ...(existing.security ?? {}) },
      serverContent: normalizeServerContent(existing.serverContent, fallback.serverContent),
    } satisfies GuildSettings;
  });
  const legacyPresence = candidate.presence as Partial<AppConfig["presence"]> & { activityType?: string; activityText?: string } | undefined;
  const presence = legacyPresence?.activities?.length
    ? { ...defaults.presence, ...legacyPresence, activities: legacyPresence.activities }
    : {
        ...defaults.presence,
        status: legacyPresence?.status ?? defaults.presence.status,
        activities: legacyPresence?.activityText
          ? [{ type: (legacyPresence.activityType as AppConfig["presence"]["activities"][number]["type"]) || "Playing", text: legacyPresence.activityText, streamUrl: "" }]
          : defaults.presence.activities,
      };
  return {
    version: 11,
    presence,
    guilds,
  };
}

function normalizeServerContent(raw: unknown, fallback: ServerContentSettings): ServerContentSettings {
  if (!raw || typeof raw !== "object") return structuredClone(fallback);
  const candidate = raw as Partial<ServerContentSettings>;
  const incoming = Array.isArray(candidate.messages) ? candidate.messages : [];
  return {
    messages: fallback.messages.map((defaultMessage) => {
      const existing = incoming.find((message) => message?.key === defaultMessage.key) as Partial<ServerContentMessage> | undefined;
      return { ...defaultMessage, ...(existing ?? {}), key: defaultMessage.key };
    }),
  };
}

function ticketFromRow(row: TicketRow): TicketRecord {
  return {
    id: row.id,
    guildId: row.guild_id,
    channelId: row.channel_id,
    creatorId: row.creator_id,
    creatorName: row.creator_name,
    status: row.status,
    createdAt: row.created_at,
    claimedAt: row.claimed_at ?? undefined,
    claimedBy: row.claimed_by ?? undefined,
    closedAt: row.closed_at ?? undefined,
    closedBy: row.closed_by ?? undefined,
    failureReason: row.failure_reason ?? undefined,
  };
}

function warningFromRow(row: WarningRow): WarningRecord {
  return { id: row.id, guildId: row.guild_id, memberId: row.member_id, moderatorId: row.moderator_id, reason: row.reason, createdAt: row.created_at };
}

function caseFromRow(row: CaseRow): ModerationCase {
  return {
    id: row.id,
    caseNumber: row.case_number,
    guildId: row.guild_id,
    action: row.action,
    targetId: row.target_id ?? undefined,
    targetName: row.target_name ?? undefined,
    moderatorId: row.moderator_id,
    moderatorName: row.moderator_name,
    reason: row.reason,
    durationSeconds: row.duration_seconds ?? undefined,
    createdAt: row.created_at,
  };
}

function incidentFromRow(row: IncidentRow): SecurityIncident {
  return {
    id: row.id,
    guildId: row.guild_id,
    type: row.type,
    severity: row.severity,
    status: row.status,
    actorId: row.actor_id ?? undefined,
    targetId: row.target_id ?? undefined,
    detail: row.detail,
    actionTaken: row.action_taken,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at ?? undefined,
    resolvedBy: row.resolved_by ?? undefined,
  };
}

function auditFromRow(row: AuditRow): AuditEntry {
  return {
    id: row.id,
    at: row.at,
    actorId: row.actor_id,
    actorName: row.actor_name,
    guildId: row.guild_id ?? undefined,
    action: row.action,
    result: row.result,
    detail: row.detail ?? undefined,
    requestId: row.request_id ?? undefined,
  };
}

export class CommandRevisionConflictError extends Error {
  constructor() {
    super("This command was changed in another session.");
    this.name = "CommandRevisionConflictError";
  }
}

function migrateCommandRoleKeys(keys: GuildRoleKey[]): GuildRoleKey[] {
  return [...new Set(keys.map((key) => key === "premium" ? "booster" : key))];
}

function migrateCustomCommandInput(input: CustomCommandInput): CustomCommandInput {
  return {
    ...input,
    access: { ...input.access, roleKeys: migrateCommandRoleKeys(input.access.roleKeys) },
    rules: input.rules.map((rule) => ({ ...rule, roleKeys: migrateCommandRoleKeys(rule.roleKeys) })),
  };
}

function customCommandFromRow(row: CustomCommandRow): CustomCommand {
  const migrated = migrateCustomCommandInput({
    name: row.name,
    description: row.description,
    enabled: Boolean(row.enabled),
    responseMode: row.response_mode,
    response: JSON.parse(row.response_json) as CustomCommand["response"],
    variants: JSON.parse(row.variants_json) as CustomCommand["variants"],
    rules: JSON.parse(row.rules_json) as CustomCommand["rules"],
    fallback: JSON.parse(row.fallback_json) as CustomCommand["fallback"],
    access: JSON.parse(row.access_json) as CustomCommand["access"],
  });
  return {
    id: row.id,
    guildId: row.guild_id,
    ...migrated,
    discordCommandId: row.discord_command_id ?? undefined,
    published: Boolean(row.published),
    syncState: row.sync_state,
    syncError: row.sync_error ?? undefined,
    revision: row.revision,
    invocationCount: row.invocation_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastSyncedAt: row.last_synced_at ?? undefined,
    lastInvokedAt: row.last_invoked_at ?? undefined,
  };
}

function customCommandInput(command: CustomCommand): CustomCommandInput {
  return {
    name: command.name,
    description: command.description,
    enabled: command.enabled,
    responseMode: command.responseMode,
    response: command.response,
    variants: command.variants,
    rules: command.rules,
    fallback: command.fallback,
    access: command.access,
  };
}

function customCommandFromPublishedSnapshot(row: CustomCommandRow): CustomCommand | undefined {
  if (!row.published || !row.published_payload_json) return undefined;
  try {
    const publishedInput = migrateCustomCommandInput(JSON.parse(row.published_payload_json) as CustomCommandInput);
    return { ...customCommandFromRow(row), ...publishedInput, published: true };
  } catch {
    return undefined;
  }
}

export class Store {
  private db!: SqliteDatabase;
  private config: AppConfig = initialConfig();
  private auditChainOk = true;

  constructor(private readonly databasePath = DATABASE_PATH) {}

  async init(): Promise<void> {
    if (this.databasePath !== ":memory:") {
      await mkdir(path.dirname(this.databasePath), { recursive: true, mode: 0o700 });
      await chmod(path.dirname(this.databasePath), 0o700);
    }
    this.db = new SqliteDatabase(this.databasePath, { timeout: 5_000 });
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("synchronous = FULL");
    this.db.pragma("foreign_keys = ON");
    this.db.pragma("busy_timeout = 5000");
    this.db.pragma("secure_delete = ON");
    this.db.pragma("trusted_schema = OFF");
    this.migrate();
    await this.loadConfig();
    if (this.databasePath === DATABASE_PATH) await this.importLegacyData();
    this.auditChainOk = this.verifyAuditChain();
    if (this.databasePath !== ":memory:") await chmod(this.databasePath, 0o600).catch(() => undefined);
    this.pruneExpiredAuth();
  }

  close(): void {
    if (this.db?.open) this.db.close();
  }

  getConfig(): AppConfig {
    return structuredClone(this.config);
  }

  getState(): AppState {
    return {
      version: 3,
      tickets: this.tickets(undefined, 500),
      warnings: this.warnings(undefined, 1_000),
      moderationCases: this.moderationCases(undefined, 500),
      incidents: this.incidents(undefined, 500),
    };
  }

  getGuild(guildId: string): GuildSettings | undefined {
    const guild = this.config.guilds.find((entry) => entry.id === guildId);
    return guild ? structuredClone(guild) : undefined;
  }

  getJailAssignment(guildId: string, memberId: string): JailAssignment | undefined {
    const row = this.db.prepare("SELECT * FROM jail_assignments WHERE guild_id = ? AND member_id = ?").get(guildId, memberId) as unknown as JailAssignmentRow | undefined;
    if (!row) return undefined;
    return {
      guildId: row.guild_id,
      memberId: row.member_id,
      removedRoleIds: JSON.parse(row.removed_role_ids_json) as string[],
      overwriteSnapshots: JSON.parse(row.overwrite_snapshots_json) as JailAssignment["overwriteSnapshots"],
      actorId: row.actor_id,
      reason: row.reason,
      jailedAt: row.jailed_at,
    };
  }

  saveJailAssignment(assignment: JailAssignment): void {
    this.db.prepare(`
      INSERT INTO jail_assignments (
        guild_id, member_id, removed_role_ids_json, overwrite_snapshots_json, actor_id, reason, jailed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(guild_id, member_id) DO UPDATE SET
        removed_role_ids_json = excluded.removed_role_ids_json,
        overwrite_snapshots_json = excluded.overwrite_snapshots_json,
        actor_id = excluded.actor_id,
        reason = excluded.reason,
        jailed_at = excluded.jailed_at
    `).run(
      assignment.guildId,
      assignment.memberId,
      JSON.stringify(assignment.removedRoleIds),
      JSON.stringify(assignment.overwriteSnapshots),
      assignment.actorId,
      assignment.reason,
      assignment.jailedAt,
    );
  }

  deleteJailAssignment(guildId: string, memberId: string): void {
    this.db.prepare("DELETE FROM jail_assignments WHERE guild_id = ? AND member_id = ?").run(guildId, memberId);
  }

  async updateWelcome(guildId: string, patch: Omit<WelcomeSettings, "deleteAfterSeconds">): Promise<GuildSettings> {
    return this.updateGuild(guildId, (guild) => {
      guild.welcome = { ...patch, deleteAfterSeconds: 5 };
    });
  }

  async updateAutoRole(guildId: string, patch: AutoRoleSettings): Promise<GuildSettings> {
    return this.updateGuild(guildId, (guild) => {
      guild.autoRole = structuredClone(patch);
    });
  }

  async updateAppearance(guildId: string, patch: AppearanceSettings): Promise<GuildSettings> {
    return this.updateGuild(guildId, (guild) => {
      guild.appearance = structuredClone(patch);
    });
  }

  async updateRulesPanel(guildId: string, patch: Omit<RulesSettings, "panelMessageId" | "panelMessageChannelId">): Promise<GuildSettings> {
    return this.updateGuild(guildId, (guild) => {
      guild.rulesPanel = {
        ...patch,
        panelMessageId: guild.rulesPanel.panelMessageId,
        panelMessageChannelId: guild.rulesPanel.panelMessageChannelId,
      };
    });
  }

  async updateRulesPanelMessage(guildId: string, panelMessageId: string, panelMessageChannelId: string): Promise<void> {
    await this.updateGuild(guildId, (guild) => {
      guild.rulesPanel.panelMessageId = panelMessageId;
      guild.rulesPanel.panelMessageChannelId = panelMessageChannelId;
    });
  }

  async updateTickets(guildId: string, patch: Omit<TicketSettings, "panelMessageId" | "panelMessageChannelId">): Promise<GuildSettings> {
    return this.updateGuild(guildId, (guild) => {
      guild.tickets = {
        ...patch,
        panelMessageId: guild.tickets.panelMessageId,
        panelMessageChannelId: guild.tickets.panelMessageChannelId,
      };
    });
  }

  async updateTicketPanelMessage(guildId: string, panelMessageId: string, panelMessageChannelId: string): Promise<void> {
    await this.updateGuild(guildId, (guild) => {
      guild.tickets.panelMessageId = panelMessageId;
      guild.tickets.panelMessageChannelId = panelMessageChannelId;
    });
  }

  async updateLogging(guildId: string, patch: LoggingSettings): Promise<GuildSettings> {
    return this.updateGuild(guildId, (guild) => {
      guild.logging = patch;
    });
  }

  async updateSecurity(guildId: string, patch: SecuritySettings): Promise<GuildSettings> {
    return this.updateGuild(guildId, (guild) => {
      guild.security = patch;
    });
  }

  async updateServerContent(guildId: string, patch: ServerContentSettings): Promise<GuildSettings> {
    return this.updateGuild(guildId, (guild) => {
      const existingIds = new Map(guild.serverContent.messages.map((message) => [message.key, { messageId: message.messageId, messageChannelId: message.messageChannelId }]));
      guild.serverContent = {
        messages: patch.messages.map((message) => ({ ...message, ...existingIds.get(message.key) })),
      };
    });
  }

  async updateServerContentMessage(guildId: string, key: ServerContentMessage["key"], messageId: string, messageChannelId: string): Promise<void> {
    await this.updateGuild(guildId, (guild) => {
      const message = guild.serverContent.messages.find((entry) => entry.key === key);
      if (message) {
        message.messageId = messageId;
        message.messageChannelId = messageChannelId;
      }
    });
  }

  async updateRoles(guildId: string, roles: GuildRoleAssignments): Promise<GuildSettings> {
    return this.updateGuild(guildId, (guild) => {
      guild.roles = structuredClone(roles);
      guild.ownerRoleId = roles.owner;
      guild.staffRoleId = roles.staff;
    });
  }

  async updatePresence(presence: AppConfig["presence"]): Promise<AppConfig["presence"]> {
    this.config.presence = structuredClone(presence);
    this.persistConfig();
    return structuredClone(this.config.presence);
  }

  customCommands(guildId: string): CustomCommand[] {
    const rows = this.db.prepare("SELECT * FROM custom_commands WHERE guild_id = ? ORDER BY updated_at DESC, name ASC").all(guildId) as unknown as CustomCommandRow[];
    return rows.map(customCommandFromRow);
  }

  getCustomCommand(id: string, guildId?: string): CustomCommand | undefined {
    const row = guildId
      ? this.db.prepare("SELECT * FROM custom_commands WHERE id = ? AND guild_id = ?").get(id, guildId) as CustomCommandRow | undefined
      : this.db.prepare("SELECT * FROM custom_commands WHERE id = ?").get(id) as CustomCommandRow | undefined;
    return row ? customCommandFromRow(row) : undefined;
  }

  findCustomCommandByName(guildId: string, name: string): CustomCommand | undefined {
    const row = this.db.prepare("SELECT * FROM custom_commands WHERE guild_id = ? AND name = ? COLLATE NOCASE LIMIT 1").get(guildId, name) as CustomCommandRow | undefined;
    return row ? customCommandFromRow(row) : undefined;
  }

  getPublishedCustomCommand(id: string): CustomCommand | undefined {
    const row = this.db.prepare("SELECT * FROM custom_commands WHERE id = ? AND published = 1 LIMIT 1").get(id) as CustomCommandRow | undefined;
    return row ? customCommandFromPublishedSnapshot(row) : undefined;
  }

  findPublishedCustomCommandByName(guildId: string, name: string): CustomCommand | undefined {
    const rows = this.db.prepare("SELECT * FROM custom_commands WHERE guild_id = ? AND published = 1").all(guildId) as unknown as CustomCommandRow[];
    const normalized = name.toLowerCase();
    for (const row of rows) {
      const command = customCommandFromPublishedSnapshot(row);
      if (command?.name.toLowerCase() === normalized) return command;
    }
    return undefined;
  }

  createCustomCommand(guildId: string, input: CustomCommandInput): CustomCommand {
    if (!this.getGuild(guildId)) throw new Error("Unknown guild.");
    if (this.customCommands(guildId).length >= 50) throw new Error("This server already has the maximum of 50 custom commands.");
    if (this.findCustomCommandByName(guildId, input.name)) throw new Error("This command name is already in use.");
    const id = randomUUID();
    const now = new Date().toISOString();
    this.db.prepare(`INSERT INTO custom_commands (
      id, guild_id, name, description, enabled, response_mode, response_json, variants_json, rules_json, fallback_json, access_json,
      discord_command_id, published, published_payload_json, sync_state, sync_error, revision, invocation_count, created_at, updated_at, last_synced_at, last_invoked_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, NULL, 'local', NULL, 1, 0, ?, ?, NULL, NULL)`).run(
      id, guildId, input.name, input.description, input.enabled ? 1 : 0, input.responseMode, JSON.stringify(input.response),
      JSON.stringify(input.variants), JSON.stringify(input.rules), JSON.stringify(input.fallback), JSON.stringify(input.access), now, now,
    );
    return this.getCustomCommand(id, guildId)!;
  }

  updateCustomCommand(guildId: string, id: string, input: CustomCommandInput & { revision: number }): CustomCommand {
    const current = this.getCustomCommand(id, guildId);
    if (!current) throw new Error("Custom command not found.");
    if (current.revision !== input.revision) throw new CommandRevisionConflictError();
    const duplicate = this.findCustomCommandByName(guildId, input.name);
    if (duplicate && duplicate.id !== id) throw new Error("This command name is already in use.");
    const now = new Date().toISOString();
    const result = this.db.prepare(`UPDATE custom_commands SET
      name = ?, description = ?, enabled = ?, response_mode = ?, response_json = ?, variants_json = ?, rules_json = ?, fallback_json = ?, access_json = ?,
      sync_state = 'local', sync_error = NULL, revision = revision + 1, updated_at = ?
      WHERE id = ? AND guild_id = ? AND revision = ?`).run(
      input.name, input.description, input.enabled ? 1 : 0, input.responseMode, JSON.stringify(input.response), JSON.stringify(input.variants),
      JSON.stringify(input.rules), JSON.stringify(input.fallback), JSON.stringify(input.access), now, id, guildId, input.revision,
    );
    if (Number(result.changes) !== 1) throw new CommandRevisionConflictError();
    return this.getCustomCommand(id, guildId)!;
  }

  markCustomCommandPending(id: string): CustomCommand {
    this.db.prepare("UPDATE custom_commands SET sync_state = 'pending', sync_error = NULL WHERE id = ?").run(id);
    const command = this.getCustomCommand(id);
    if (!command) throw new Error("Custom command not found.");
    return command;
  }

  markCustomCommandSynced(id: string, discordCommandId: string | undefined, published: boolean): CustomCommand {
    const command = this.getCustomCommand(id);
    if (!command) throw new Error("Custom command not found.");
    const now = new Date().toISOString();
    const publishedPayload = published ? JSON.stringify(customCommandInput(command)) : null;
    this.db.prepare(`UPDATE custom_commands SET
      discord_command_id = ?, published = ?, published_payload_json = ?, sync_state = 'synced', sync_error = NULL, last_synced_at = ?
      WHERE id = ?`)
      .run(discordCommandId ?? null, published ? 1 : 0, publishedPayload, now, id);
    return this.getCustomCommand(id)!;
  }

  markCustomCommandFailed(id: string, error: string): CustomCommand {
    this.db.prepare("UPDATE custom_commands SET sync_state = 'failed', sync_error = ? WHERE id = ?").run(error.slice(0, 500), id);
    const command = this.getCustomCommand(id);
    if (!command) throw new Error("Custom command not found.");
    return command;
  }

  updateCustomCommandRemoteId(id: string, discordCommandId: string | undefined): void {
    this.db.prepare("UPDATE custom_commands SET discord_command_id = ? WHERE id = ?").run(discordCommandId ?? null, id);
  }

  deleteCustomCommandLocal(guildId: string, id: string): boolean {
    const result = this.db.prepare("DELETE FROM custom_commands WHERE id = ? AND guild_id = ?").run(id, guildId);
    return Number(result.changes) === 1;
  }

  recordCustomCommandInvocation(id: string): void {
    this.db.prepare("UPDATE custom_commands SET invocation_count = invocation_count + 1, last_invoked_at = ? WHERE id = ?")
      .run(new Date().toISOString(), id);
  }

  reserveTicket(record: Omit<TicketRecord, "id" | "status" | "channelId">): { ticket: TicketRecord; created: boolean } {
    const transaction = this.db.transaction(() => {
      const existing = this.db
        .prepare("SELECT * FROM tickets WHERE guild_id = ? AND creator_id = ? AND status IN ('creating','open') LIMIT 1")
        .get(record.guildId, record.creatorId) as TicketRow | undefined;
      if (existing) return { ticket: ticketFromRow(existing), created: false };
      const id = randomUUID();
      this.db
        .prepare("INSERT INTO tickets (id, guild_id, channel_id, creator_id, creator_name, status, created_at) VALUES (?, ?, '', ?, ?, 'creating', ?)")
        .run(id, record.guildId, record.creatorId, record.creatorName, record.createdAt);
      return {
        ticket: { id, guildId: record.guildId, channelId: "", creatorId: record.creatorId, creatorName: record.creatorName, status: "creating" as const, createdAt: record.createdAt },
        created: true,
      };
    });
    return transaction();
  }

  async activateTicket(id: string, channelId: string): Promise<TicketRecord> {
    this.db.prepare("UPDATE tickets SET channel_id = ?, status = 'open', failure_reason = NULL WHERE id = ? AND status = 'creating'").run(channelId, id);
    const ticket = this.getTicket(id);
    if (!ticket) throw new Error("Ticket reservation disappeared.");
    return ticket;
  }

  async failTicket(id: string, reason: string): Promise<void> {
    this.db.prepare("UPDATE tickets SET status = 'failed', failure_reason = ? WHERE id = ? AND status = 'creating'").run(reason.slice(0, 500), id);
  }

  getTicket(id: string): TicketRecord | undefined {
    const row = this.db.prepare("SELECT * FROM tickets WHERE id = ?").get(id) as TicketRow | undefined;
    return row ? ticketFromRow(row) : undefined;
  }

  findOpenTicket(guildId: string, creatorId: string): TicketRecord | undefined {
    const row = this.db
      .prepare("SELECT * FROM tickets WHERE guild_id = ? AND creator_id = ? AND status IN ('creating','open') ORDER BY created_at DESC LIMIT 1")
      .get(guildId, creatorId) as TicketRow | undefined;
    return row ? ticketFromRow(row) : undefined;
  }

  findTicketByChannel(channelId: string): TicketRecord | undefined {
    const row = this.db.prepare("SELECT * FROM tickets WHERE channel_id = ? AND status = 'open' LIMIT 1").get(channelId) as TicketRow | undefined;
    return row ? ticketFromRow(row) : undefined;
  }

  tickets(guildId?: string, limit = 100): TicketRecord[] {
    const bounded = Math.min(Math.max(limit, 1), 1_000);
    const rows = guildId
      ? (this.db.prepare("SELECT * FROM tickets WHERE guild_id = ? ORDER BY created_at DESC LIMIT ?").all(guildId, bounded) as unknown as TicketRow[])
      : (this.db.prepare("SELECT * FROM tickets ORDER BY created_at DESC LIMIT ?").all(bounded) as unknown as TicketRow[]);
    return rows.map(ticketFromRow);
  }

  async claimTicket(id: string, actorId: string): Promise<TicketRecord | undefined> {
    const at = new Date().toISOString();
    this.db.prepare("UPDATE tickets SET claimed_by = ?, claimed_at = ? WHERE id = ? AND status = 'open' AND claimed_by IS NULL").run(actorId, at, id);
    return this.getTicket(id);
  }

  async closeTicket(id: string, actorId: string): Promise<TicketRecord | undefined> {
    const at = new Date().toISOString();
    const result = this.db.prepare("UPDATE tickets SET status = 'closed', closed_at = ?, closed_by = ? WHERE id = ? AND status = 'open'").run(at, actorId, id);
    return result.changes ? this.getTicket(id) : undefined;
  }

  async addTranscript(record: Omit<TranscriptRecord, "id">): Promise<TranscriptRecord> {
    const complete: TranscriptRecord = { id: randomUUID(), ...record };
    this.db
      .prepare("INSERT INTO transcripts (id, ticket_id, guild_id, created_at, message_count, byte_count, sha256) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(ticket_id) DO UPDATE SET created_at = excluded.created_at, message_count = excluded.message_count, byte_count = excluded.byte_count, sha256 = excluded.sha256")
      .run(complete.id, complete.ticketId, complete.guildId, complete.createdAt, complete.messageCount, complete.byteCount, complete.sha256);
    const row = this.db.prepare("SELECT * FROM transcripts WHERE ticket_id = ?").get(complete.ticketId) as unknown as TranscriptRow;
    return { id: row.id, ticketId: row.ticket_id, guildId: row.guild_id, createdAt: row.created_at, messageCount: row.message_count, byteCount: row.byte_count, sha256: row.sha256 };
  }

  async addWarning(record: Omit<WarningRecord, "id" | "createdAt">): Promise<WarningRecord> {
    const warning: WarningRecord = { id: randomUUID(), createdAt: new Date().toISOString(), ...record };
    this.db
      .prepare("INSERT INTO warnings (id, guild_id, member_id, moderator_id, reason, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run(warning.id, warning.guildId, warning.memberId, warning.moderatorId, warning.reason, warning.createdAt);
    return warning;
  }

  warnings(guildId?: string, limit = 200): WarningRecord[] {
    const bounded = Math.min(Math.max(limit, 1), 1_000);
    const rows = guildId
      ? (this.db.prepare("SELECT * FROM warnings WHERE guild_id = ? ORDER BY created_at DESC LIMIT ?").all(guildId, bounded) as unknown as WarningRow[])
      : (this.db.prepare("SELECT * FROM warnings ORDER BY created_at DESC LIMIT ?").all(bounded) as unknown as WarningRow[]);
    return rows.map(warningFromRow);
  }

  async addModerationCase(record: Omit<ModerationCase, "id" | "caseNumber" | "createdAt">): Promise<ModerationCase> {
    const transaction = this.db.transaction(() => {
      const next = this.db.prepare("SELECT COALESCE(MAX(case_number), 0) + 1 AS value FROM moderation_cases WHERE guild_id = ?").get(record.guildId) as { value: number };
      const complete: ModerationCase = { id: randomUUID(), caseNumber: next.value, createdAt: new Date().toISOString(), ...record };
      this.db
        .prepare("INSERT INTO moderation_cases (id, case_number, guild_id, action, target_id, target_name, moderator_id, moderator_name, reason, duration_seconds, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .run(complete.id, complete.caseNumber, complete.guildId, complete.action, complete.targetId ?? null, complete.targetName ?? null, complete.moderatorId, complete.moderatorName, complete.reason, complete.durationSeconds ?? null, complete.createdAt);
      return complete;
    });
    return transaction();
  }

  moderationCases(guildId?: string, limit = 100): ModerationCase[] {
    const bounded = Math.min(Math.max(limit, 1), 1_000);
    const rows = guildId
      ? (this.db.prepare("SELECT * FROM moderation_cases WHERE guild_id = ? ORDER BY created_at DESC LIMIT ?").all(guildId, bounded) as unknown as CaseRow[])
      : (this.db.prepare("SELECT * FROM moderation_cases ORDER BY created_at DESC LIMIT ?").all(bounded) as unknown as CaseRow[]);
    return rows.map(caseFromRow);
  }

  async addIncident(record: Omit<SecurityIncident, "id" | "createdAt" | "status">): Promise<SecurityIncident> {
    const incident: SecurityIncident = { id: randomUUID(), createdAt: new Date().toISOString(), status: "open", ...record };
    this.db
      .prepare("INSERT INTO security_incidents (id, guild_id, type, severity, status, actor_id, target_id, detail, action_taken, created_at) VALUES (?, ?, ?, ?, 'open', ?, ?, ?, ?, ?)")
      .run(incident.id, incident.guildId, incident.type, incident.severity, incident.actorId ?? null, incident.targetId ?? null, incident.detail, incident.actionTaken, incident.createdAt);
    return incident;
  }

  async resolveIncident(id: string, guildId: string, actorId: string): Promise<SecurityIncident | undefined> {
    const at = new Date().toISOString();
    this.db.prepare("UPDATE security_incidents SET status = 'resolved', resolved_at = ?, resolved_by = ? WHERE id = ? AND guild_id = ? AND status = 'open'").run(at, actorId, id, guildId);
    const row = this.db.prepare("SELECT * FROM security_incidents WHERE id = ? AND guild_id = ?").get(id, guildId) as IncidentRow | undefined;
    return row ? incidentFromRow(row) : undefined;
  }

  incidents(guildId?: string, limit = 100): SecurityIncident[] {
    const bounded = Math.min(Math.max(limit, 1), 1_000);
    const rows = guildId
      ? (this.db.prepare("SELECT * FROM security_incidents WHERE guild_id = ? ORDER BY created_at DESC LIMIT ?").all(guildId, bounded) as unknown as IncidentRow[])
      : (this.db.prepare("SELECT * FROM security_incidents ORDER BY created_at DESC LIMIT ?").all(bounded) as unknown as IncidentRow[]);
    return rows.map(incidentFromRow);
  }

  async audit(entry: Omit<AuditEntry, "id" | "at">): Promise<AuditEntry> {
    const complete: AuditEntry = { id: randomUUID(), at: new Date().toISOString(), ...entry };
    this.appendAudit(complete);
    return complete;
  }

  async recentAudit(limit = 100): Promise<AuditEntry[]> {
    const rows = this.db
      .prepare("SELECT id, at, actor_id, actor_name, guild_id, action, result, detail, request_id, previous_hash, entry_hash FROM audit_entries ORDER BY sequence DESC LIMIT ?")
      .all(Math.min(Math.max(limit, 1), 500)) as unknown as AuditRow[];
    return rows.map(auditFromRow);
  }

  putSession(session: StoredSession): void {
    const transaction = this.db.transaction(() => {
      this.db
        .prepare("INSERT INTO sessions (session_hash, user_id, username, avatar_url, access_json, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(session_hash) DO UPDATE SET username = excluded.username, avatar_url = excluded.avatar_url, access_json = excluded.access_json, last_seen_at = excluded.last_seen_at, expires_at = excluded.expires_at")
        .run(session.sessionHash, session.user.id, session.user.username, session.user.avatarUrl ?? null, JSON.stringify(session.access), session.createdAt, session.lastSeenAt, session.expiresAt);
      const excess = this.db.prepare("SELECT session_hash FROM sessions WHERE user_id = ? ORDER BY last_seen_at DESC LIMIT -1 OFFSET 5").all(session.user.id) as Array<{ session_hash: string }>;
      const remove = this.db.prepare("DELETE FROM sessions WHERE session_hash = ?");
      for (const row of excess) remove.run(row.session_hash);
    });
    transaction();
  }

  getSession(sessionHash: string): StoredSession | undefined {
    const row = this.db.prepare("SELECT * FROM sessions WHERE session_hash = ? AND expires_at > ?").get(sessionHash, Date.now()) as
      | { session_hash: string; user_id: string; username: string; avatar_url: string | null; access_json: string; created_at: number; last_seen_at: number; expires_at: number }
      | undefined;
    if (!row) return undefined;
    return {
      sessionHash: row.session_hash,
      user: { id: row.user_id, username: row.username, avatarUrl: row.avatar_url ?? undefined },
      access: JSON.parse(row.access_json) as Record<string, GuildAccess>,
      createdAt: row.created_at,
      lastSeenAt: row.last_seen_at,
      expiresAt: row.expires_at,
    };
  }

  touchSession(sessionHash: string, access: Record<string, GuildAccess>, lastSeenAt: number, expiresAt: number): void {
    this.db.prepare("UPDATE sessions SET access_json = ?, last_seen_at = ?, expires_at = ? WHERE session_hash = ?").run(JSON.stringify(access), lastSeenAt, expiresAt, sessionHash);
  }

  deleteSession(sessionHash: string): void {
    this.db.prepare("DELETE FROM sessions WHERE session_hash = ?").run(sessionHash);
  }

  putOAuthState(stateHash: string, ipHash: string, expiresAt: number): void {
    this.db.prepare("INSERT INTO oauth_states (state_hash, ip_hash, expires_at) VALUES (?, ?, ?)").run(stateHash, ipHash, expiresAt);
  }

  consumeOAuthState(stateHash: string, ipHash: string): boolean {
    const transaction = this.db.transaction(() => {
      const row = this.db.prepare("SELECT ip_hash, expires_at FROM oauth_states WHERE state_hash = ?").get(stateHash) as { ip_hash: string; expires_at: number } | undefined;
      this.db.prepare("DELETE FROM oauth_states WHERE state_hash = ?").run(stateHash);
      return Boolean(row && row.ip_hash === ipHash && row.expires_at > Date.now());
    });
    return transaction();
  }

  pruneExpiredAuth(): void {
    const now = Date.now();
    this.db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now);
    this.db.prepare("DELETE FROM oauth_states WHERE expires_at <= ?").run(now);
  }

  async health(): Promise<SystemHealth> {
    const quickCheck = this.db.pragma("quick_check", { simple: true }) as string;
    const size = this.databasePath === ":memory:" ? 0 : (await stat(this.databasePath).catch(() => ({ size: 0 }))).size;
    const backup = this.db.prepare("SELECT value FROM app_meta WHERE key = 'last_backup_at'").get() as { value: string } | undefined;
    return {
      databaseOk: quickCheck === "ok",
      auditChainOk: this.auditChainOk && this.verifyAuditChain(),
      databaseSizeBytes: size,
      lastBackupAt: backup?.value,
    };
  }

  async createBackup(): Promise<string> {
    const directory = path.join(path.dirname(this.databasePath), "backups");
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await chmod(directory, 0o700);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const temporary = path.join(directory, `.backup-${process.pid}-${randomUUID()}.sqlite`);
    const destination = path.join(directory, `liy-system-${stamp}.sqlite.enc`);
    try {
      await this.db.backup(temporary);
      await chmod(temporary, 0o600);
      const plaintext = await readFile(temporary);
      const iv = randomBytes(12);
      const key = Buffer.from(runtime.dataEncryptionKey, "hex");
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
      const header = Buffer.from("LIYDB1", "ascii");
      await writeFile(destination, Buffer.concat([header, iv, cipher.getAuthTag(), ciphertext]), { mode: 0o600, flag: "wx" });
      this.db.prepare("INSERT INTO app_meta (key, value) VALUES ('last_backup_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(new Date().toISOString());
      await this.pruneBackups(directory, 14);
      return destination;
    } finally {
      await rm(temporary, { force: true }).catch(() => undefined);
    }
  }

  private database(): SqliteDatabase {
    if (!this.db?.open) throw new Error("Database is not initialized.");
    return this.db;
  }

  private async pruneBackups(directory: string, retain: number): Promise<void> {
    const files = (await readdir(directory))
      .filter((file) => /^liy-system-.*\.sqlite\.enc$/.test(file))
      .sort()
      .reverse();
    for (const file of files.slice(retain)) await rm(path.join(directory, file), { force: true });
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS app_config (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tickets (
        id TEXT PRIMARY KEY,
        guild_id TEXT NOT NULL,
        channel_id TEXT NOT NULL DEFAULT '',
        creator_id TEXT NOT NULL,
        creator_name TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('creating','open','closed','deleted','failed')),
        created_at TEXT NOT NULL,
        claimed_at TEXT,
        claimed_by TEXT,
        closed_at TEXT,
        closed_by TEXT,
        failure_reason TEXT
      );
      CREATE UNIQUE INDEX IF NOT EXISTS tickets_channel_unique ON tickets(channel_id) WHERE channel_id <> '';
      CREATE UNIQUE INDEX IF NOT EXISTS tickets_one_active_per_member ON tickets(guild_id, creator_id) WHERE status IN ('creating','open');
      CREATE INDEX IF NOT EXISTS tickets_guild_created ON tickets(guild_id, created_at DESC);
      CREATE TABLE IF NOT EXISTS transcripts (
        id TEXT PRIMARY KEY,
        ticket_id TEXT NOT NULL REFERENCES tickets(id),
        guild_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        message_count INTEGER NOT NULL,
        byte_count INTEGER NOT NULL,
        sha256 TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS transcripts_ticket_unique ON transcripts(ticket_id);
      CREATE TABLE IF NOT EXISTS warnings (
        id TEXT PRIMARY KEY,
        guild_id TEXT NOT NULL,
        member_id TEXT NOT NULL,
        moderator_id TEXT NOT NULL,
        reason TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS warnings_guild_member ON warnings(guild_id, member_id, created_at DESC);
      CREATE TABLE IF NOT EXISTS moderation_cases (
        id TEXT PRIMARY KEY,
        case_number INTEGER NOT NULL,
        guild_id TEXT NOT NULL,
        action TEXT NOT NULL,
        target_id TEXT,
        target_name TEXT,
        moderator_id TEXT NOT NULL,
        moderator_name TEXT NOT NULL,
        reason TEXT NOT NULL,
        duration_seconds INTEGER,
        created_at TEXT NOT NULL,
        UNIQUE(guild_id, case_number)
      );
      CREATE INDEX IF NOT EXISTS moderation_cases_guild_created ON moderation_cases(guild_id, created_at DESC);
      CREATE TABLE IF NOT EXISTS security_incidents (
        id TEXT PRIMARY KEY,
        guild_id TEXT NOT NULL,
        type TEXT NOT NULL,
        severity TEXT NOT NULL CHECK (severity IN ('low','medium','high','critical')),
        status TEXT NOT NULL CHECK (status IN ('open','resolved')),
        actor_id TEXT,
        target_id TEXT,
        detail TEXT NOT NULL,
        action_taken TEXT NOT NULL,
        created_at TEXT NOT NULL,
        resolved_at TEXT,
        resolved_by TEXT
      );
      CREATE INDEX IF NOT EXISTS incidents_guild_status ON security_incidents(guild_id, status, created_at DESC);
      CREATE TABLE IF NOT EXISTS jail_assignments (
        guild_id TEXT NOT NULL,
        member_id TEXT NOT NULL,
        removed_role_ids_json TEXT NOT NULL,
        overwrite_snapshots_json TEXT NOT NULL,
        actor_id TEXT NOT NULL,
        reason TEXT NOT NULL,
        jailed_at TEXT NOT NULL,
        PRIMARY KEY (guild_id, member_id)
      );
      CREATE TABLE IF NOT EXISTS custom_commands (
        id TEXT PRIMARY KEY,
        guild_id TEXT NOT NULL,
        name TEXT NOT NULL COLLATE NOCASE,
        description TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
        response_mode TEXT NOT NULL CHECK (response_mode IN ('static','random','rules')),
        response_json TEXT NOT NULL,
        variants_json TEXT NOT NULL,
        rules_json TEXT NOT NULL,
        fallback_json TEXT NOT NULL,
        access_json TEXT NOT NULL,
        discord_command_id TEXT,
        published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0,1)),
        published_payload_json TEXT,
        sync_state TEXT NOT NULL CHECK (sync_state IN ('local','pending','synced','failed')),
        sync_error TEXT,
        revision INTEGER NOT NULL DEFAULT 1,
        invocation_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_synced_at TEXT,
        last_invoked_at TEXT,
        UNIQUE(guild_id, name)
      );
      CREATE INDEX IF NOT EXISTS custom_commands_guild_updated ON custom_commands(guild_id, updated_at DESC);
      CREATE TABLE IF NOT EXISTS audit_entries (
        sequence INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        at TEXT NOT NULL,
        actor_id TEXT NOT NULL,
        actor_name TEXT NOT NULL,
        guild_id TEXT,
        action TEXT NOT NULL,
        result TEXT NOT NULL CHECK (result IN ('success','denied','failed')),
        detail TEXT,
        request_id TEXT,
        previous_hash TEXT NOT NULL,
        entry_hash TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS audit_guild_sequence ON audit_entries(guild_id, sequence DESC);
      CREATE TABLE IF NOT EXISTS sessions (
        session_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        avatar_url TEXT,
        access_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS sessions_user_seen ON sessions(user_id, last_seen_at DESC);
      CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
      CREATE TABLE IF NOT EXISTS oauth_states (
        state_hash TEXT PRIMARY KEY,
        ip_hash TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS oauth_states_expiry ON oauth_states(expires_at);
    `);
    this.db.prepare("INSERT INTO app_meta (key, value) VALUES ('schema_version', '5') ON CONFLICT(key) DO UPDATE SET value = excluded.value").run();
  }

  private async loadConfig(): Promise<void> {
    const row = this.db.prepare("SELECT payload FROM app_config WHERE id = 1").get() as { payload: string } | undefined;
    this.config = normalizeConfig(row ? JSON.parse(row.payload) : initialConfig());
    this.persistConfig();
  }

  private persistConfig(): void {
    this.db
      .prepare("INSERT INTO app_config (id, payload, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at")
      .run(JSON.stringify(this.config), new Date().toISOString());
  }

  private async updateGuild(guildId: string, mutation: (guild: GuildSettings) => void): Promise<GuildSettings> {
    const transaction = this.db.transaction(() => {
      const guild = this.config.guilds.find((entry) => entry.id === guildId);
      if (!guild) throw new Error("Unknown guild.");
      mutation(guild);
      this.persistConfig();
      return structuredClone(guild);
    });
    return transaction();
  }

  private appendAudit(entry: AuditEntry): void {
    const previous = this.db.prepare("SELECT entry_hash FROM audit_entries ORDER BY sequence DESC LIMIT 1").get() as { entry_hash: string } | undefined;
    const previousHash = previous?.entry_hash ?? ZERO_HASH;
    const entryHash = this.auditHash(entry, previousHash);
    this.db
      .prepare("INSERT OR IGNORE INTO audit_entries (id, at, actor_id, actor_name, guild_id, action, result, detail, request_id, previous_hash, entry_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(entry.id, entry.at, entry.actorId, entry.actorName, entry.guildId ?? null, entry.action, entry.result, entry.detail ?? null, entry.requestId ?? null, previousHash, entryHash);
  }

  private auditHash(entry: AuditEntry, previousHash: string): string {
    const canonical = JSON.stringify({
      id: entry.id,
      at: entry.at,
      actorId: entry.actorId,
      actorName: entry.actorName,
      guildId: entry.guildId ?? null,
      action: entry.action,
      result: entry.result,
      detail: entry.detail ?? null,
      requestId: entry.requestId ?? null,
      previousHash,
    });
    return createHmac("sha256", Buffer.from(runtime.dataEncryptionKey, "hex")).update(canonical).digest("hex");
  }

  private verifyAuditChain(): boolean {
    const rows = this.db.prepare("SELECT id, at, actor_id, actor_name, guild_id, action, result, detail, request_id, previous_hash, entry_hash FROM audit_entries ORDER BY sequence ASC").all() as unknown as AuditRow[];
    let expectedPrevious = ZERO_HASH;
    for (const row of rows) {
      const entry = auditFromRow(row);
      if (row.previous_hash !== expectedPrevious || row.entry_hash !== this.auditHash(entry, expectedPrevious)) return false;
      expectedPrevious = row.entry_hash;
    }
    return true;
  }

  private async importLegacyData(): Promise<void> {
    const imported = this.db.prepare("SELECT value FROM app_meta WHERE key = 'legacy_v2_imported'").get() as { value: string } | undefined;
    if (imported) return;
    const legacyConfig = await this.readLegacyJson(LEGACY_CONFIG_PATH);
    if (legacyConfig) {
      this.config = normalizeConfig(legacyConfig);
      this.persistConfig();
    }
    const legacyState = (await this.readLegacyJson(LEGACY_STATE_PATH)) as { tickets?: TicketRecord[]; warnings?: WarningRecord[] } | undefined;
    if (legacyState) {
      const insertTicket = this.db.prepare("INSERT OR IGNORE INTO tickets (id, guild_id, channel_id, creator_id, creator_name, status, created_at, closed_at, closed_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
      for (const ticket of legacyState.tickets ?? []) {
        insertTicket.run(ticket.id, ticket.guildId, ticket.channelId, ticket.creatorId, ticket.creatorName, ticket.status, ticket.createdAt, ticket.closedAt ?? null, ticket.closedBy ?? null);
      }
      const insertWarning = this.db.prepare("INSERT OR IGNORE INTO warnings (id, guild_id, member_id, moderator_id, reason, created_at) VALUES (?, ?, ?, ?, ?, ?)");
      for (const warning of legacyState.warnings ?? []) {
        insertWarning.run(warning.id, warning.guildId, warning.memberId, warning.moderatorId, warning.reason, warning.createdAt);
      }
    }
    try {
      const lines = (await readFile(LEGACY_AUDIT_PATH, "utf8")).trim().split("\n").filter(Boolean);
      if ((this.db.prepare("SELECT COUNT(*) AS value FROM audit_entries").get() as { value: number }).value === 0) {
        for (const line of lines) this.appendAudit(JSON.parse(line) as AuditEntry);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    this.db.prepare("INSERT INTO app_meta (key, value) VALUES ('legacy_v2_imported', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(new Date().toISOString());
  }

  private async readLegacyJson(file: string): Promise<unknown | undefined> {
    try {
      return JSON.parse(await readFile(file, "utf8")) as unknown;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
  }
}
