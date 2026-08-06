import { ACCESS_PRECEDENCE, ROLE_DEFINITIONS, primaryAccess } from "../shared/roles.js";
const ROLE_CAPABILITIES = {
    helper: ["tickets.read", "tickets.respond"],
    staff: ["dashboard.view", "tickets.read", "tickets.respond", "logs.read"],
    ticket_support: ["dashboard.view", "tickets.read", "tickets.respond", "tickets.close"],
    trial_moderator: [
        "dashboard.view", "tickets.read", "tickets.respond", "tickets.close", "logs.read",
        "moderation.read", "moderation.warn", "moderation.timeout", "moderation.clear",
    ],
    moderator: [
        "dashboard.view", "tickets.read", "tickets.respond", "tickets.close", "logs.read",
        "moderation.read", "moderation.warn", "moderation.timeout", "moderation.clear", "moderation.kick", "moderation.channels", "moderation.jail", "incidents.read",
    ],
    head_moderator: [
        "dashboard.view", "tickets.read", "tickets.respond", "tickets.close", "logs.read", "audit.read",
        "moderation.read", "moderation.warn", "moderation.timeout", "moderation.clear", "moderation.kick", "moderation.ban", "moderation.channels", "moderation.jail",
        "incidents.read", "incidents.resolve",
    ],
    developer: ["dashboard.view", "logs.read", "audit.read", "settings.guild", "settings.bot", "settings.appearance", "settings.rules", "embeds.manage", "commands.manage"],
    admin: [
        "dashboard.view", "tickets.read", "tickets.respond", "tickets.close", "tickets.configure",
        "moderation.read", "moderation.warn", "moderation.timeout", "moderation.clear", "moderation.kick", "moderation.ban", "moderation.channels", "moderation.jail",
        "incidents.read", "incidents.resolve", "logs.read", "logs.configure", "audit.read",
        "settings.guild", "settings.security", "settings.bot", "settings.autorole", "settings.appearance", "settings.rules", "embeds.manage", "commands.manage",
    ],
    manager: [
        "dashboard.view", "tickets.read", "tickets.respond", "tickets.close", "tickets.configure",
        "moderation.read", "moderation.warn", "moderation.timeout", "moderation.clear", "moderation.kick", "moderation.ban", "moderation.channels", "moderation.jail",
        "incidents.read", "incidents.resolve", "logs.read", "logs.configure", "audit.read",
        "settings.guild", "settings.security", "settings.bot", "settings.autorole", "settings.appearance", "settings.rules", "embeds.manage", "commands.manage",
    ],
    owner: [
        "dashboard.view", "tickets.read", "tickets.respond", "tickets.close", "tickets.configure",
        "moderation.read", "moderation.warn", "moderation.timeout", "moderation.clear", "moderation.kick", "moderation.ban", "moderation.channels", "moderation.jail",
        "incidents.read", "incidents.resolve", "logs.read", "logs.configure", "audit.read",
        "settings.guild", "settings.cleanup", "settings.setup", "settings.roles", "settings.security", "settings.bot", "settings.autorole", "settings.appearance", "settings.rules", "embeds.manage", "commands.manage", "system.backup",
    ],
};
const AUTHORITY = {
    owner: 100,
    manager: 90,
    admin: 80,
    developer: 75,
    head_moderator: 70,
    moderator: 60,
    trial_moderator: 50,
    ticket_support: 40,
    staff: 30,
    helper: 20,
};
export function capabilitiesFor(access) {
    const levels = !access ? [] : Array.isArray(access) ? access : [access];
    return [...new Set(levels.flatMap((level) => ROLE_CAPABILITIES[level]))];
}
export function can(access, capability) {
    return capabilitiesFor(access).includes(capability);
}
export function accessForRoleIds(roleIds, assignments, isServerOwner = false) {
    if (isServerOwner)
        return ["owner"];
    const present = new Set(roleIds);
    return ACCESS_PRECEDENCE.filter((level) => {
        const definition = ROLE_DEFINITIONS.find((role) => role.access === level);
        const roleId = definition ? assignments[definition.key] : "";
        return Boolean(roleId && present.has(roleId));
    });
}
export function authorityFor(access) {
    return Math.max(0, ...access.map((level) => AUTHORITY[level]));
}
export function primaryLevel(access) {
    return primaryAccess(access);
}
export function timeoutLimitMinutes(access) {
    if (access.includes("trial_moderator") && !access.some((level) => AUTHORITY[level] > AUTHORITY.trial_moderator))
        return 60;
    if (access.includes("moderator") && !access.some((level) => AUTHORITY[level] > AUTHORITY.moderator))
        return 1_440;
    return 10_080;
}
export function clearLimit(access) {
    if (access.includes("trial_moderator") && !access.some((level) => AUTHORITY[level] > AUTHORITY.trial_moderator))
        return 25;
    return 100;
}
//# sourceMappingURL=permissions.js.map