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
  { key: "owner", label: "Owner", description: "Full dashboard, structure, security and backup control.", access: "owner", required: true },
  { key: "manager", label: "Manager", description: "Day-to-day server operations below the owner.", access: "manager", required: true },
  { key: "developer", label: "Developer", description: "Bot settings, embeds, rules and technical workspace access.", access: "developer", required: true },
  { key: "admin", label: "Admin", description: "Optional moderation and community administration access.", access: "admin", required: false },
  { key: "serviceBot", label: "Service Bot", description: "Optional role for non-integration service bots. Never grants dashboard access.", required: false },
  { key: "media", label: "Media", description: "Optional identity role without dashboard or moderation access.", required: false },
  { key: "premium", label: "Premium", description: "Unlocks the private premium category only.", required: false },
  { key: "hosted", label: "Hosted", description: "Unlocks hosted service status and restart channels only.", required: false },
  { key: "vanity", label: "Links", description: "Restricted utility role for members allowed to post links.", required: false },
  { key: "tag", label: "Files", description: "Restricted utility role for members allowed to attach files.", required: false },
  { key: "quarantine", label: "Quarantine", description: "Containment role used by raid and anti-abuse protection.", required: true },
  { key: "member", label: "Member", description: "Optional regular-member role. Never grants dashboard access.", required: false },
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
