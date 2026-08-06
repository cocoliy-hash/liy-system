import type { ArchivedCleanupTarget } from "./types.js";

export type TopologyResourceKind = "category" | "text" | "announcement" | "forum" | "voice";
export type TopologyResourceAccess =
  | "start"
  | "liy"
  | "developer"
  | "hub"
  | "booster"
  | "operations"
  | "jailed";

export interface ChannelTopologyItem {
  key: string;
  name: string;
  kind: TopologyResourceKind;
  access: TopologyResourceAccess;
  parentKey?: string;
  topic?: string;
  aliases?: readonly string[];
}

export const CHANNEL_TOPOLOGY: readonly ChannelTopologyItem[] = [
  { key: "start", name: "start", kind: "category", access: "start" },
  { key: "welcome", name: "welc", kind: "text", access: "start", parentKey: "start", topic: "Short welcome messages from Liy System.", aliases: ["welcome"] },
  { key: "rules", name: "rules", kind: "text", access: "start", parentKey: "start", topic: "Server rules and essential information." },

  { key: "liy", name: "liy", kind: "category", access: "liy" },
  { key: "news", name: "news", kind: "announcement", access: "liy", parentKey: "liy", topic: "Official server news and announcements." },
  { key: "changelog", name: "chlog", kind: "announcement", access: "liy", parentKey: "liy", topic: "Bot and dashboard release notes.", aliases: ["changelog", "release-notes"] },
  { key: "repo", name: "repo", kind: "text", access: "liy", parentKey: "liy", topic: "GitHub repository, releases and development links.", aliases: ["reps", "github"] },
  { key: "status", name: "status", kind: "text", access: "liy", parentKey: "liy", topic: "Bot availability, maintenance and restart notices.", aliases: ["bot-status", "restarts"] },

  { key: "dev", name: "dev", kind: "category", access: "developer" },
  { key: "config", name: "cfg", kind: "text", access: "developer", parentKey: "dev", topic: "Private non-secret development configuration notes.", aliases: ["configs", "config"] },
  { key: "testing", name: "test", kind: "text", access: "developer", parentKey: "dev", topic: "Private bot and command testing.", aliases: ["testing"] },

  { key: "hub", name: "hub", kind: "category", access: "hub", aliases: ["chill", "community"] },
  { key: "chat", name: "chat", kind: "text", access: "hub", parentKey: "hub", topic: "Main community chat." },
  { key: "commands", name: "cmds", kind: "text", access: "hub", parentKey: "hub", topic: "Bot commands and automated responses.", aliases: ["commands", "bot-commands"] },
  { key: "help", name: "help", kind: "forum", access: "hub", parentKey: "hub", topic: "Installation, dashboard and bot support." },
  { key: "voice", name: "vc", kind: "voice", access: "hub", parentKey: "hub", aliases: ["lounge"] },

  { key: "boost", name: "boost", kind: "category", access: "booster", aliases: ["premium", "booster", "supporters"] },
  { key: "boostChat", name: "p-chat", kind: "text", access: "booster", parentKey: "boost", topic: "Private chat for active Server Boosters.", aliases: ["chat", "booster-chat"] },

  { key: "ops", name: "ops", kind: "category", access: "operations", aliases: ["control", "logs"] },
  { key: "modOnly", name: "mod-only", kind: "text", access: "operations", parentKey: "ops", topic: "Private moderation coordination.", aliases: ["moderator-only", "staff-only"] },
  { key: "modLog", name: "mod-log", kind: "text", access: "operations", parentKey: "ops", topic: "Moderation cases and actions.", aliases: ["modlogs", "moderation-log"] },
  { key: "securityLog", name: "sec-log", kind: "text", access: "operations", parentKey: "ops", topic: "Anti-raid, anti-nuke and security incidents.", aliases: ["security-log", "antinuke-logs", "antiraid-logs", "anti-nuke-logs", "anti-raid-logs"] },
  { key: "botLog", name: "bot-log", kind: "text", access: "operations", parentKey: "ops", topic: "Bot runtime, member and system events.", aliases: ["logs", "bot-logs"] },

  { key: "jail", name: "jail", kind: "category", access: "jailed" },
  { key: "jailed", name: "jailed", kind: "text", access: "jailed", parentKey: "jail", topic: "Restricted channel for contained members and moderators." },
] as const;

