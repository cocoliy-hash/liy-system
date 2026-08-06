import { createHash } from "node:crypto";
import { ChannelType, OverwriteType, PermissionFlagsBits, PermissionsBitField, } from "discord.js";
import { CHANNEL_TOPOLOGY, normalizeDiscordName, topologyNames, } from "../shared/topology.js";
import { runtime } from "./config.js";
export const SERVER_SETUP_CONFIRMATION = "APPLY PERMISSIONS";
const REQUIRED_BOT_PERMISSIONS = [
    [PermissionFlagsBits.ViewChannel, "View Channels"],
    [PermissionFlagsBits.SendMessages, "Send Messages"],
    [PermissionFlagsBits.ReadMessageHistory, "Read Message History"],
    [PermissionFlagsBits.EmbedLinks, "Embed Links"],
    [PermissionFlagsBits.AttachFiles, "Attach Files"],
    [PermissionFlagsBits.ManageChannels, "Manage Channels"],
    [PermissionFlagsBits.ManageRoles, "Manage Roles"],
    [PermissionFlagsBits.ManageMessages, "Manage Messages"],
    [PermissionFlagsBits.ManageThreads, "Manage Threads"],
    [PermissionFlagsBits.ViewAuditLog, "View Audit Log"],
    [PermissionFlagsBits.ModerateMembers, "Timeout Members"],
    [PermissionFlagsBits.KickMembers, "Kick Members"],
    [PermissionFlagsBits.BanMembers, "Ban Members"],
];
const BLOCKING_BOT_PERMISSIONS = [
    [PermissionFlagsBits.ManageChannels, "Manage Channels"],
    [PermissionFlagsBits.ManageRoles, "Manage Roles"],
];
const MEMBER_BASE_PERMISSIONS = [
    PermissionFlagsBits.ChangeNickname,
    PermissionFlagsBits.AddReactions,
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.SendMessagesInThreads,
    PermissionFlagsBits.EmbedLinks,
    PermissionFlagsBits.AttachFiles,
    PermissionFlagsBits.ReadMessageHistory,
    PermissionFlagsBits.UseExternalEmojis,
    PermissionFlagsBits.UseExternalStickers,
    PermissionFlagsBits.UseApplicationCommands,
    PermissionFlagsBits.Connect,
    PermissionFlagsBits.Speak,
    PermissionFlagsBits.Stream,
    PermissionFlagsBits.UseVAD,
];
const MANAGER_BASE_PERMISSIONS = [
    ...MEMBER_BASE_PERMISSIONS,
    PermissionFlagsBits.ViewAuditLog,
    PermissionFlagsBits.KickMembers,
    PermissionFlagsBits.BanMembers,
    PermissionFlagsBits.ModerateMembers,
    PermissionFlagsBits.ManageNicknames,
    PermissionFlagsBits.ManageMessages,
    PermissionFlagsBits.ManageThreads,
    PermissionFlagsBits.MoveMembers,
    PermissionFlagsBits.MuteMembers,
    PermissionFlagsBits.DeafenMembers,
];
const BASE_ROLE_PERMISSION_PROFILES = {
    manager: MANAGER_BASE_PERMISSIONS,
    developer: MEMBER_BASE_PERMISSIONS,
    serviceBot: [],
    member: MEMBER_BASE_PERMISSIONS,
    quarantine: [],
};
const PERMISSION_KEYS = [
    "ViewChannel",
    "SendMessages",
    "SendMessagesInThreads",
    "ReadMessageHistory",
    "AddReactions",
    "EmbedLinks",
    "AttachFiles",
    "UseApplicationCommands",
    "CreatePublicThreads",
    "CreatePrivateThreads",
    "ManageMessages",
    "ManageThreads",
    "ManageWebhooks",
    "Connect",
    "Speak",
    "Stream",
    "UseVAD",
    "MoveMembers",
    "MuteMembers",
    "DeafenMembers",
];
function denied() {
    return Object.fromEntries(PERMISSION_KEYS.map((key) => [key, false]));
}
function profile(values) {
    return { ...denied(), ...values };
}
const READ_ONLY = profile({ ViewChannel: true, ReadMessageHistory: true });
const TEXT_ACCESS = profile({
    ViewChannel: true,
    SendMessages: true,
    SendMessagesInThreads: true,
    ReadMessageHistory: true,
    AddReactions: true,
    EmbedLinks: true,
    AttachFiles: true,
    UseApplicationCommands: true,
});
const TEXT_MANAGE = profile({
    ...TEXT_ACCESS,
    CreatePublicThreads: true,
    CreatePrivateThreads: true,
    ManageMessages: true,
    ManageThreads: true,
});
const BOT_FULL = profile({
    ...TEXT_MANAGE,
    ManageWebhooks: true,
    Connect: true,
    Speak: true,
    Stream: true,
    UseVAD: true,
    MoveMembers: true,
    MuteMembers: true,
    DeafenMembers: true,
});
const VOICE_ACCESS = profile({ ViewChannel: true, Connect: true, Speak: true, Stream: true, UseVAD: true });
const VOICE_MANAGE = profile({ ...VOICE_ACCESS, MoveMembers: true, MuteMembers: true, DeafenMembers: true });
const JAIL_ACCESS = profile({ ViewChannel: true, SendMessages: true, ReadMessageHistory: true });
export class ServerSetupManager {
    store;
    client;
    constructor(store, client) {
        this.store = store;
        this.client = client;
    }
    async preview(guildId) {
        if (runtime.demoMode)
            return this.demoPreview();
        const context = await this.context(guildId);
        return this.previewFromContext(context);
    }
    async apply(guildId, actorId, actorName, fingerprint, confirmation) {
        if (confirmation !== SERVER_SETUP_CONFIRMATION)
            throw new Error(`Type ${SERVER_SETUP_CONFIRMATION} exactly before applying permissions.`);
        if (runtime.demoMode) {
            const preview = this.demoPreview();
            if (preview.fingerprint !== fingerprint)
                throw new Error("The setup preview changed. Refresh it before applying permissions.");
            return {
                updated: preview.resources.filter((entry) => entry.state === "ready").map((entry) => ({ id: entry.id, name: entry.actualName, key: entry.key })),
                skipped: preview.resources.filter((entry) => entry.state !== "ready").map((entry) => ({ key: entry.key, name: entry.expectedName, reason: entry.state })),
                failed: [],
                configured: ["Auto Role → member", "Core log and content channel mappings"],
                warnings: preview.warnings,
            };
        }
        const context = await this.context(guildId);
        const preview = this.previewFromContext(context);
        if (preview.fingerprint !== fingerprint)
            throw new Error("The server roles or channels changed. Refresh the setup preview before applying permissions.");
        if (!preview.canApply)
            throw new Error("Resolve the missing roles, hierarchy issues and bot permissions before applying the server setup.");
        const updated = [];
        const skipped = [];
        const failed = [];
        const configured = [];
        const applyWarnings = new Set(preview.warnings);
        const rolePermissionResult = await this.applyBaseRolePermissions(context);
        configured.push(...rolePermissionResult.updated);
        failed.push(...rolePermissionResult.failed);
        for (const resource of context.resources) {
            if (!resource.channel || resource.state !== "ready") {
                skipped.push({ key: resource.item.key, name: resource.item.name, reason: resource.state });
                continue;
            }
            const outcome = await this.applyResourcePermissions(context, resource.item, resource.channel);
            outcome.warnings.forEach((warning) => applyWarnings.add(warning));
            if (outcome.errors.length)
                failed.push({ key: resource.item.key, name: resource.channel.name, error: outcome.errors.join("; ").slice(0, 500) });
            else
                updated.push({ id: resource.channel.id, name: resource.channel.name, key: resource.item.key });
        }
        if (context.boosterRole && context.settings.roles.booster !== context.boosterRole.id) {
            await this.store.updateRoles(guildId, { ...context.settings.roles, booster: context.boosterRole.id });
            configured.push("Detected Server Booster role");
        }
        configured.push(...await this.configureDetectedResources(context));
        await this.store.audit({
            actorId,
            actorName,
            guildId,
            action: "server.setup.permissions",
            result: failed.length ? "failed" : "success",
            detail: `${updated.length} resources updated; ${skipped.length} skipped; ${failed.length} failed; ${configured.length} settings linked. No roles or channels were created, renamed or deleted.`,
        });
        return { updated, skipped, failed, configured, warnings: [...applyWarnings] };
    }
    async jailMember(member, actorId, actorName, reason) {
        const settings = this.store.getGuild(member.guild.id);
        if (!settings)
            throw new Error("The configured server is unavailable.");
        const botMember = member.guild.members.me ?? (await member.guild.members.fetchMe());
        if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles) || !botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
            throw new Error("Liy System needs Manage Roles and Manage Channels before jail isolation can be used.");
        }
        const quarantineRole = member.guild.roles.cache.get(settings.roles.quarantine) ?? (await member.guild.roles.fetch(settings.roles.quarantine).catch(() => undefined));
        if (!quarantineRole?.editable)
            throw new Error("Move the jailed role below the Liy System bot role.");
        const context = await this.context(member.guild.id);
        const existing = this.store.getJailAssignment(member.guild.id, member.id);
        if (existing)
            return existing;
        const overwriteSnapshots = {};
        for (const resource of context.resources) {
            const channel = resource.channel;
            if (!channel)
                continue;
            const overwrite = channel.permissionOverwrites.cache.get(member.id);
            overwriteSnapshots[channel.id] = overwrite
                ? { allow: overwrite.allow.bitfield.toString(), deny: overwrite.deny.bitfield.toString() }
                : null;
            const permissions = resource.item.access === "start"
                ? READ_ONLY
                : resource.item.access === "jailed"
                    ? JAIL_ACCESS
                    : denied();
            await channel.permissionOverwrites.edit(member, permissions, { reason: `Jailed by ${actorName}: ${reason}` });
        }
        const removableRoleIds = [
            settings.roles.manager,
            settings.roles.developer,
            settings.roles.admin,
            settings.roles.headModerator,
            settings.roles.moderator,
            settings.roles.trialModerator,
            settings.roles.ticketSupport,
            settings.roles.staff,
            settings.roles.helper,
            settings.roles.member,
            settings.roles.serviceBot,
            settings.roles.media,
            settings.roles.premium,
            settings.roles.hosted,
            settings.roles.vanity,
            settings.roles.tag,
        ].filter((id) => Boolean(id
            && member.roles.cache.has(id)
            && !member.guild.roles.cache.get(id)?.managed
            && member.guild.roles.cache.get(id)?.editable));
        if (removableRoleIds.length)
            await member.roles.remove(removableRoleIds, `Jailed by ${actorName}: ${reason}`);
        if (!member.roles.cache.has(quarantineRole.id))
            await member.roles.add(quarantineRole, `Jailed by ${actorName}: ${reason}`);
        const assignment = {
            guildId: member.guild.id,
            memberId: member.id,
            removedRoleIds: removableRoleIds,
            overwriteSnapshots,
            actorId,
            reason,
            jailedAt: new Date().toISOString(),
        };
        this.store.saveJailAssignment(assignment);
        return assignment;
    }
    async unjailMember(member, actorName, reason) {
        const settings = this.store.getGuild(member.guild.id);
        if (!settings)
            throw new Error("The configured server is unavailable.");
        const assignment = this.store.getJailAssignment(member.guild.id, member.id);
        if (assignment) {
            for (const [channelId, snapshot] of Object.entries(assignment.overwriteSnapshots)) {
                const channel = await member.guild.channels.fetch(channelId).catch(() => undefined);
                if (!channel || channel.isThread())
                    continue;
                if (!snapshot)
                    await channel.permissionOverwrites.delete(member, `Unjailed by ${actorName}: ${reason}`).catch(() => undefined);
                else
                    await channel.permissionOverwrites.edit(member, snapshotToOptions(snapshot), { reason: `Unjailed by ${actorName}: ${reason}` }).catch(() => undefined);
            }
        }
        const quarantineRole = settings.roles.quarantine ? member.guild.roles.cache.get(settings.roles.quarantine) : undefined;
        if (quarantineRole && member.roles.cache.has(quarantineRole.id))
            await member.roles.remove(quarantineRole, `Unjailed by ${actorName}: ${reason}`);
        const restoreIds = new Set([...(assignment?.removedRoleIds ?? []), settings.roles.member].filter(Boolean));
        const restorable = [...restoreIds].filter((id) => member.guild.roles.cache.get(id)?.editable);
        if (restorable.length)
            await member.roles.add(restorable, `Unjailed by ${actorName}: ${reason}`);
        this.store.deleteJailAssignment(member.guild.id, member.id);
    }
    async context(guildId) {
        const settings = this.store.getGuild(guildId);
        const guild = this.client.guilds.cache.get(guildId);
        if (!settings || !guild)
            throw new Error("The configured server is unavailable.");
        await Promise.all([guild.roles.fetch(), guild.channels.fetch()]);
        const appMember = guild.members.me ?? (await guild.members.fetchMe());
        const appBotRole = guild.roles.botRoleFor(this.client.user?.id ?? appMember.id) ?? appMember.roles.botRole;
        const boosterRole = guild.roles.premiumSubscriberRole;
        return { guild, settings, appMember, appBotRole: appBotRole ?? undefined, boosterRole: boosterRole ?? undefined, resources: this.resolveResources(guild) };
    }
    resolveResources(guild) {
        const channels = [...guild.channels.cache.values()].filter((channel) => !channel.isThread());
        const resolved = new Map();
        const result = [];
        for (const item of CHANNEL_TOPOLOGY) {
            const parent = item.parentKey ? resolved.get(item.parentKey) : undefined;
            const candidates = channels.filter((channel) => {
                if (!topologyNames(item).includes(normalizeDiscordName(channel.name)))
                    return false;
                if (item.parentKey && channel.parentId !== parent?.id)
                    return false;
                if (!item.parentKey && channel.parentId)
                    return false;
                return true;
            });
            const channel = candidates.find((candidate) => matchesKind(candidate, item.kind)) ?? candidates[0];
            const state = !channel ? "missing" : matchesKind(channel, item.kind) ? "ready" : "type-mismatch";
            if (channel && state === "ready")
                resolved.set(item.key, channel);
            result.push({ item, channel, state });
        }
        return result;
    }
    previewFromContext(context) {
        const resources = context.resources.map(({ item, channel, state }) => ({
            key: item.key,
            label: resourceLabel(item),
            expectedName: item.name,
            kind: item.kind,
            parentKey: item.parentKey,
            id: channel?.id,
            actualName: channel?.name,
            parentName: channel?.parent?.name,
            state,
        }));
        const roles = this.rolePreview(context);
        const missingBotPermissions = REQUIRED_BOT_PERMISSIONS.filter(([permission]) => !context.appMember.permissions.has(permission)).map(([, label]) => label);
        const blockingBotPermissions = BLOCKING_BOT_PERMISSIONS
            .filter(([permission]) => !context.appMember.permissions.has(permission))
            .map(([, label]) => label);
        const warnings = [
            "The setup applies the reviewed base permissions to mods, devs, bot, member and jailed, then updates channel/category overwrites. It never creates, renames or deletes resources.",
            "Liy System cannot grant permissions to its own managed app role. Missing server permissions must be enabled manually in Discord.",
            "The manual bot role receives limited channel access; the managed Liy System app role and bot member receive operational access.",
        ];
        if (!context.boosterRole)
            warnings.push("Discord's managed Server Booster role was not found. The boost category will remain private until the role exists.");
        if (resources.some((entry) => entry.state !== "ready"))
            warnings.push("Missing or mismatched resources are skipped. Create or rename them, then scan again.");
        const blockingRoles = roles.filter((role) => role.key !== "booster" && role.state !== "ready");
        const canApply = blockingRoles.length === 0 && blockingBotPermissions.length === 0 && Boolean(context.appBotRole);
        const fingerprint = createHash("sha256").update(JSON.stringify({
            guildId: context.guild.id,
            resources: resources.map((entry) => [entry.key, entry.id, entry.state]),
            roles: roles.map((entry) => [entry.key, entry.id, entry.state]),
            permissions: context.appMember.permissions.bitfield.toString(),
        })).digest("hex");
        return {
            confirmation: SERVER_SETUP_CONFIRMATION,
            fingerprint,
            canApply,
            plannedResources: resources.length,
            readyResources: resources.filter((entry) => entry.state === "ready").length,
            missingResources: resources.filter((entry) => entry.state !== "ready").length,
            resources,
            roles,
            missingBotPermissions,
            blockingBotPermissions,
            warnings,
        };
    }
    rolePreview(context) {
        const appPosition = context.appBotRole?.position ?? context.appMember.roles.highest.position;
        const mapped = [
            ["owner", "liy", context.settings.roles.owner],
            ["manager", "mods", context.settings.roles.manager],
            ["developer", "devs", context.settings.roles.developer],
            ["serviceBot", "bot", context.settings.roles.serviceBot],
            ["member", "member", context.settings.roles.member],
            ["quarantine", "jailed", context.settings.roles.quarantine],
        ];
        const expectedOrder = {
            manager: "developer",
            developer: "serviceBot",
            serviceBot: "member",
            member: "quarantine",
        };
        const mappedRoles = new Map(mapped.map(([key, _label, id]) => [key, id ? context.guild.roles.cache.get(id) : undefined]));
        const previews = mapped.map(([key, label, id]) => {
            const role = id ? context.guild.roles.cache.get(id) : undefined;
            if (!role)
                return { key, label, id: id || undefined, state: "missing", source: "mapped", note: "Map this role in Role access." };
            const relativeToAppOk = key === "owner" ? role.position > appPosition : role.position < appPosition;
            const lowerKey = expectedOrder[key];
            const lowerRole = lowerKey ? mappedRoles.get(lowerKey) : undefined;
            const orderOk = !lowerRole || role.position > lowerRole.position;
            const hierarchyOk = relativeToAppOk && orderOk;
            const note = !relativeToAppOk
                ? key === "owner"
                    ? "Move liy above the Liy System app role."
                    : `Move ${role.name} below the Liy System app role.`
                : !orderOk && lowerRole
                    ? `Move ${role.name} above ${lowerRole.name}.`
                    : undefined;
            return {
                key,
                label,
                id: role.id,
                name: role.name,
                state: hierarchyOk ? "ready" : "hierarchy",
                source: "mapped",
                note,
            };
        });
        previews.push({
            key: "appBot",
            label: "Liy System app role",
            id: context.appBotRole?.id,
            name: context.appBotRole?.name,
            state: context.appBotRole ? "ready" : "missing",
            source: "discord-managed",
            note: context.appBotRole ? "Detected from the bot integration." : "Reinvite the bot or check the Discord integration.",
        });
        previews.push({
            key: "booster",
            label: "Server Booster",
            id: context.boosterRole?.id,
            name: context.boosterRole?.name,
            state: context.boosterRole ? "ready" : "missing",
            source: "discord-managed",
            note: context.boosterRole ? "Detected automatically. It is never assigned or removed by Liy System." : "Discord creates this managed role after the server receives a boost.",
        });
        return previews;
    }
    async applyResourcePermissions(context, item, channel) {
        const targets = [
            ["@everyone", context.guild.roles.everyone, permissionsFor(item.key, "everyone"), OverwriteType.Role],
            ["mods", context.guild.roles.cache.get(context.settings.roles.manager), permissionsFor(item.key, "manager"), OverwriteType.Role],
            ["devs", context.guild.roles.cache.get(context.settings.roles.developer), permissionsFor(item.key, "developer"), OverwriteType.Role],
            ["member", context.guild.roles.cache.get(context.settings.roles.member), permissionsFor(item.key, "member"), OverwriteType.Role],
            ["jailed", context.guild.roles.cache.get(context.settings.roles.quarantine), permissionsFor(item.key, "quarantine"), OverwriteType.Role],
            ["bot", context.guild.roles.cache.get(context.settings.roles.serviceBot), permissionsFor(item.key, "serviceBot"), OverwriteType.Role],
            ["Server Booster", context.boosterRole, permissionsFor(item.key, "booster"), OverwriteType.Role],
            ["Liy System app role", context.appBotRole?.editable ? context.appBotRole : undefined, permissionsFor(item.key, "appBot"), OverwriteType.Role],
            ["Liy System bot member", context.appMember, permissionsFor(item.key, "appBot"), OverwriteType.Member],
        ];
        const warnings = [];
        if (context.appBotRole && !context.appBotRole.editable) {
            warnings.push("The managed Liy System app role is protected by Discord; operational channel access was applied directly to the bot member instead.");
        }
        const overwrites = new Map(channel.permissionOverwrites.cache.map((overwrite) => [overwrite.id, overwrite]));
        for (const [label, target, permissions, type] of targets) {
            if (!target)
                continue;
            if (!permissions) {
                if (label === "Server Booster")
                    overwrites.delete(target.id);
                continue;
            }
            const { allow, deny } = permissionProfileBits(permissions);
            overwrites.set(target.id, { id: target.id, type, allow, deny });
        }
        try {
            await channel.permissionOverwrites.set([...overwrites.values()], "Liy System server permission setup");
            return { errors: [], warnings };
        }
        catch (error) {
            return {
                errors: [error instanceof Error ? error.message : "Discord rejected the channel permission update"],
                warnings,
            };
        }
    }
    async applyBaseRolePermissions(context) {
        const updated = [];
        const failed = [];
        for (const [key, permissions] of Object.entries(BASE_ROLE_PERMISSION_PROFILES)) {
            const roleId = context.settings.roles[key];
            const role = roleId ? context.guild.roles.cache.get(roleId) : undefined;
            if (!role)
                continue;
            if (!role.editable) {
                failed.push({ key: `role:${key}`, name: role.name, error: "Role is not editable. Move it below the Liy System app role." });
                continue;
            }
            const expected = new PermissionsBitField([...permissions]);
            if (role.permissions.bitfield === expected.bitfield)
                continue;
            try {
                await role.setPermissions(expected, "Liy System server access profile");
                updated.push(`Role permissions → ${role.name}`);
            }
            catch (error) {
                failed.push({ key: `role:${key}`, name: role.name, error: error instanceof Error ? error.message.slice(0, 500) : "Discord rejected the role permission update." });
            }
        }
        return { updated, failed };
    }
    async configureDetectedResources(context) {
        const byKey = new Map(context.resources.filter((entry) => entry.channel && entry.state === "ready").map((entry) => [entry.item.key, entry.channel]));
        const configured = [];
        const memberRoleId = context.settings.roles.member;
        if (memberRoleId && (!context.settings.autoRole.enabled
            || context.settings.autoRole.roleId !== memberRoleId)) {
            await this.store.updateAutoRole(context.guild.id, { enabled: true, roleId: memberRoleId, delaySeconds: Math.max(1, context.settings.autoRole.delaySeconds || 2) });
            configured.push("Auto Role → member");
        }
        const botLog = byKey.get("botLog");
        const modLog = byKey.get("modLog");
        const securityLog = byKey.get("securityLog");
        if (botLog || modLog || securityLog) {
            await this.store.updateLogging(context.guild.id, {
                ...context.settings.logging,
                channelId: botLog?.id ?? context.settings.logging.channelId,
                joinChannelId: botLog?.id ?? context.settings.logging.joinChannelId,
                leaveChannelId: botLog?.id ?? context.settings.logging.leaveChannelId,
                moderationChannelId: modLog?.id ?? context.settings.logging.moderationChannelId,
                antiNukeChannelId: securityLog?.id ?? context.settings.logging.antiNukeChannelId,
                antiRaidChannelId: securityLog?.id ?? context.settings.logging.antiRaidChannelId,
                jailChannelId: modLog?.id ?? context.settings.logging.jailChannelId,
            });
            configured.push("Core log routes");
        }
        if (securityLog && context.settings.security.alertChannelId !== securityLog.id) {
            await this.store.updateSecurity(context.guild.id, { ...context.settings.security, alertChannelId: securityLog.id });
            configured.push("Security alerts → sec-log");
        }
        const welcome = byKey.get("welcome");
        if (welcome && context.settings.welcome.channelId !== welcome.id) {
            const { deleteAfterSeconds: _deleteAfterSeconds, ...welcomeSettings } = context.settings.welcome;
            await this.store.updateWelcome(context.guild.id, { ...welcomeSettings, channelId: welcome.id });
            configured.push("Welcome → welc");
        }
        const rules = byKey.get("rules");
        if (rules && context.settings.rulesPanel.channelId !== rules.id) {
            const { panelMessageId: _panelMessageId, panelMessageChannelId: _panelMessageChannelId, ...rulesSettings } = context.settings.rulesPanel;
            await this.store.updateRulesPanel(context.guild.id, { ...rulesSettings, channelId: rules.id });
            configured.push("Rules panel → rules");
        }
        const contentChannelKeys = {
            welcome: "welcome",
            commands: "commands",
            news: "news",
            changelog: "changelog",
            repo: "repo",
            status: "status",
        };
        const messages = context.settings.serverContent.messages.map((message) => {
            const channel = byKey.get(contentChannelKeys[message.key]);
            return channel ? { ...message, channelId: channel.id } : message;
        });
        if (messages.some((message, index) => message.channelId !== context.settings.serverContent.messages[index]?.channelId)) {
            await this.store.updateServerContent(context.guild.id, { messages });
            configured.push("Managed content destinations");
        }
        return configured;
    }
    demoPreview() {
        const resources = CHANNEL_TOPOLOGY.map((item, index) => ({
            key: item.key,
            label: resourceLabel(item),
            expectedName: item.name,
            kind: item.kind,
            parentKey: item.parentKey,
            id: `1000000000001${String(index).padStart(4, "0")}`,
            actualName: item.name,
            state: "ready",
        }));
        const roles = [
            ["owner", "liy"], ["manager", "mods"], ["developer", "devs"], ["serviceBot", "bot"], ["member", "member"], ["quarantine", "jailed"], ["appBot", "liy system"], ["booster", "Server Booster"],
        ].map(([key, label], index) => ({ key: key, label, id: `1000000000002${String(index).padStart(4, "0")}`, name: label, state: "ready", source: key === "appBot" || key === "booster" ? "discord-managed" : "mapped" }));
        const fingerprint = createHash("sha256").update(JSON.stringify({ resources, roles })).digest("hex");
        return { confirmation: SERVER_SETUP_CONFIRMATION, fingerprint, canApply: true, plannedResources: resources.length, readyResources: resources.length, missingResources: 0, resources, roles, missingBotPermissions: [], blockingBotPermissions: [], warnings: ["Demo mode does not change Discord."] };
    }
}
function matchesKind(channel, kind) {
    if (kind === "category")
        return channel.type === ChannelType.GuildCategory;
    if (kind === "forum")
        return channel.type === ChannelType.GuildForum;
    if (kind === "voice")
        return channel.type === ChannelType.GuildVoice;
    if (kind === "announcement")
        return channel.type === ChannelType.GuildAnnouncement || channel.type === ChannelType.GuildText;
    return channel.type === ChannelType.GuildText || channel.type === ChannelType.GuildAnnouncement;
}
function resourceLabel(item) {
    return `${item.kind === "category" ? "Category" : "Channel"} · ${item.parentKey ? `${item.parentKey} / ` : ""}${item.name}`;
}
function permissionsFor(resourceKey, role) {
    if (role === "appBot")
        return BOT_FULL;
    const start = new Set(["start", "welcome", "rules"]);
    const liy = new Set(["liy", "news", "changelog", "repo", "status"]);
    const dev = new Set(["dev", "config", "testing"]);
    const hub = new Set(["hub", "chat", "commands", "help", "voice"]);
    const boost = new Set(["boost", "boostChat"]);
    const ops = new Set(["ops", "modOnly", "modLog", "securityLog", "botLog"]);
    const jail = new Set(["jail", "jailed"]);
    if (start.has(resourceKey)) {
        if (role === "everyone" || role === "member" || role === "manager" || role === "developer" || role === "quarantine" || role === "serviceBot")
            return READ_ONLY;
        return undefined;
    }
    if (liy.has(resourceKey)) {
        if (role === "everyone" || role === "quarantine")
            return denied();
        if (role === "booster")
            return undefined;
        if (role === "member")
            return READ_ONLY;
        if (role === "developer")
            return resourceKey === "status" ? READ_ONLY : TEXT_ACCESS;
        if (role === "manager")
            return resourceKey === "news" ? TEXT_ACCESS : READ_ONLY;
        if (role === "serviceBot")
            return resourceKey === "status" ? TEXT_ACCESS : READ_ONLY;
    }
    if (dev.has(resourceKey)) {
        if (role === "developer")
            return TEXT_MANAGE;
        if (role === "serviceBot")
            return resourceKey === "testing" ? TEXT_ACCESS : denied();
        return denied();
    }
    if (hub.has(resourceKey)) {
        if (role === "everyone" || role === "quarantine")
            return denied();
        if (role === "booster")
            return undefined;
        if (resourceKey === "voice") {
            if (role === "manager")
                return VOICE_MANAGE;
            if (role === "member" || role === "developer" || role === "serviceBot")
                return VOICE_ACCESS;
        }
        if (role === "manager")
            return TEXT_MANAGE;
        if (role === "developer")
            return resourceKey === "help" ? TEXT_MANAGE : TEXT_ACCESS;
        if (role === "member" || role === "serviceBot") {
            if (resourceKey === "help")
                return profile({ ...TEXT_ACCESS, CreatePublicThreads: true });
            return TEXT_ACCESS;
        }
    }
    if (boost.has(resourceKey)) {
        if (role === "booster")
            return TEXT_ACCESS;
        if (role === "manager")
            return TEXT_MANAGE;
        return denied();
    }
    if (ops.has(resourceKey)) {
        if (role === "manager")
            return resourceKey === "modOnly" ? TEXT_MANAGE : READ_ONLY;
        if (role === "developer")
            return resourceKey === "securityLog" || resourceKey === "botLog" ? READ_ONLY : denied();
        if (role === "serviceBot")
            return resourceKey === "botLog" ? TEXT_ACCESS : denied();
        return denied();
    }
    if (jail.has(resourceKey)) {
        if (role === "quarantine")
            return JAIL_ACCESS;
        if (role === "manager")
            return TEXT_MANAGE;
        return denied();
    }
    return undefined;
}
function permissionProfileBits(profile) {
    const allow = new PermissionsBitField();
    const deny = new PermissionsBitField();
    for (const key of PERMISSION_KEYS) {
        const bit = PermissionFlagsBits[key];
        if (profile[key] === true)
            allow.add(bit);
        else if (profile[key] === false)
            deny.add(bit);
    }
    return { allow, deny };
}
function snapshotToOptions(snapshot) {
    const allow = new PermissionsBitField(BigInt(snapshot.allow));
    const deny = new PermissionsBitField(BigInt(snapshot.deny));
    const options = {};
    for (const [name, bit] of Object.entries(PermissionFlagsBits)) {
        options[name] = allow.has(bit) ? true : deny.has(bit) ? false : null;
    }
    return options;
}
//# sourceMappingURL=setup.js.map