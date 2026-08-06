import type { ArchivedCleanupTarget, FoundationResourceAccess, FoundationResourceKind, FoundationStatus } from "./types.js";

export interface FoundationBlueprintItem {
  key: string;
  name: string;
  kind: FoundationResourceKind;
  access: FoundationResourceAccess;
  parentKey?: string;
  topic?: string;
  aliases?: readonly string[];
}

export const FOUNDATION_BLUEPRINT: readonly FoundationBlueprintItem[] = [
  { key: "welcome", name: "welc", kind: "text", access: "read-only", topic: "Short welcome messages from Liy System.", aliases: ["welcome"] },
  { key: "rules", name: "rules", kind: "text", access: "read-only", topic: "Server rules and essential information." },
  { key: "moderatorOnly", name: "staff-only", kind: "text", access: "moderation", topic: "Private coordination for trusted operators.", aliases: ["moderator-only", "mod-only"] },

  { key: "dev", name: "dev", kind: "category", access: "developer" },
  { key: "testing", name: "testing", kind: "text", access: "developer", parentKey: "dev", topic: "Private bot and integration testing." },

  { key: "updates", name: "updates", kind: "category", access: "public" },
  { key: "news", name: "news", kind: "announcement", access: "read-only", parentKey: "updates", topic: "Official server news and announcements." },
  { key: "miscUpdates", name: "misc-updates", kind: "text", access: "read-only", parentKey: "updates", topic: "Small service and community updates." },
  { key: "changelog", name: "changelog", kind: "announcement", access: "read-only", parentKey: "updates", topic: "Product and system changes." },
  { key: "getToken", name: "access", kind: "text", access: "public", parentKey: "updates", topic: "Access requests and related commands.", aliases: ["get-tkn", "get-token"] },
  { key: "getHosted", name: "hosting", kind: "text", access: "public", parentKey: "updates", topic: "Hosting access and onboarding.", aliases: ["get-hosted"] },

  { key: "support", name: "support", kind: "category", access: "public" },
  { key: "reps", name: "reps", kind: "text", access: "public", parentKey: "support", topic: "Community reputation and completed-service feedback." },
  { key: "boosts", name: "boosts", kind: "text", access: "read-only", parentKey: "support", topic: "Server boost information and acknowledgements." },

  { key: "chill", name: "chill", kind: "category", access: "public" },
  { key: "chat", name: "chat", kind: "text", access: "public", parentKey: "chill", topic: "Main community chat." },
  { key: "commands", name: "cmds", kind: "text", access: "public", parentKey: "chill", topic: "Bot commands and automated responses.", aliases: ["commands"] },
  { key: "voice", name: "vc", kind: "voice", access: "public", parentKey: "chill" },

  { key: "premium", name: "premium", kind: "category", access: "premium" },
  { key: "premiumChat", name: "chat", kind: "text", access: "premium", parentKey: "premium", topic: "Private chat for the premium role." },

  { key: "hosted", name: "hosted", kind: "category", access: "hosted" },
  { key: "hostedStatus", name: "status", kind: "text", access: "hosted", parentKey: "hosted", topic: "Hosted service status updates." },
  { key: "hostedRestarts", name: "restarts", kind: "text", access: "hosted", parentKey: "hosted", topic: "Hosted restart notices and requests." },

  { key: "logCategory", name: "logs", kind: "category", access: "logs" },
  { key: "antiNukeLogs", name: "antinuke-logs", kind: "text", access: "security", parentKey: "logCategory", topic: "Destructive-action and anti-nuke alerts.", aliases: ["anti-nuke-logs"] },
  { key: "antiRaidLogs", name: "antiraid-logs", kind: "text", access: "security", parentKey: "logCategory", topic: "Join burst and anti-raid alerts.", aliases: ["anti-raid-logs"] },
  { key: "jailLogs", name: "jail-logs", kind: "text", access: "logs", parentKey: "logCategory", topic: "Jail assignments, releases and containment actions." },
  { key: "modlogs", name: "modlogs", kind: "text", access: "logs", parentKey: "logCategory", topic: "Moderation command cases." },
  { key: "logs", name: "logs", kind: "text", access: "logs", parentKey: "logCategory", topic: "General member and message events." },

  { key: "jail", name: "jail", kind: "category", access: "jailed" },
  { key: "jailed", name: "jailed", kind: "text", access: "jailed", parentKey: "jail", topic: "Restricted channel visible to jailed members and operators." },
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

export function foundationNames(item: FoundationBlueprintItem): string[] {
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

export function summarizeFoundation(
  found: Record<string, string | undefined>,
  permissions: FoundationStatus["permissions"],
  configured: boolean,
): FoundationStatus {
  const resources = FOUNDATION_BLUEPRINT.map((item) => ({
    key: item.key,
    name: item.name,
    kind: item.kind,
    access: item.access,
    id: found[item.key],
    ready: Boolean(found[item.key]),
  }));
  const missingCount = resources.filter((resource) => !resource.ready).length;
  return {
    ready:
      missingCount === 0 &&
      configured &&
      permissions.manageChannels &&
      permissions.manageRoles &&
      permissions.viewAuditLog &&
      permissions.roleHierarchy &&
      permissions.roleMatrix,
    configured,
    missingCount,
    permissions,
    resources,
  };
}
