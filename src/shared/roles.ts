import type { AccessLevel, GuildRoleAssignments, GuildRoleKey } from "./types.js";

export interface RoleDefinition {
  key: GuildRoleKey;
  label: string;
  description: string;
  access?: AccessLevel;
  required: boolean;
}

/**
 * Logical roles used by the dashboard and permission engine.
 * Discord-managed integration roles are intentionally excluded because they
 * cannot be reassigned safely and must never grant dashboard access.
 */
export const ROLE_DEFINITIONS: readonly RoleDefinition[] = [
  { key: "owner", label: "liy", description: "Server owner. Full dashboard, setup, security and backup control.", access: "owner", required: true },
  { key: "manager", label: "mods", description: "Moderation, tickets, jail controls and day-to-day operations.", access: "manager", required: true },
  { key: "developer", label: "devs", description: "Bot settings, commands, embeds and the private development workspace.", access: "developer", required: true },
  { key: "serviceBot", label: "bot", description: "Manual role for service bots. Used only for controlled channel access.", required: true },
  { key: "member", label: "member", description: "Automatic community access role assigned after the join security check.", required: true },
  { key: "quarantine", label: "jailed", description: "Containment role. Members are isolated with member-specific channel denies.", required: true },
  { key: "booster", label: "booster", description: "Discord-managed Server Booster role, detected automatically during setup.", required: false },
] as const;

export const ACCESS_PRECEDENCE: readonly AccessLevel[] = [
  "owner",
  "manager",
  "admin",
  "developer",
  "head_moderator",
  "moderator",
  "trial_moderator",
  "ticket_support",
  "staff",
  "helper",
] as const;

export const ACCESS_LABELS: Record<AccessLevel, string> = {
  owner: "Owner",
  manager: "Manager",
  developer: "Developer",
  admin: "Admin",
  head_moderator: "Head Moderator",
  moderator: "Moderator",
  trial_moderator: "Trial Moderator",
  ticket_support: "Ticket Support",
  staff: "Staff",
  helper: "Helper",
};

export const EMPTY_ROLE_ASSIGNMENTS: GuildRoleAssignments = {
  owner: "",
  manager: "",
  developer: "",
  admin: "",
  headModerator: "",
  moderator: "",
  trialModerator: "",
  ticketSupport: "",
  staff: "",
  helper: "",
  quarantine: "",
  member: "",
  serviceBot: "",
  media: "",
  booster: "",
  premium: "",
  hosted: "",
  vanity: "",
  tag: "",
};

export function requiredRoleKeys(): GuildRoleKey[] {
  return ROLE_DEFINITIONS.filter((role) => role.required).map((role) => role.key);
}

export function roleKeyForAccess(access: AccessLevel): GuildRoleKey {
  const definition = ROLE_DEFINITIONS.find((role) => role.access === access);
  if (!definition) throw new Error(`No Discord role is mapped to ${access}.`);
  return definition.key;
}

export function primaryAccess(access: readonly AccessLevel[]): AccessLevel {
  return ACCESS_PRECEDENCE.find((level) => access.includes(level)) ?? "helper";
}