export const ARCHIVED_CONFIRMATION = "DELETE ARCHIVED" as const;

export interface StructureChannelSnapshot {
  id: string;
  name: string;
  kind: "category" | "channel";
  parentId?: string;
}

export function normalizeDiscordName(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .replace(/[_\s]+/g, "-")
    .replace(/-+/g, "-")
    .trim();
}

export function isArchivedName(value: string): boolean {
  return /arch(?:ived|ieved)/i.test(normalizeDiscordName(value));
}

export function isTicketArchiveName(value: string): boolean {
  const normalized = normalizeDiscordName(value);
  return normalized.includes("ticket") && isArchivedName(normalized);
}

export function topologyNames(item: ChannelTopologyItem): string[] {
  return [item.name, ...(item.aliases ?? [])].map(normalizeDiscordName);
}

export function planArchivedTargets(
  channels: readonly StructureChannelSnapshot[],
  activeTicketChannelIds: ReadonlySet<string>,
): { targets: ArchivedCleanupTarget[]; protectedActiveTicketIds: string[]; protectedTicketArchiveIds: string[] } {
  const byId = new Map(channels.map((channel) => [channel.id, channel]));
  const ticketArchiveCategoryIds = new Set(
    channels.filter((channel) => channel.kind === "category" && isTicketArchiveName(channel.name)).map((channel) => channel.id),
  );
  const archivedCategoryIds = new Set(
    channels
      .filter((channel) => channel.kind === "category" && isArchivedName(channel.name) && !ticketArchiveCategoryIds.has(channel.id))
      .map((channel) => channel.id),
  );
  const protectedTicketArchiveIds = channels
    .filter((channel) => ticketArchiveCategoryIds.has(channel.id) || Boolean(channel.parentId && ticketArchiveCategoryIds.has(channel.parentId)))
    .map((channel) => channel.id)
    .sort();
  const protectedTicketArchiveIdSet = new Set(protectedTicketArchiveIds);
  const protectedActiveTicketIds = channels
    .filter((channel) => activeTicketChannelIds.has(channel.id) && (isArchivedName(channel.name) || Boolean(channel.parentId && (archivedCategoryIds.has(channel.parentId) || ticketArchiveCategoryIds.has(channel.parentId)))))
    .map((channel) => channel.id)
    .sort();
  const categoriesWithProtectedTickets = new Set(
    channels
      .filter((channel) => protectedActiveTicketIds.includes(channel.id) && channel.parentId)
      .map((channel) => channel.parentId!),
  );

  const targets = channels
    .filter((channel) => {
      if (protectedTicketArchiveIdSet.has(channel.id)) return false;
      if (activeTicketChannelIds.has(channel.id)) return false;
      if (channel.kind === "category") return archivedCategoryIds.has(channel.id) && !categoriesWithProtectedTickets.has(channel.id);
      return isArchivedName(channel.name) || Boolean(channel.parentId && archivedCategoryIds.has(channel.parentId));
    })
    .map((channel): ArchivedCleanupTarget => ({
      id: channel.id,
      name: channel.name,
      kind: channel.kind,
      parentId: channel.parentId,
      parentName: channel.parentId ? byId.get(channel.parentId)?.name : undefined,
      matchedBy: isArchivedName(channel.name) ? "archived-name" : "archived-parent",
    }))
    .sort((left, right) => {
      if (left.kind !== right.kind) return left.kind === "channel" ? -1 : 1;
      return `${left.parentName ?? ""}/${left.name}`.localeCompare(`${right.parentName ?? ""}/${right.name}`);
    });

  return { targets, protectedActiveTicketIds, protectedTicketArchiveIds };
}
