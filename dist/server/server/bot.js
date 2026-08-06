import { createHash } from "node:crypto";
import { ActionRowBuilder, ActivityType as DiscordActivityType, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, Client, EmbedBuilder, Events, GatewayIntentBits, ModalBuilder, Partials, NewsChannel, PermissionFlagsBits, StringSelectMenuBuilder, TextChannel, TextInputBuilder, TextInputStyle, } from "discord.js";
import { ARCHIVED_CONFIRMATION, FOUNDATION_BLUEPRINT, foundationNames, normalizeDiscordName, planArchivedTargets, summarizeFoundation, } from "../shared/foundation.js";
import { ROLE_DEFINITIONS, requiredRoleKeys } from "../shared/roles.js";
import { safeTemplate } from "../shared/validation.js";
import { runtime } from "./config.js";
import { CustomCommandManager } from "./commands.js";
import { accessForRoleIds, authorityFor, can, clearLimit, primaryLevel, timeoutLimitMinutes } from "./permissions.js";
import { SecurityEngine } from "./security.js";
const BRAND_ACCENT = 0x8b5cf6;
const cooldowns = new Map();
const TICKET_ROUTE_PREFIX = {
    support: "support",
    "report-profile": "report",
};
const DANGEROUS_AUTO_ROLE_PERMISSIONS = [
    PermissionFlagsBits.Administrator,
    PermissionFlagsBits.ManageGuild,
    PermissionFlagsBits.ManageRoles,
    PermissionFlagsBits.ManageChannels,
    PermissionFlagsBits.ManageWebhooks,
    PermissionFlagsBits.BanMembers,
    PermissionFlagsBits.KickMembers,
    PermissionFlagsBits.ModerateMembers,
    PermissionFlagsBits.ManageMessages,
    PermissionFlagsBits.MentionEveryone,
    PermissionFlagsBits.ViewAuditLog,
];
const COMMAND_CAPABILITIES = {
    clear: "moderation.clear",
    timeout: "moderation.timeout",
    warn: "moderation.warn",
    warnings: "moderation.read",
    kick: "moderation.kick",
    ban: "moderation.ban",
    unban: "moderation.ban",
    lock: "moderation.channels",
    unlock: "moderation.channels",
    slowmode: "moderation.channels",
};
export class LiyBot {
    store;
    client;
    security;
    customCommands;
    closingTickets = new Set();
    foundationRuns = new Set();
    archivedCleanupRuns = new Set();
    startedAt = Date.now();
    presenceTimer;
    presenceIndex = 0;
    constructor(store) {
        this.store = store;
        this.client = new Client({
            intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildModeration],
            partials: [Partials.Channel, Partials.Message, Partials.GuildMember],
            allowedMentions: { parse: [], repliedUser: false },
        });
        this.security = new SecurityEngine(store);
        this.customCommands = new CustomCommandManager(store, this.client);
        this.attachListeners();
    }
    async start() {
        if (runtime.demoMode)
            return;
        await this.client.login(runtime.token);
    }
    async stop() {
        if (this.presenceTimer)
            clearInterval(this.presenceTimer);
        this.security.stop();
        this.client.destroy();
    }
    getStatus() {
        return {
            online: runtime.demoMode || this.client.isReady(),
            ping: runtime.demoMode ? 24 : this.client.isReady() ? Math.round(this.client.ws.ping) : null,
            uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1_000),
        };
    }
    async accessForUser(userId) {
        if (runtime.demoMode)
            return Object.fromEntries(this.store.getConfig().guilds.map((guild) => [guild.id, ["owner"]]));
        if (!this.client.isReady())
            throw new Error("Discord role verification is unavailable while the bot is offline.");
        const access = {};
        for (const settings of this.store.getConfig().guilds) {
            const guild = this.client.guilds.cache.get(settings.id);
            if (!guild)
                continue;
            const member = guild.members.cache.get(userId) ?? (await guild.members.fetch(userId).catch(() => undefined));
            if (!member)
                continue;
            const levels = this.memberAccess(member, settings);
            if (can(levels, "dashboard.view"))
                access[guild.id] = levels;
        }
        return access;
    }
    async guildSummaries(access) {
        return Promise.all(this.store.getConfig().guilds.filter((settings) => access[settings.id]).map(async (settings) => {
            if (runtime.demoMode)
                return { id: settings.id, label: settings.label, memberCount: settings.kind === "main" ? 128 : 18, access: primaryLevel(access[settings.id]), botPresent: true };
            const guild = this.client.guilds.cache.get(settings.id);
            return {
                id: settings.id,
                label: guild?.name ?? settings.label,
                iconUrl: guild?.iconURL({ size: 64 }) ?? undefined,
                memberCount: guild?.memberCount ?? 0,
                access: primaryLevel(access[settings.id]),
                botPresent: Boolean(guild),
            };
        }));
    }
    async channels(guildId) {
        if (runtime.demoMode) {
            return [
                { id: "100000000000000100", name: "welc", type: "text" },
                { id: "100000000000000101", name: "rules", type: "text" },
                { id: "100000000000000102", name: "staff-only", type: "text" },
                { id: "100000000000000103", name: "dev", type: "category" },
                { id: "100000000000000104", name: "testing", type: "text", parentName: "dev" },
                { id: "100000000000000105", name: "updates", type: "category" },
                { id: "100000000000000106", name: "news", type: "text", parentName: "updates" },
                { id: "100000000000000107", name: "misc-updates", type: "text", parentName: "updates" },
                { id: "100000000000000108", name: "changelog", type: "text", parentName: "updates" },
                { id: "100000000000000109", name: "access", type: "text", parentName: "updates" },
                { id: "100000000000000110", name: "hosting", type: "text", parentName: "updates" },
                { id: "100000000000000111", name: "support", type: "category" },
                { id: "100000000000000112", name: "reps", type: "text", parentName: "support" },
                { id: "100000000000000113", name: "boosts", type: "text", parentName: "support" },
                { id: "100000000000000114", name: "chill", type: "category" },
                { id: "100000000000000115", name: "chat", type: "text", parentName: "chill" },
                { id: "100000000000000116", name: "cmds", type: "text", parentName: "chill" },
                { id: "100000000000000118", name: "vc", type: "voice", parentName: "chill" },
                { id: "100000000000000119", name: "premium", type: "category" },
                { id: "100000000000000120", name: "chat", type: "text", parentName: "premium" },
                { id: "100000000000000121", name: "hosted", type: "category" },
                { id: "100000000000000122", name: "status", type: "text", parentName: "hosted" },
                { id: "100000000000000123", name: "restarts", type: "text", parentName: "hosted" },
                { id: "100000000000000124", name: "logs", type: "category" },
                { id: "100000000000000125", name: "antinuke-logs", type: "text", parentName: "logs" },
                { id: "100000000000000126", name: "antiraid-logs", type: "text", parentName: "logs" },
                { id: "100000000000000127", name: "jail-logs", type: "text", parentName: "logs" },
                { id: "100000000000000128", name: "modlogs", type: "text", parentName: "logs" },
                { id: "100000000000000129", name: "logs", type: "text", parentName: "logs" },
                { id: "100000000000000130", name: "jail", type: "category" },
                { id: "100000000000000131", name: "jailed", type: "text", parentName: "jail" },
            ];
        }
        const guild = this.client.guilds.cache.get(guildId);
        if (!guild)
            return [];
        const channels = await guild.channels.fetch();
        return channels
            .filter((channel) => channel && [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildCategory, ChannelType.GuildForum, ChannelType.GuildVoice].includes(channel.type))
            .map((channel) => ({
            id: channel.id,
            name: channel.name,
            type: channel.type === ChannelType.GuildCategory ? "category"
                : channel.type === ChannelType.GuildForum ? "forum"
                    : channel.type === ChannelType.GuildVoice ? "voice"
                        : "text",
            parentName: channel.parent?.name,
        }))
            .sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
    }
    async roles(guildId) {
        if (runtime.demoMode) {
            return ROLE_DEFINITIONS.map((definition, index) => ({
                id: runtime.guild.roles[definition.key] || `100000000000000${String(index + 30).padStart(3, "0")}`,
                name: definition.label,
                position: 100 - index,
                color: definition.key === "owner" ? "#E5484D" : "#99A1AA",
                managed: false,
                belowBot: definition.key !== "owner",
            }));
        }
        const guild = this.client.guilds.cache.get(guildId);
        if (!guild)
            return [];
        await guild.roles.fetch();
        const botPosition = guild.members.me?.roles.highest.position ?? Number.MAX_SAFE_INTEGER;
        return [...guild.roles.cache.values()]
            .filter((role) => role.id !== guild.roles.everyone.id)
            .map((role) => ({ id: role.id, name: role.name, position: role.position, color: role.hexColor, managed: role.managed, belowBot: role.position < botPosition }))
            .sort((a, b) => b.position - a.position || a.name.localeCompare(b.name));
    }
    async validateRoleAssignments(guildId, assignments) {
        if (runtime.demoMode)
            return;
        const guild = this.client.guilds.cache.get(guildId);
        if (!guild)
            throw new Error("The configured server is unavailable.");
        const member = guild.members.me ?? (await guild.members.fetchMe());
        await guild.roles.fetch();
        const selected = Object.entries(assignments).filter((entry) => Boolean(entry[1]));
        for (const [key, roleId] of selected) {
            const role = guild.roles.cache.get(roleId);
            if (!role || role.id === guild.roles.everyone.id)
                throw new Error(`The selected ${key} role no longer exists.`);
            if (role.managed)
                throw new Error(`${role.name} is controlled by an integration and cannot be used in the role matrix.`);
        }
        const ownerRole = guild.roles.cache.get(assignments.owner);
        if (!ownerRole || ownerRole.position <= member.roles.highest.position)
            throw new Error("Move the configured Owner role above the Liy System bot role.");
        const belowBotKeys = ROLE_DEFINITIONS.map((role) => role.key).filter((key) => key !== "owner" && key !== "member");
        for (const key of belowBotKeys) {
            const roleId = assignments[key];
            const role = roleId ? guild.roles.cache.get(roleId) : undefined;
            if (role && role.position >= member.roles.highest.position)
                throw new Error(`Move the Liy System bot role above ${role.name}.`);
        }
        const orderedKeys = ["manager", "developer", "admin", "serviceBot", "media", "premium", "hosted", "vanity", "tag", "quarantine"];
        const orderedRoles = orderedKeys.map((key) => guild.roles.cache.get(assignments[key])).filter((role) => Boolean(role));
        for (let index = 1; index < orderedRoles.length; index += 1) {
            if (orderedRoles[index - 1].position <= orderedRoles[index].position) {
                throw new Error(`Move ${orderedRoles[index - 1].name} above ${orderedRoles[index].name} to match the configured role order.`);
            }
        }
    }
    async validateAutoRole(guildId, autoRole) {
        if (!autoRole.enabled || runtime.demoMode)
            return;
        const settings = this.store.getGuild(guildId);
        const guild = this.client.guilds.cache.get(guildId);
        if (!settings || !guild)
            throw new Error("The configured server is unavailable.");
        await guild.roles.fetch();
        const role = guild.roles.cache.get(autoRole.roleId);
        if (!role)
            throw new Error("The selected Auto Role no longer exists.");
        this.assertSafeAutoRole(guild, settings, role);
    }
    customEmbedOptions(settings, payload) {
        const hasEmbed = Boolean(payload.title || payload.description || payload.imageUrl || payload.thumbnailUrl || payload.fields.length || payload.authorName || payload.footerText);
        const embeds = [];
        if (hasEmbed) {
            const embed = new EmbedBuilder().setColor(this.color(payload.color));
            if (payload.title)
                embed.setTitle(payload.title);
            if (payload.url)
                embed.setURL(payload.url);
            if (payload.description)
                embed.setDescription(payload.description);
            const authorName = payload.authorName || settings.appearance.embedAuthor;
            const authorIconUrl = payload.authorIconUrl || (!payload.authorName ? settings.appearance.embedAuthorIconUrl : "");
            if (authorName)
                embed.setAuthor({ name: authorName, ...(payload.authorUrl ? { url: payload.authorUrl } : {}), ...(authorIconUrl ? { iconURL: authorIconUrl } : {}) });
            if (payload.thumbnailUrl)
                embed.setThumbnail(payload.thumbnailUrl);
            if (payload.imageUrl)
                embed.setImage(payload.imageUrl);
            if (payload.fields.length)
                embed.addFields(payload.fields);
            const footerText = payload.footerText || settings.appearance.embedFooter;
            const footerIconUrl = payload.footerIconUrl || (!payload.footerText ? settings.appearance.embedFooterIconUrl : "");
            if (footerText)
                embed.setFooter({ text: footerText, ...(footerIconUrl ? { iconURL: footerIconUrl } : {}) });
            if (payload.timestamp)
                embed.setTimestamp();
            embeds.push(embed);
        }
        const components = payload.buttons.length
            ? [new ActionRowBuilder().addComponents(payload.buttons.map((button) => {
                    const builder = new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(button.label).setURL(button.url);
                    if (button.emoji)
                        builder.setEmoji(button.emoji);
                    return builder;
                }))]
            : [];
        return { content: payload.content || undefined, embeds, components, allowedMentions: { parse: [] } };
    }
    async customEmbedChannel(guildId, channelId) {
        const settings = this.store.getGuild(guildId);
        if (!settings)
            throw new Error("The configured server is unavailable.");
        const guild = this.client.guilds.cache.get(guildId);
        const channel = guild ? await guild.channels.fetch(channelId).catch(() => undefined) : undefined;
        if (!channel?.isTextBased() || channel.isDMBased() || !("messages" in channel))
            throw new Error("Select a valid text channel for this embed.");
        return { settings, channel };
    }
    async sendCustomEmbed(guildId, payload, actorId, actorName) {
        if (runtime.demoMode) {
            const messageId = `10000000000000${String(Date.now()).slice(-4)}`;
            await this.store.audit({ actorId, actorName, guildId, action: "embeds.send", result: "success", detail: `Demo preview; message=${messageId}; fields=${payload.fields.length}; buttons=${payload.buttons.length}` });
            return { channelId: payload.channelId, messageId };
        }
        const { settings, channel } = await this.customEmbedChannel(guildId, payload.channelId);
        const message = await channel.send(this.customEmbedOptions(settings, payload));
        await this.store.audit({ actorId, actorName, guildId, action: "embeds.send", result: "success", detail: `channel=${channel.id}; message=${message.id}; fields=${payload.fields.length}; buttons=${payload.buttons.length}` });
        return { channelId: channel.id, messageId: message.id };
    }
    async updateCustomEmbed(guildId, messageId, payload, actorId, actorName) {
        if (runtime.demoMode) {
            await this.store.audit({ actorId, actorName, guildId, action: "embeds.update", result: "success", detail: `Demo preview; message=${messageId}` });
            return { channelId: payload.channelId, messageId };
        }
        const { settings, channel } = await this.customEmbedChannel(guildId, payload.channelId);
        const message = await channel.messages.fetch(messageId).catch(() => undefined);
        if (!message)
            throw new Error("The selected Discord message no longer exists in that channel.");
        if (message.author.id !== this.client.user?.id)
            throw new Error("Only messages created by Liy System can be edited here.");
        await message.edit(this.customEmbedOptions(settings, payload));
        await this.store.audit({ actorId, actorName, guildId, action: "embeds.update", result: "success", detail: `channel=${channel.id}; message=${message.id}; fields=${payload.fields.length}; buttons=${payload.buttons.length}` });
        return { channelId: channel.id, messageId: message.id };
    }
    async deleteCustomEmbed(guildId, channelId, messageId, actorId, actorName) {
        if (runtime.demoMode) {
            await this.store.audit({ actorId, actorName, guildId, action: "embeds.delete", result: "success", detail: `Demo preview; channel=${channelId}; message=${messageId}` });
            return;
        }
        const { channel } = await this.customEmbedChannel(guildId, channelId);
        const message = await channel.messages.fetch(messageId).catch(() => undefined);
        if (!message)
            throw new Error("The selected Discord message no longer exists in that channel.");
        if (message.author.id !== this.client.user?.id)
            throw new Error("Only messages created by Liy System can be deleted here.");
        await message.delete();
        await this.store.audit({ actorId, actorName, guildId, action: "embeds.delete", result: "success", detail: `channel=${channel.id}; message=${messageId}` });
    }
    async foundationStatus(guildId) {
        if (runtime.demoMode) {
            const found = Object.fromEntries(FOUNDATION_BLUEPRINT.map((item, index) => [item.key, `100000000000001${String(index).padStart(3, "0")}`]));
            return summarizeFoundation(found, { manageChannels: true, manageRoles: true, viewAuditLog: true, roleHierarchy: true, roleMatrix: true }, true);
        }
        const settings = this.store.getGuild(guildId);
        const guild = this.client.guilds.cache.get(guildId);
        if (!settings || !guild) {
            return summarizeFoundation({}, { manageChannels: false, manageRoles: false, viewAuditLog: false, roleHierarchy: false, roleMatrix: false }, false);
        }
        const resources = await this.findFoundationChannels(guild);
        const member = guild.members.me ?? (await guild.members.fetchMe().catch(() => undefined));
        await guild.roles.fetch();
        const ownerRole = settings.roles.owner ? guild.roles.cache.get(settings.roles.owner) : undefined;
        const configuredRoleIds = requiredRoleKeys().map((key) => settings.roles[key]);
        const configuredRoles = configuredRoleIds.map((id) => guild.roles.cache.get(id));
        const roleMatrix = configuredRoleIds.every(Boolean) &&
            new Set(configuredRoleIds).size === configuredRoleIds.length &&
            configuredRoles.every((role) => Boolean(role && !role.managed));
        const managedRoles = ROLE_DEFINITIONS.filter((definition) => definition.key !== "owner" && definition.key !== "member")
            .map((definition) => settings.roles[definition.key])
            .filter(Boolean)
            .map((id) => guild.roles.cache.get(id))
            .filter((role) => Boolean(role));
        const orderedKeys = ["manager", "developer", "admin", "serviceBot", "media", "premium", "hosted", "vanity", "tag", "quarantine"];
        const orderedRoles = orderedKeys
            .map((key) => guild.roles.cache.get(settings.roles[key]))
            .filter((role) => Boolean(role));
        const orderedHierarchy = orderedRoles.every((role, index) => index === 0 || orderedRoles[index - 1].position > role.position);
        const permissions = {
            manageChannels: Boolean(member?.permissions.has(PermissionFlagsBits.ManageChannels)),
            manageRoles: Boolean(member?.permissions.has(PermissionFlagsBits.ManageRoles)),
            viewAuditLog: Boolean(member?.permissions.has(PermissionFlagsBits.ViewAuditLog)),
            roleHierarchy: Boolean(member && ownerRole && ownerRole.position > member.roles.highest.position && managedRoles.every((role) => role.position < member.roles.highest.position) && orderedHierarchy),
            roleMatrix,
        };
        const found = Object.fromEntries(Object.entries(resources).map(([key, channel]) => [key, channel.id]));
        const configured = settings.welcome.enabled &&
            settings.welcome.channelId === resources.welcome?.id &&
            settings.rulesPanel.channelId === resources.rules?.id &&
            settings.logging.channelId === resources.logs?.id &&
            settings.logging.joinChannelId === resources.logs?.id &&
            settings.logging.leaveChannelId === resources.logs?.id &&
            settings.logging.moderationChannelId === resources.modlogs?.id &&
            settings.logging.antiNukeChannelId === resources.antiNukeLogs?.id &&
            settings.logging.antiRaidChannelId === resources.antiRaidLogs?.id &&
            settings.logging.jailChannelId === resources.jailLogs?.id &&
            settings.security.enabled &&
            settings.security.alertChannelId === resources.antiNukeLogs?.id;
        return summarizeFoundation(found, permissions, configured);
    }
    async applyFoundation(guildId, actorId, actorName) {
        if (runtime.demoMode)
            return this.foundationStatus(guildId);
        if (this.foundationRuns.has(guildId))
            throw new Error("The server foundation is already being applied.");
        this.foundationRuns.add(guildId);
        try {
            const settings = this.store.getGuild(guildId);
            const guild = this.client.guilds.cache.get(guildId);
            if (!settings || !guild)
                throw new Error("The configured server is unavailable.");
            const member = guild.members.me ?? (await guild.members.fetchMe());
            const requiredPermissions = [PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles, PermissionFlagsBits.ViewAuditLog];
            if (!member.permissions.has(requiredPermissions))
                throw new Error("Liy System needs Manage Channels, Manage Roles and View Audit Log before server setup can run.");
            const missingRole = requiredRoleKeys().find((key) => !settings.roles[key]);
            if (missingRole)
                throw new Error("Complete the secure role matrix before running server setup.");
            await this.validateRoleAssignments(guildId, settings.roles);
            const resources = await this.findFoundationChannels(guild);
            for (const item of FOUNDATION_BLUEPRINT) {
                let channel = resources[item.key];
                const parent = item.parentKey ? resources[item.parentKey] : undefined;
                if (!channel) {
                    const createOptions = {
                        name: item.name,
                        type: this.foundationChannelType(item.kind),
                        reason: `Liy System foundation requested by ${actorId}`,
                    };
                    if (item.kind !== "category" && parent)
                        createOptions.parent = parent.id;
                    if (item.topic && item.kind !== "category" && item.kind !== "voice")
                        createOptions.topic = item.topic;
                    channel = (await guild.channels.create(createOptions));
                    resources[item.key] = channel;
                }
                else if (item.kind !== "category" && parent && channel.parentId !== parent.id) {
                    await channel.setParent(parent.id, { lockPermissions: false, reason: `Liy System foundation requested by ${actorId}` });
                }
                await this.applyFoundationPermissions(guild, settings, channel, item.access);
            }
            const ids = {
                welcome: resources.welcome?.id,
                rules: resources.rules?.id,
                commands: resources.commands?.id,
                news: resources.news?.id,
                changelog: resources.changelog?.id,
                status: resources.hostedStatus?.id,
                restarts: resources.hostedRestarts?.id,
                logs: resources.logs?.id,
                modlogs: resources.modlogs?.id,
                antiNukeLogs: resources.antiNukeLogs?.id,
                antiRaidLogs: resources.antiRaidLogs?.id,
                jailLogs: resources.jailLogs?.id,
            };
            if (Object.values(ids).some((id) => !id))
                throw new Error("The server structure could not be completed.");
            await this.store.configureFoundation(guildId, ids);
            const updated = this.store.getGuild(guildId);
            if (updated?.rulesPanel.enabled)
                await this.deployRulesPanel(guildId, actorId);
            if (updated?.serverContent.autoPublishOnSetup)
                await this.deployEnabledServerContent(guildId, actorId, actorName);
            await this.store.audit({
                actorId,
                actorName,
                guildId,
                action: "server.foundation.apply",
                result: "success",
                detail: "The configured channel layout was adopted or reconciled without deleting existing resources.",
            });
            return this.foundationStatus(guildId);
        }
        finally {
            this.foundationRuns.delete(guildId);
        }
    }
    async archivedCleanupPreview(guildId) {
        const snapshots = runtime.demoMode
            ? [
                { id: "100000000000009001", name: "archived", kind: "category" },
                { id: "100000000000009002", name: "old-event-rules", kind: "channel", parentId: "100000000000009001" },
                { id: "100000000000009003", name: "automation-logs", kind: "channel", parentId: "100000000000009001" },
                { id: "100000000000009004", name: "tickets archived", kind: "category" },
                { id: "100000000000009005", name: "closed-ticket-archive", kind: "channel", parentId: "100000000000009004" },
            ]
            : await this.structureSnapshots(guildId);
        const activeTicketIds = new Set(this.store
            .tickets(guildId, 1_000)
            .filter((ticket) => ticket.status === "creating" || ticket.status === "open")
            .map((ticket) => ticket.channelId)
            .filter(Boolean));
        const { targets, protectedActiveTicketIds, protectedTicketArchiveIds } = planArchivedTargets(snapshots, activeTicketIds);
        const fingerprint = createHash("sha256")
            .update(JSON.stringify({ targets: targets.map((target) => target.id), protectedActiveTicketIds, protectedTicketArchiveIds }))
            .digest("hex");
        return {
            confirmation: ARCHIVED_CONFIRMATION,
            fingerprint,
            targetCount: targets.length,
            categoryCount: targets.filter((target) => target.kind === "category").length,
            channelCount: targets.filter((target) => target.kind === "channel").length,
            targets,
            protectedActiveTicketIds,
            protectedTicketArchiveIds,
        };
    }
    async cleanupArchived(guildId, actorId, actorName, fingerprint, confirmation) {
        if (confirmation !== ARCHIVED_CONFIRMATION)
            throw new Error(`Type ${ARCHIVED_CONFIRMATION} exactly before deleting archived resources.`);
        if (this.archivedCleanupRuns.has(guildId))
            throw new Error("An archived cleanup is already running.");
        this.archivedCleanupRuns.add(guildId);
        try {
            const preview = await this.archivedCleanupPreview(guildId);
            if (preview.fingerprint !== fingerprint)
                throw new Error("The server structure changed. Refresh the archived preview before deleting anything.");
            if (preview.targetCount === 0)
                return { deleted: [], failed: [], protectedActiveTicketIds: preview.protectedActiveTicketIds, protectedTicketArchiveIds: preview.protectedTicketArchiveIds };
            if (runtime.demoMode)
                return { deleted: preview.targets, failed: [], protectedActiveTicketIds: preview.protectedActiveTicketIds, protectedTicketArchiveIds: preview.protectedTicketArchiveIds };
            const guild = this.client.guilds.cache.get(guildId);
            if (!guild)
                throw new Error("The configured server is unavailable.");
            const member = guild.members.me ?? (await guild.members.fetchMe());
            if (!member.permissions.has(PermissionFlagsBits.ManageChannels))
                throw new Error("Liy System needs Manage Channels before archived cleanup can run.");
            const deleted = [];
            const failed = [];
            for (const target of preview.targets) {
                if (target.kind === "category" && failed.some((entry) => entry.target.parentId === target.id)) {
                    failed.push({ target, error: "Category kept because one or more contained channels could not be deleted." });
                    continue;
                }
                const channel = await guild.channels.fetch(target.id).catch(() => undefined);
                if (!channel) {
                    failed.push({ target, error: "Resource no longer exists." });
                    continue;
                }
                try {
                    await channel.delete(`Archived cleanup confirmed by ${actorName} (${actorId})`);
                    deleted.push(target);
                }
                catch (error) {
                    failed.push({ target, error: error instanceof Error ? error.message.slice(0, 300) : "Discord rejected the deletion." });
                }
            }
            await this.store.audit({
                actorId,
                actorName,
                guildId,
                action: "server.archived.cleanup",
                result: failed.length ? "failed" : "success",
                detail: `${deleted.length} archived resources deleted; ${failed.length} failed; ${preview.protectedActiveTicketIds.length} active tickets and ${preview.protectedTicketArchiveIds.length} ticket-archive resources protected.`,
            });
            return { deleted, failed, protectedActiveTicketIds: preview.protectedActiveTicketIds, protectedTicketArchiveIds: preview.protectedTicketArchiveIds };
        }
        finally {
            this.archivedCleanupRuns.delete(guildId);
        }
    }
    async structureSnapshots(guildId) {
        const guild = this.client.guilds.cache.get(guildId);
        if (!guild)
            throw new Error("The configured server is unavailable.");
        const fetched = await guild.channels.fetch();
        return [...fetched.values()]
            .filter((channel) => Boolean(channel))
            .map((channel) => ({
            id: channel.id,
            name: channel.name,
            kind: channel.type === ChannelType.GuildCategory ? "category" : "channel",
            parentId: channel.parentId ?? undefined,
        }));
    }
    async setPresence(presence) {
        if (this.presenceTimer) {
            clearInterval(this.presenceTimer);
            this.presenceTimer = undefined;
        }
        this.presenceIndex = 0;
        if (!this.client.user || runtime.demoMode)
            return;
        const apply = () => {
            const activities = presence.activities.length ? presence.activities : [{ type: "Playing", text: "/help", streamUrl: "" }];
            const activity = activities[this.presenceIndex % activities.length];
            this.applyPresenceActivity(presence.status, activity);
            this.presenceIndex = (this.presenceIndex + 1) % activities.length;
        };
        apply();
        if (presence.rotationEnabled && presence.activities.length > 1) {
            this.presenceTimer = setInterval(apply, presence.intervalSeconds * 1_000);
            this.presenceTimer.unref();
        }
    }
    applyPresenceActivity(status, activity) {
        if (!this.client.user)
            return;
        const types = {
            Playing: DiscordActivityType.Playing,
            Watching: DiscordActivityType.Watching,
            Listening: DiscordActivityType.Listening,
            Competing: DiscordActivityType.Competing,
            Streaming: DiscordActivityType.Streaming,
        };
        this.client.user.setPresence({
            status,
            activities: [{
                    name: activity.text,
                    type: types[activity.type],
                    ...(activity.type === "Streaming" && activity.streamUrl ? { url: activity.streamUrl } : {}),
                }],
        });
    }
    async deployServerContent(guildId, key, actorId = "dashboard", actorName = "Dashboard") {
        if (runtime.demoMode)
            return;
        const settings = this.store.getGuild(guildId);
        const guild = this.client.guilds.cache.get(guildId);
        const content = settings?.serverContent.messages.find((message) => message.key === key);
        if (!settings || !guild || !content || !content.enabled)
            throw new Error("This server content message is not enabled.");
        const channel = await guild.channels.fetch(content.channelId).catch(() => undefined);
        if (!channel?.isTextBased() || channel.isDMBased() || !("messages" in channel))
            throw new Error("Select a valid text channel for this server content message.");
        const embed = new EmbedBuilder()
            .setColor(this.color(content.color))
            .setTitle(content.title)
            .setDescription(content.description);
        if (settings.appearance.embedAuthor)
            embed.setAuthor({ name: settings.appearance.embedAuthor, ...(settings.appearance.embedAuthorIconUrl ? { iconURL: settings.appearance.embedAuthorIconUrl } : {}) });
        if (content.thumbnailUrl)
            embed.setThumbnail(content.thumbnailUrl);
        if (content.imageUrl)
            embed.setImage(content.imageUrl);
        if (content.footerText || settings.appearance.embedFooter)
            embed.setFooter({
                text: content.footerText || settings.appearance.embedFooter,
                ...(!content.footerText && settings.appearance.embedFooterIconUrl ? { iconURL: settings.appearance.embedFooterIconUrl } : {}),
            });
        if (content.timestamp)
            embed.setTimestamp();
        const payload = { embeds: [embed], allowedMentions: { parse: [] } };
        let messageId = content.messageId;
        const previousChannelId = content.messageChannelId || content.channelId;
        if (messageId) {
            const previousChannel = await guild.channels.fetch(previousChannelId).catch(() => undefined);
            const existing = previousChannel?.isTextBased() && !previousChannel.isDMBased() && "messages" in previousChannel
                ? await previousChannel.messages.fetch(messageId).catch(() => undefined)
                : undefined;
            if (existing && previousChannelId === channel.id)
                await existing.edit(payload);
            else {
                if (existing)
                    await existing.delete().catch(() => undefined);
                messageId = undefined;
            }
        }
        if (!messageId) {
            const message = await channel.send(payload);
            await this.store.updateServerContentMessage(guildId, key, message.id, channel.id);
        }
        await this.store.audit({ actorId, actorName, guildId, action: `content.${key}.deploy`, result: "success" });
    }
    async deployEnabledServerContent(guildId, actorId = "dashboard", actorName = "Dashboard") {
        const settings = this.store.getGuild(guildId);
        if (!settings)
            throw new Error("The configured server is unavailable.");
        for (const content of settings.serverContent.messages.filter((message) => message.enabled && message.channelId)) {
            await this.deployServerContent(guildId, content.key, actorId, actorName);
        }
    }
    async sendTestWelcome(guildId, userId) {
        if (runtime.demoMode)
            return;
        const guild = this.client.guilds.cache.get(guildId);
        const member = guild ? await guild.members.fetch(userId).catch(() => undefined) : undefined;
        if (!guild || !member)
            throw new Error("The member or server is unavailable.");
        await this.sendWelcome(member);
    }
    async deployTicketPanel(guildId, actorId = "dashboard") {
        if (runtime.demoMode)
            return;
        const settings = this.store.getGuild(guildId);
        const guild = this.client.guilds.cache.get(guildId);
        if (!settings || !guild || !settings.tickets.enabled)
            throw new Error("Ticketing is not ready for this server.");
        const channel = await guild.channels.fetch(settings.tickets.panelChannelId);
        if (!channel?.isTextBased() || channel.isDMBased() || !("messages" in channel))
            throw new Error("Select a valid ticket panel channel.");
        const embed = new EmbedBuilder()
            .setColor(this.color(settings.tickets.panelAccent))
            .setAuthor({ name: settings.tickets.panelAuthor })
            .setTitle(settings.tickets.panelTitle)
            .setDescription(settings.tickets.panelDescription)
            .addFields({ name: settings.tickets.privacyTitle, value: settings.tickets.privacyDescription, inline: false })
            .setFooter({ text: settings.tickets.footerText });
        const supportRoute = this.ticketRoute(settings, "support");
        const reportRoute = this.ticketRoute(settings, "report-profile");
        const routeMenu = new StringSelectMenuBuilder()
            .setCustomId("liy:ticket:route")
            .setPlaceholder(settings.tickets.buttonLabel || "Select a ticket type")
            .setMinValues(1)
            .setMaxValues(1)
            .addOptions({ label: supportRoute.label, description: supportRoute.description, emoji: supportRoute.emoji, value: "support" }, { label: reportRoute.label, description: reportRoute.description, emoji: reportRoute.emoji, value: "report-profile" });
        const row = new ActionRowBuilder().addComponents(routeMenu);
        const payload = { embeds: [embed], components: [row], allowedMentions: { parse: [] } };
        let panelMessageId = settings.tickets.panelMessageId;
        const previousChannelId = settings.tickets.panelMessageChannelId || settings.tickets.panelChannelId;
        if (panelMessageId) {
            const previousChannel = await guild.channels.fetch(previousChannelId).catch(() => undefined);
            const existing = previousChannel?.isTextBased() && !previousChannel.isDMBased() && "messages" in previousChannel
                ? await previousChannel.messages.fetch(panelMessageId).catch(() => undefined)
                : undefined;
            if (existing && previousChannelId === channel.id)
                await existing.edit(payload);
            else {
                if (existing) {
                    const removed = await existing.delete().then(() => true).catch(() => false);
                    if (!removed) {
                        routeMenu.setDisabled(true);
                        await existing.edit({ ...payload, components: [new ActionRowBuilder().addComponents(routeMenu)] });
                        routeMenu.setDisabled(false);
                    }
                }
                panelMessageId = undefined;
            }
        }
        if (!panelMessageId) {
            const message = await channel.send(payload);
            await this.store.updateTicketPanelMessage(guildId, message.id, channel.id);
        }
        await this.store.audit({ actorId, actorName: actorId === "dashboard" ? "Dashboard" : actorId, guildId, action: "tickets.panel.deploy", result: "success" });
    }
    async deployRulesPanel(guildId, actorId = "dashboard") {
        if (runtime.demoMode)
            return;
        const settings = this.store.getGuild(guildId);
        const guild = this.client.guilds.cache.get(guildId);
        if (!settings || !guild || !settings.rulesPanel.enabled)
            throw new Error("The Rules Panel is not enabled for this server.");
        const channel = await guild.channels.fetch(settings.rulesPanel.channelId);
        if (!channel?.isTextBased() || channel.isDMBased() || !("messages" in channel))
            throw new Error("Select a valid Rules Panel channel.");
        const embed = new EmbedBuilder()
            .setColor(this.color(settings.rulesPanel.rulesColor || settings.rulesPanel.panelColor))
            .setTitle(settings.rulesPanel.rulesTitle)
            .setDescription(settings.rulesPanel.rulesDescription);
        if (settings.appearance.embedAuthor) {
            embed.setAuthor({
                name: settings.appearance.embedAuthor,
                ...(settings.appearance.embedAuthorIconUrl ? { iconURL: settings.appearance.embedAuthorIconUrl } : {}),
            });
        }
        if (settings.rulesPanel.rulesThumbnailUrl)
            embed.setThumbnail(settings.rulesPanel.rulesThumbnailUrl);
        if (settings.rulesPanel.rulesImageUrl)
            embed.setImage(settings.rulesPanel.rulesImageUrl);
        const footerText = settings.rulesPanel.rulesFooter || settings.appearance.embedFooter;
        if (footerText) {
            embed.setFooter({
                text: footerText,
                ...(!settings.rulesPanel.rulesFooter && settings.appearance.embedFooterIconUrl ? { iconURL: settings.appearance.embedFooterIconUrl } : {}),
            });
        }
        const payload = { embeds: [embed], components: [], allowedMentions: { parse: [] } };
        let panelMessageId = settings.rulesPanel.panelMessageId;
        const previousChannelId = settings.rulesPanel.panelMessageChannelId || settings.rulesPanel.channelId;
        if (panelMessageId) {
            const previousChannel = await guild.channels.fetch(previousChannelId).catch(() => undefined);
            const existing = previousChannel?.isTextBased() && !previousChannel.isDMBased() && "messages" in previousChannel
                ? await previousChannel.messages.fetch(panelMessageId).catch(() => undefined)
                : undefined;
            if (existing && previousChannelId === channel.id)
                await existing.edit(payload);
            else {
                if (existing)
                    await existing.delete().catch(() => undefined);
                panelMessageId = undefined;
            }
        }
        if (!panelMessageId) {
            const message = await channel.send(payload);
            await this.store.updateRulesPanelMessage(guildId, message.id, channel.id);
        }
        await this.store.audit({ actorId, actorName: actorId === "dashboard" ? "Dashboard" : actorId, guildId, action: "rules.embed.deploy", result: "success" });
    }
    async closeTicketFromDashboard(guildId, ticketId, actorId, actorName) {
        if (runtime.demoMode)
            return;
        const ticket = this.store.getTicket(ticketId);
        const settings = this.store.getGuild(guildId);
        const guild = this.client.guilds.cache.get(guildId);
        if (!ticket || ticket.guildId !== guildId || ticket.status !== "open" || !settings || !guild)
            throw new Error("The open ticket is unavailable.");
        const channel = await guild.channels.fetch(ticket.channelId);
        if (!(channel instanceof TextChannel))
            throw new Error("The ticket channel no longer exists.");
        await this.completeTicketClose(channel, ticket, settings, actorId, actorName);
    }
    async publishCustomCommand(guildId, commandId) {
        return this.customCommands.publish(guildId, commandId);
    }
    async deleteCustomCommand(guildId, commandId) {
        await this.customCommands.delete(guildId, commandId);
    }
    async reconcileCustomCommands(guildId) {
        return this.customCommands.reconcile(guildId);
    }
    attachListeners() {
        this.client.once(Events.ClientReady, async (client) => {
            this.startedAt = Date.now();
            await this.customCommands.initialize(client.user.id);
            await this.setPresence(this.store.getConfig().presence);
            console.log(`Liy System connected as ${client.user.tag}.`);
        });
        this.client.on(Events.GuildMemberAdd, (member) => this.runEvent("member.add", this.handleMemberAdd(member)));
        this.client.on(Events.GuildMemberRemove, (member) => this.runEvent("member.remove", this.handleMemberRemove(member.guild, member.user.tag)));
        this.client.on(Events.MessageCreate, (message) => this.runEvent("message.inspect", this.handleMessageCreate(message)));
        this.client.on(Events.MessageDelete, (message) => this.runEvent("message.delete", this.handleMessageDelete(message)));
        this.client.on(Events.ChannelDelete, (channel) => {
            if (!channel.isDMBased())
                this.runEvent("channel.delete", this.security.inspectDestructiveAction(channel.guild, "channel-delete"));
        });
        this.client.on(Events.GuildRoleDelete, (role) => this.runEvent("role.delete", this.security.inspectDestructiveAction(role.guild, "role-delete")));
        this.client.on(Events.GuildBanAdd, (ban) => this.runEvent("member.ban", this.security.inspectDestructiveAction(ban.guild, "member-ban")));
        this.client.on(Events.InteractionCreate, (interaction) => {
            if (interaction.isChatInputCommand())
                this.runEvent("command", this.handleCommand(interaction));
            if (interaction.isButton())
                this.runEvent("button", this.handleButton(interaction));
            if (interaction.isStringSelectMenu())
                this.runEvent("select-menu", this.handleSelectMenu(interaction));
            if (interaction.isModalSubmit())
                this.runEvent("modal", this.handleModal(interaction));
        });
        this.client.on(Events.Error, (error) => console.error("Discord client error:", error.message));
    }
    async handleMemberAdd(member) {
        const quarantined = await this.security.inspectJoin(member).catch(() => false);
        if (!quarantined) {
            await this.sendWelcome(member).catch(() => undefined);
            this.runEvent("autorole.assign", this.assignAutoRole(member));
        }
        const settings = this.store.getGuild(member.guild.id);
        if (settings?.logging.memberEvents)
            await this.sendLog(member.guild, settings, "Member joined", `${member.user.tag} joined the server.`, "join");
    }
    async sendWelcome(member) {
        const settings = this.store.getGuild(member.guild.id);
        if (!settings?.welcome.enabled || !settings.welcome.channelId)
            return;
        const channel = await member.guild.channels.fetch(settings.welcome.channelId);
        if (!channel?.isTextBased() || channel.isDMBased())
            return;
        const values = {
            mention: `<@${member.id}>`,
            user: member.user.username,
            server: member.guild.name,
            memberCount: String(member.guild.memberCount),
        };
        const content = safeTemplate(settings.welcome.message, values);
        const embeds = [];
        if (settings.welcome.style === "embed") {
            const embed = new EmbedBuilder().setColor(this.color(settings.welcome.embedColor));
            if (settings.welcome.embedTitle)
                embed.setTitle(safeTemplate(settings.welcome.embedTitle, values));
            if (settings.welcome.embedDescription)
                embed.setDescription(safeTemplate(settings.welcome.embedDescription, values));
            if (settings.welcome.thumbnailUrl)
                embed.setThumbnail(settings.welcome.thumbnailUrl);
            if (settings.welcome.imageUrl)
                embed.setImage(settings.welcome.imageUrl);
            if (settings.welcome.footerText)
                embed.setFooter({ text: safeTemplate(settings.welcome.footerText, values) });
            embeds.push(embed);
        }
        const message = await channel.send({
            content: settings.welcome.style === "text" ? content : undefined,
            embeds,
            allowedMentions: { users: [member.id], parse: [] },
        });
        const timer = setTimeout(() => void message.delete().catch(() => undefined), 5_000);
        timer.unref();
    }
    async assignAutoRole(member) {
        const initial = this.store.getGuild(member.guild.id);
        if (!initial?.autoRole.enabled || !initial.autoRole.roleId || member.user.bot)
            return;
        if (initial.autoRole.delaySeconds) {
            await new Promise((resolve) => {
                const timer = setTimeout(resolve, initial.autoRole.delaySeconds * 1_000);
                timer.unref();
            });
        }
        const settings = this.store.getGuild(member.guild.id);
        if (!settings?.autoRole.enabled || settings.autoRole.roleId !== initial.autoRole.roleId)
            return;
        const current = await member.guild.members.fetch(member.id).catch(() => undefined);
        if (!current || current.user.bot || current.roles.cache.has(settings.roles.quarantine))
            return;
        await member.guild.roles.fetch();
        const role = member.guild.roles.cache.get(settings.autoRole.roleId);
        if (!role)
            throw new Error("The configured Auto Role no longer exists.");
        this.assertSafeAutoRole(member.guild, settings, role);
        if (current.roles.cache.has(role.id))
            return;
        await current.roles.add(role, "Liy System Auto Role");
        await this.store.audit({ actorId: this.client.user?.id ?? "bot", actorName: this.client.user?.tag ?? "Liy System", guildId: member.guild.id, action: "autorole.assign", result: "success", detail: `member=${member.id}; role=${role.id}` });
    }
    async handleMemberRemove(guild, userTag) {
        const settings = this.store.getGuild(guild.id);
        if (settings?.logging.memberEvents)
            await this.sendLog(guild, settings, "Member left", `${userTag} left the server.`, "leave");
    }
    async handleMessageCreate(message) {
        await this.security.inspectMessage(message);
        if (!message.guild || !message.member || message.author.bot || message.webhookId || !message.content)
            return;
        if (!/(?:https?:\/\/|www\.|discord\.(?:gg|com\/invite)\/)/iu.test(message.content))
            return;
        const settings = this.store.getGuild(message.guild.id);
        if (!settings || !this.isPublicFoundationMessageChannel(message))
            return;
        const channel = message.channel;
        if (!(channel instanceof TextChannel || channel instanceof NewsChannel))
            return;
        const allowedRoleIds = new Set([
            settings.roles.owner,
            settings.roles.manager,
            settings.roles.developer,
            settings.roles.admin,
            settings.roles.serviceBot,
            settings.roles.media,
            settings.roles.premium,
            settings.roles.hosted,
            settings.roles.vanity,
        ].filter(Boolean));
        const allowed = message.guild.ownerId === message.author.id || message.member.roles.cache.some((role) => allowedRoleIds.has(role.id));
        if (allowed)
            return;
        await message.delete().catch(() => undefined);
        const notice = await channel.send({
            content: `<@${message.author.id}> Links are only allowed here for members with **vanity (links only)** or another approved role.`,
            allowedMentions: { users: [message.author.id], parse: [] },
        }).catch(() => undefined);
        if (notice) {
            const timer = setTimeout(() => void notice.delete().catch(() => undefined), 5_000);
            timer.unref();
        }
        await this.store.audit({
            actorId: this.client.user?.id ?? "bot",
            actorName: this.client.user?.tag ?? "Liy System",
            guildId: message.guild.id,
            action: "public.link.block",
            result: "success",
            detail: `member=${message.author.id}; channel=${channel.id}`,
        });
    }
    isPublicFoundationMessageChannel(message) {
        const channel = message.channel;
        if (!(channel instanceof TextChannel || channel instanceof NewsChannel))
            return false;
        const channelName = normalizeDiscordName(channel.name);
        const parentName = channel.parent ? normalizeDiscordName(channel.parent.name) : "";
        return FOUNDATION_BLUEPRINT.some((item) => {
            if (item.access !== "public" || item.kind === "category" || item.kind === "voice")
                return false;
            if (!foundationNames(item).includes(channelName))
                return false;
            if (!item.parentKey)
                return !channel.parent;
            const parent = FOUNDATION_BLUEPRINT.find((candidate) => candidate.key === item.parentKey);
            return Boolean(parent && foundationNames(parent).includes(parentName));
        });
    }
    async handleMessageDelete(message) {
        if (!message.guild || message.author?.bot)
            return;
        const settings = this.store.getGuild(message.guild.id);
        if (!settings?.logging.moderationEvents)
            return;
        const channelName = "name" in message.channel ? message.channel.name : "unknown";
        await this.sendLog(message.guild, settings, "Message deleted", `A message was deleted in #${channelName}.`, "moderation");
    }
    async handleCommand(interaction) {
        if (!interaction.guild)
            return void interaction.reply({ content: "This command is server-only.", ephemeral: true });
        const settings = this.store.getGuild(interaction.guild.id);
        if (!settings)
            return void interaction.reply({ content: "This server is not configured.", ephemeral: true });
        const key = `${interaction.user.id}:${interaction.commandName}`;
        if ((cooldowns.get(key) ?? 0) > Date.now())
            return void interaction.reply({ content: "Please wait before using this command again.", ephemeral: true });
        cooldowns.set(key, Date.now() + 2_500);
        if (await this.customCommands.handle(interaction))
            return;
        const member = await interaction.guild.members.fetch(interaction.user.id);
        const access = this.memberAccess(member, settings);
        if (interaction.commandName === "help")
            return void this.help(interaction, access);
        if (interaction.commandName === "server")
            return void this.serverOverview(interaction, settings);
        const requiredCapability = COMMAND_CAPABILITIES[interaction.commandName];
        if (!requiredCapability || !can(access, requiredCapability)) {
            await this.store.audit({ actorId: interaction.user.id, actorName: interaction.user.tag, guildId: interaction.guild.id, action: `command.${interaction.commandName}`, result: "denied" });
            return void interaction.reply({ content: "You do not have permission to use this command.", ephemeral: true });
        }
        try {
            if (interaction.commandName === "clear")
                await this.clear(interaction, member, settings);
            else if (interaction.commandName === "timeout")
                await this.timeout(interaction, member, settings);
            else if (interaction.commandName === "warn")
                await this.warn(interaction, member, settings);
            else if (interaction.commandName === "warnings")
                await this.showWarnings(interaction);
            else if (interaction.commandName === "kick")
                await this.kick(interaction, member, settings);
            else if (interaction.commandName === "ban")
                await this.ban(interaction, member, settings);
            else if (interaction.commandName === "unban")
                await this.unban(interaction, member, settings);
            else if (interaction.commandName === "lock")
                await this.setChannelLock(interaction, member, settings, true);
            else if (interaction.commandName === "unlock")
                await this.setChannelLock(interaction, member, settings, false);
            else if (interaction.commandName === "slowmode")
                await this.slowmode(interaction, member, settings);
        }
        catch (error) {
            const message = error instanceof Error ? error.message : "The action failed.";
            await this.store.audit({ actorId: interaction.user.id, actorName: interaction.user.tag, guildId: interaction.guild.id, action: `command.${interaction.commandName}`, result: "failed", detail: message });
            if (interaction.deferred || interaction.replied)
                await interaction.editReply(message);
            else
                await interaction.reply({ content: message, ephemeral: true });
        }
    }
    async help(interaction, access) {
        const moderation = [
            can(access, "moderation.clear") && "/clear",
            can(access, "moderation.timeout") && "/timeout",
            can(access, "moderation.warn") && "/warn",
            can(access, "moderation.read") && "/warnings",
            can(access, "moderation.kick") && "/kick",
            can(access, "moderation.ban") && "/ban /unban",
        ].filter(Boolean).join(" ") || "No moderation commands";
        const channels = can(access, "moderation.channels") ? "/lock /unlock /slowmode" : "No channel controls";
        await interaction.reply({
            embeds: [
                new EmbedBuilder()
                    .setColor(BRAND_ACCENT)
                    .setTitle("Liy System")
                    .setDescription("Focused tools with live role checks and complete case logging.")
                    .addFields({ name: "Community", value: "`/server` `/help`" }, { name: "Moderation", value: moderation }, { name: "Channels", value: channels }),
            ],
            ephemeral: true,
        });
    }
    async serverOverview(interaction, settings) {
        await interaction.reply({
            embeds: [
                new EmbedBuilder()
                    .setColor(BRAND_ACCENT)
                    .setTitle(interaction.guild.name)
                    .addFields({ name: "Members", value: String(interaction.guild.memberCount), inline: true }, { name: "Created", value: `<t:${Math.floor(interaction.guild.createdTimestamp / 1_000)}:R>`, inline: true }, { name: "Protection", value: settings.security.enabled ? "Active" : "Disabled", inline: true }),
            ],
            ephemeral: true,
        });
    }
    async clear(interaction, actor, settings) {
        const amount = interaction.options.getInteger("amount", true);
        const maximum = clearLimit(this.memberAccess(actor, settings));
        if (amount > maximum)
            throw new Error(`Your role can delete at most ${maximum} messages per command.`);
        if (!(interaction.channel instanceof TextChannel))
            throw new Error("Use this command in a standard text channel.");
        const deleted = await interaction.channel.bulkDelete(amount, true);
        await interaction.reply({ content: `Deleted ${deleted.size} message${deleted.size === 1 ? "" : "s"}.`, ephemeral: true });
        await this.recordCase(interaction, actor, settings, "clear", `Deleted ${deleted.size} recent messages.`, interaction.channel.id, interaction.channel.name);
    }
    async timeout(interaction, actor, settings) {
        const user = interaction.options.getUser("member", true);
        const target = await interaction.guild.members.fetch(user.id);
        this.assertModeratable(actor, target, settings);
        const minutes = interaction.options.getInteger("minutes", true);
        const maximum = timeoutLimitMinutes(this.memberAccess(actor, settings));
        if (minutes > maximum)
            throw new Error(`Your role can apply a timeout of at most ${maximum} minutes.`);
        const reason = interaction.options.getString("reason") ?? `Timed out by ${interaction.user.tag}`;
        await target.timeout(minutes * 60_000, reason);
        await interaction.reply({ content: `${target.user.tag} was timed out for ${minutes} minute${minutes === 1 ? "" : "s"}.`, ephemeral: true });
        await this.recordCase(interaction, actor, settings, "timeout", reason, target.id, target.user.tag, minutes * 60);
    }
    async warn(interaction, actor, settings) {
        const user = interaction.options.getUser("member", true);
        const target = await interaction.guild.members.fetch(user.id);
        this.assertModeratable(actor, target, settings);
        const reason = interaction.options.getString("reason", true);
        await this.store.addWarning({ guildId: interaction.guild.id, memberId: target.id, moderatorId: actor.id, reason });
        await target.send(`You received a warning in **${interaction.guild.name}**: ${reason}`).catch(() => undefined);
        await interaction.reply({ content: `Warning recorded for ${target.user.tag}.`, ephemeral: true });
        await this.recordCase(interaction, actor, settings, "warn", reason, target.id, target.user.tag);
    }
    async showWarnings(interaction) {
        const user = interaction.options.getUser("member", true);
        const warnings = this.store.warnings(interaction.guild.id, 200).filter((warning) => warning.memberId === user.id).slice(0, 10);
        const description = warnings.length
            ? warnings.map((warning, index) => `**${index + 1}.** <t:${Math.floor(new Date(warning.createdAt).getTime() / 1_000)}:d> · ${warning.reason}`).join("\n")
            : "No warnings are recorded for this member.";
        await interaction.reply({ embeds: [new EmbedBuilder().setColor(BRAND_ACCENT).setTitle(`Warnings · ${user.tag}`).setDescription(description).setFooter({ text: `${warnings.length} shown` })], ephemeral: true });
    }
    async kick(interaction, actor, settings) {
        const user = interaction.options.getUser("member", true);
        const target = await interaction.guild.members.fetch(user.id);
        this.assertModeratable(actor, target, settings);
        const reason = interaction.options.getString("reason", true);
        await target.kick(reason);
        await interaction.reply({ content: `${user.tag} was removed from the server.`, ephemeral: true });
        await this.recordCase(interaction, actor, settings, "kick", reason, user.id, user.tag);
    }
    async ban(interaction, actor, settings) {
        const user = interaction.options.getUser("member", true);
        const target = await interaction.guild.members.fetch(user.id);
        this.assertModeratable(actor, target, settings);
        const reason = interaction.options.getString("reason", true);
        const deleteHours = interaction.options.getInteger("delete_hours") ?? 0;
        await target.ban({ reason, deleteMessageSeconds: deleteHours * 3_600 });
        await interaction.reply({ content: `${user.tag} was banned.`, ephemeral: true });
        await this.recordCase(interaction, actor, settings, "ban", reason, user.id, user.tag);
    }
    async unban(interaction, actor, settings) {
        const userId = interaction.options.getString("user_id", true);
        if (!/^\d{17,20}$/.test(userId))
            throw new Error("Enter a valid Discord user ID.");
        const reason = interaction.options.getString("reason") ?? `Unbanned by ${interaction.user.tag}`;
        const user = await interaction.guild.members.unban(userId, reason);
        if (!user)
            throw new Error("Discord could not find that banned user.");
        await interaction.reply({ content: `${user.tag} was unbanned.`, ephemeral: true });
        await this.recordCase(interaction, actor, settings, "unban", reason, user.id, user.tag);
    }
    async setChannelLock(interaction, actor, settings, locked) {
        if (!(interaction.channel instanceof TextChannel))
            throw new Error("Use this command in a standard text channel.");
        await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: locked ? false : null });
        await interaction.reply({ content: locked ? "Channel locked." : "Channel unlocked.", ephemeral: true });
        await this.recordCase(interaction, actor, settings, locked ? "lock" : "unlock", locked ? "Channel locked." : "Channel unlocked.", interaction.channel.id, interaction.channel.name);
    }
    async slowmode(interaction, actor, settings) {
        if (!(interaction.channel instanceof TextChannel))
            throw new Error("Use this command in a standard text channel.");
        const seconds = interaction.options.getInteger("seconds", true);
        await interaction.channel.setRateLimitPerUser(seconds, `Changed by ${interaction.user.tag}`);
        await interaction.reply({ content: seconds ? `Slowmode set to ${seconds} seconds.` : "Slowmode disabled.", ephemeral: true });
        await this.recordCase(interaction, actor, settings, "slowmode", seconds ? `Slowmode set to ${seconds} seconds.` : "Slowmode disabled.", interaction.channel.id, interaction.channel.name, seconds);
    }
    async recordCase(interaction, actor, settings, action, reason, targetId, targetName, durationSeconds) {
        const moderationCase = await this.store.addModerationCase({
            guildId: interaction.guild.id,
            action,
            targetId,
            targetName,
            moderatorId: actor.id,
            moderatorName: actor.user.tag,
            reason,
            durationSeconds,
        });
        await this.store.audit({ actorId: actor.id, actorName: actor.user.tag, guildId: interaction.guild.id, action: `moderation.${action}`, result: "success", detail: `Case ${moderationCase.caseNumber}: ${targetName ?? targetId ?? "server"} · ${reason}` });
        if (settings.logging.moderationEvents)
            await this.sendLog(interaction.guild, settings, `Case ${moderationCase.caseNumber} · ${action}`, `${targetName ?? targetId ?? "Server action"}\n${reason}`, "moderation");
    }
    async handleButton(interaction) {
        try {
            if (interaction.customId === "liy:rules:view")
                await this.showRules(interaction);
            else if (interaction.customId === "liy:ticket:create")
                await this.showTicketModal(interaction);
            else if (interaction.customId === "liy:ticket:claim")
                await this.claimTicket(interaction);
            else if (interaction.customId === "liy:ticket:close")
                await this.closeTicket(interaction);
        }
        catch (error) {
            const message = error instanceof Error ? error.message.slice(0, 300) : "The ticket action failed.";
            await this.store.audit({ actorId: interaction.user.id, actorName: interaction.user.tag, guildId: interaction.guild?.id, action: `interaction.${interaction.customId}`, result: "failed", detail: message });
            if (interaction.deferred || interaction.replied)
                await interaction.editReply(message).catch(() => undefined);
            else
                await interaction.reply({ content: message, ephemeral: true }).catch(() => undefined);
        }
    }
    async handleSelectMenu(interaction) {
        if (interaction.customId !== "liy:ticket:route")
            return;
        try {
            const route = interaction.values[0];
            if (route !== "support" && route !== "report-profile")
                throw new Error("That ticket type is unavailable.");
            await this.showTicketModal(interaction, route);
        }
        catch (error) {
            const message = error instanceof Error ? error.message.slice(0, 300) : "The ticket action failed.";
            await this.store.audit({ actorId: interaction.user.id, actorName: interaction.user.tag, guildId: interaction.guild?.id, action: "interaction.ticket.route", result: "failed", detail: message });
            if (interaction.deferred || interaction.replied)
                await interaction.editReply(message).catch(() => undefined);
            else
                await interaction.reply({ content: message, ephemeral: true }).catch(() => undefined);
        }
    }
    async handleModal(interaction) {
        if (!interaction.customId.startsWith("liy:ticket:create-modal:"))
            return;
        try {
            const route = interaction.customId.slice("liy:ticket:create-modal:".length);
            if (route !== "support" && route !== "report-profile")
                throw new Error("That ticket type is unavailable.");
            await this.createTicket(interaction, route);
        }
        catch (error) {
            const message = error instanceof Error ? error.message.slice(0, 300) : "The ticket could not be created.";
            await this.store.audit({ actorId: interaction.user.id, actorName: interaction.user.tag, guildId: interaction.guild?.id, action: "interaction.ticket.create-modal", result: "failed", detail: message });
            if (interaction.deferred || interaction.replied)
                await interaction.editReply(message).catch(() => undefined);
            else
                await interaction.reply({ content: message, ephemeral: true }).catch(() => undefined);
        }
    }
    async showTicketModal(interaction, route = "support") {
        if (!interaction.guild)
            return;
        const settings = this.store.getGuild(interaction.guild.id);
        if (!settings?.tickets.enabled)
            return void interaction.reply({ content: "Ticketing is currently unavailable.", ephemeral: true });
        const modal = new ModalBuilder().setCustomId(`liy:ticket:create-modal:${route}`).setTitle(`Open: ${this.ticketRoute(settings, route).label}`);
        const subject = new TextInputBuilder()
            .setCustomId("subject")
            .setLabel("What do you need help with?")
            .setPlaceholder("Short subject")
            .setStyle(TextInputStyle.Short)
            .setMinLength(3)
            .setMaxLength(80)
            .setRequired(true);
        const details = new TextInputBuilder()
            .setCustomId("details")
            .setLabel("Describe the request")
            .setPlaceholder("Include the relevant details. Never share passwords or tokens.")
            .setStyle(TextInputStyle.Paragraph)
            .setMinLength(10)
            .setMaxLength(1_000)
            .setRequired(true);
        modal.addComponents(new ActionRowBuilder().addComponents(subject), new ActionRowBuilder().addComponents(details));
        await interaction.showModal(modal);
    }
    async showRules(interaction) {
        if (!interaction.guild)
            return;
        const settings = this.store.getGuild(interaction.guild.id);
        if (!settings?.rulesPanel.enabled)
            return void interaction.reply({ content: "The rules are currently unavailable.", ephemeral: true });
        const embed = new EmbedBuilder()
            .setColor(this.color(settings.rulesPanel.rulesColor))
            .setTitle(settings.rulesPanel.rulesTitle)
            .setDescription(settings.rulesPanel.rulesDescription);
        if (settings.appearance.embedAuthor) {
            embed.setAuthor({
                name: settings.appearance.embedAuthor,
                ...(settings.appearance.embedAuthorIconUrl ? { iconURL: settings.appearance.embedAuthorIconUrl } : {}),
            });
        }
        if (settings.rulesPanel.rulesThumbnailUrl)
            embed.setThumbnail(settings.rulesPanel.rulesThumbnailUrl);
        if (settings.rulesPanel.rulesImageUrl)
            embed.setImage(settings.rulesPanel.rulesImageUrl);
        const footerText = settings.rulesPanel.rulesFooter || settings.appearance.embedFooter;
        const footerIconUrl = settings.rulesPanel.rulesFooter ? "" : settings.appearance.embedFooterIconUrl;
        if (footerText)
            embed.setFooter({ text: footerText, ...(footerIconUrl ? { iconURL: footerIconUrl } : {}) });
        await interaction.reply({ embeds: [embed], ephemeral: true, allowedMentions: { parse: [] } });
    }
    async createTicket(interaction, route) {
        if (!interaction.guild)
            return;
        const settings = this.store.getGuild(interaction.guild.id);
        if (!settings?.tickets.enabled)
            return void interaction.reply({ content: "Ticketing is currently unavailable.", ephemeral: true });
        const subject = interaction.fields.getTextInputValue("subject").trim();
        const details = interaction.fields.getTextInputValue("details").trim();
        await interaction.deferReply({ ephemeral: true });
        const reservation = this.store.reserveTicket({
            guildId: interaction.guild.id,
            creatorId: interaction.user.id,
            creatorName: interaction.user.tag,
            createdAt: new Date().toISOString(),
        });
        if (!reservation.created) {
            const reference = reservation.ticket.channelId ? `<#${reservation.ticket.channelId}>` : "Your ticket is still being prepared.";
            return void interaction.editReply(`You already have an active ticket. ${reference}`);
        }
        let channel;
        try {
            const supportRoleOverwrites = this.roleIdsWithCapability(settings, "tickets.read")
                .filter((roleId) => roleId !== settings.roles.owner)
                .map((roleId) => ({
                id: roleId,
                allow: [
                    PermissionFlagsBits.ViewChannel,
                    PermissionFlagsBits.SendMessages,
                    PermissionFlagsBits.ReadMessageHistory,
                    PermissionFlagsBits.AttachFiles,
                    PermissionFlagsBits.EmbedLinks,
                    ...(this.roleHasCapability(settings, roleId, "tickets.close") ? [PermissionFlagsBits.ManageMessages] : []),
                ],
            }));
            const permissions = [
                { id: interaction.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] },
                ...supportRoleOverwrites,
                { id: this.client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageMessages] },
            ];
            const categoryId = route === "report-profile" ? settings.tickets.reportProfileCategoryId : settings.tickets.categoryId;
            channel = await interaction.guild.channels.create({
                name: `${TICKET_ROUTE_PREFIX[route]}-${reservation.ticket.id.slice(0, 6)}`,
                type: ChannelType.GuildText,
                parent: categoryId,
                permissionOverwrites: permissions,
                reason: `Ticket opened by ${interaction.user.tag}`,
            });
            const record = await this.store.activateTicket(reservation.ticket.id, channel.id);
            const controls = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("liy:ticket:claim").setLabel("Claim").setEmoji("🙋").setStyle(ButtonStyle.Primary), new ButtonBuilder().setCustomId("liy:ticket:close").setLabel("Close ticket").setEmoji("🔒").setStyle(ButtonStyle.Secondary));
            const supportPingRoleId = settings.roles.ticketSupport || settings.roles.manager || settings.roles.staff;
            const content = `<@${interaction.user.id}>${settings.tickets.pingStaff && supportPingRoleId ? ` <@&${supportPingRoleId}>` : ""}`;
            await channel.send({
                content,
                embeds: [
                    new EmbedBuilder()
                        .setColor(this.color(settings.tickets.panelAccent))
                        .setAuthor({ name: settings.tickets.panelAuthor })
                        .setTitle(settings.tickets.openingTitle)
                        .setDescription(settings.tickets.openingDescription)
                        .addFields({ name: "Subject", value: subject, inline: false }, { name: "Request", value: details, inline: false }, { name: "Type", value: this.ticketRoute(settings, route).label, inline: true }, { name: "Created by", value: `<@${interaction.user.id}>`, inline: true }, { name: "Status", value: "Waiting for support", inline: true })
                        .setFooter({ text: `Ticket ${record.id.slice(0, 8)} · ${settings.tickets.footerText}` })
                        .setTimestamp(),
                ],
                components: [controls],
                allowedMentions: { users: [interaction.user.id], roles: settings.tickets.pingStaff && supportPingRoleId ? [supportPingRoleId] : [], parse: [] },
            });
            await interaction.editReply(`Your private ticket is ready: <#${channel.id}>`);
            await this.store.audit({ actorId: interaction.user.id, actorName: interaction.user.tag, guildId: interaction.guild.id, action: "tickets.open", result: "success", detail: `${record.id}; route=${route}` });
            if (settings.logging.ticketEvents)
                await this.sendLog(interaction.guild, settings, "Ticket opened", `${interaction.user.tag} opened ${this.ticketRoute(settings, route).label.toLowerCase()} ticket ${record.id.slice(0, 8)}.`, "ticket");
        }
        catch (error) {
            await this.store.failTicket(reservation.ticket.id, error instanceof Error ? error.message : "Unknown ticket creation error");
            if (channel)
                await channel.delete("Ticket creation failed before completion").catch(() => undefined);
            throw error;
        }
    }
    async claimTicket(interaction) {
        if (!interaction.guild || !(interaction.channel instanceof TextChannel))
            return;
        const settings = this.store.getGuild(interaction.guild.id);
        const ticket = this.store.findTicketByChannel(interaction.channel.id);
        const member = await interaction.guild.members.fetch(interaction.user.id);
        if (!settings || !ticket || !can(this.memberAccess(member, settings), "tickets.respond"))
            return void interaction.reply({ content: "Only the support team can claim this ticket.", ephemeral: true });
        if (ticket.claimedBy && ticket.claimedBy !== interaction.user.id)
            return void interaction.reply({ content: `This ticket is already claimed by <@${ticket.claimedBy}>.`, ephemeral: true });
        const claimed = await this.store.claimTicket(ticket.id, interaction.user.id);
        if (claimed?.claimedBy !== interaction.user.id)
            return void interaction.reply({ content: `This ticket was just claimed by <@${claimed?.claimedBy}>.`, ephemeral: true });
        await interaction.reply({ content: "Ticket assigned to you.", ephemeral: true });
        await interaction.channel.send({ embeds: [new EmbedBuilder().setColor(this.color(settings.tickets.panelAccent)).setDescription(`🙋 <@${interaction.user.id}> claimed this ticket.`)], allowedMentions: { users: [interaction.user.id], parse: [] } });
        await this.store.audit({ actorId: interaction.user.id, actorName: interaction.user.tag, guildId: interaction.guild.id, action: "tickets.claim", result: "success", detail: ticket.id });
    }
    async closeTicket(interaction) {
        if (!interaction.guild || !(interaction.channel instanceof TextChannel))
            return;
        const settings = this.store.getGuild(interaction.guild.id);
        const ticket = this.store.findTicketByChannel(interaction.channel.id);
        const member = await interaction.guild.members.fetch(interaction.user.id);
        if (!settings || !ticket || !can(this.memberAccess(member, settings), "tickets.close"))
            return void interaction.reply({ content: "Your role can assist with tickets but cannot close them.", ephemeral: true });
        await interaction.deferReply({ ephemeral: true });
        await this.completeTicketClose(interaction.channel, ticket, settings, interaction.user.id, interaction.user.tag);
        await interaction.editReply("Ticket closed and verified transcript saved.");
    }
    async completeTicketClose(channel, ticket, settings, actorId, actorName) {
        if (this.closingTickets.has(ticket.id))
            throw new Error("This ticket is already being closed.");
        this.closingTickets.add(ticket.id);
        try {
            const archiveCategory = await channel.guild.channels.fetch(settings.tickets.archiveCategoryId).catch(() => undefined);
            if (!archiveCategory || archiveCategory.type !== ChannelType.GuildCategory)
                throw new Error("The protected ticket archive category is unavailable. Reconcile Server setup before closing tickets.");
            const transcript = await this.collectTranscript(channel);
            const digest = createHash("sha256").update(transcript.buffer).digest("hex");
            await this.store.addTranscript({ ticketId: ticket.id, guildId: ticket.guildId, createdAt: new Date().toISOString(), messageCount: transcript.messageCount, byteCount: transcript.buffer.length, sha256: digest });
            const logChannel = await channel.guild.channels.fetch(settings.tickets.logChannelId).catch(() => undefined);
            if (logChannel?.isTextBased() && !logChannel.isDMBased()) {
                const file = new AttachmentBuilder(transcript.buffer, { name: `ticket-${ticket.id.slice(0, 8)}.txt` });
                await logChannel.send({
                    content: `Ticket ${ticket.id.slice(0, 8)} closed by ${actorName}. SHA-256: \`${digest}\``,
                    files: [file],
                    allowedMentions: { parse: [] },
                });
            }
            const archiveReaderRoleIds = new Set([
                ...this.roleIdsWithCapability(settings, "tickets.close"),
                ...this.roleIdsWithCapability(settings, "tickets.configure"),
            ]);
            archiveReaderRoleIds.delete(settings.roles.owner);
            const archiveOverwrites = [
                { id: channel.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                {
                    id: ticket.creatorId,
                    allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
                    deny: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.AddReactions],
                },
                ...[...archiveReaderRoleIds].map((roleId) => ({
                    id: roleId,
                    allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
                    deny: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.AddReactions],
                })),
                {
                    id: this.client.user.id,
                    allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageMessages],
                },
            ];
            await channel.permissionOverwrites.set(archiveOverwrites, `Ticket closed and archived by ${actorName} (${actorId})`);
            await channel.setName(`closed-${ticket.id.slice(0, 6)}`).catch(() => undefined);
            if (channel.parentId !== archiveCategory.id) {
                await channel.setParent(archiveCategory.id, { lockPermissions: false, reason: `Ticket archived after close by ${actorName} (${actorId})` });
            }
            await channel.send({ embeds: [new EmbedBuilder().setColor(0x58616f).setTitle("Ticket closed").setDescription(`Closed by ${actorName}. The transcript was saved with integrity hash \`${digest.slice(0, 12)}…\`.`).setTimestamp()], allowedMentions: { parse: [] } }).catch(() => undefined);
            await this.store.closeTicket(ticket.id, actorId);
            await this.store.audit({ actorId, actorName, guildId: ticket.guildId, action: "tickets.close", result: "success", detail: `${ticket.id}; sha256=${digest}` });
            if (settings.logging.ticketEvents)
                await this.sendLog(channel.guild, settings, "Ticket closed", `${actorName} closed ticket ${ticket.id.slice(0, 8)}.`, "ticket");
        }
        finally {
            this.closingTickets.delete(ticket.id);
        }
    }
    async collectTranscript(channel) {
        const collected = [];
        let before;
        for (let page = 0; page < 20; page += 1) {
            const messages = await channel.messages.fetch({ limit: 100, before });
            if (messages.size === 0)
                break;
            collected.push(...messages.values());
            before = messages.last()?.id;
            if (messages.size < 100)
                break;
        }
        const lines = collected
            .sort((a, b) => a.createdTimestamp - b.createdTimestamp)
            .map((message) => {
            const attachments = [...message.attachments.values()].map((attachment) => `[attachment: ${attachment.name ?? "file"}]`).join(" ");
            const content = (message.cleanContent || "[embed or system message]").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
            return `[${message.createdAt.toISOString()}] ${message.author.tag} (${message.author.id}): ${content}${attachments ? ` ${attachments}` : ""}`;
        });
        const header = [`Liy System verified ticket transcript`, `Channel: #${channel.name} (${channel.id})`, `Server: ${channel.guild.name} (${channel.guild.id})`, `Messages: ${collected.length}`, ""].join("\n");
        const full = `${header}${lines.join("\n")}`;
        const capped = full.length > 7_000_000 ? `${full.slice(0, 7_000_000)}\n[Transcript capped at 7 MB]` : full;
        return { buffer: Buffer.from(capped || "No messages were captured.", "utf8"), messageCount: collected.length };
    }
    memberAccess(member, settings) {
        return accessForRoleIds(member.roles.cache.keys(), settings.roles, member.id === member.guild.ownerId);
    }
    ticketRoute(settings, route) {
        return route === "support"
            ? {
                label: settings.tickets.supportLabel,
                description: settings.tickets.supportDescription,
                emoji: settings.tickets.supportEmoji,
            }
            : {
                label: settings.tickets.reportLabel,
                description: settings.tickets.reportDescription,
                emoji: settings.tickets.reportEmoji,
            };
    }
    buttonStyle(style) {
        if (style === "secondary")
            return ButtonStyle.Secondary;
        if (style === "success")
            return ButtonStyle.Success;
        if (style === "danger")
            return ButtonStyle.Danger;
        return ButtonStyle.Primary;
    }
    assertSafeAutoRole(guild, settings, role) {
        const botMember = guild.members.me;
        if (!botMember?.permissions.has(PermissionFlagsBits.ManageRoles))
            throw new Error("Liy System needs Manage Roles before Auto Role can be enabled.");
        if (role.id === guild.roles.everyone.id)
            throw new Error("The @everyone role cannot be used as an Auto Role.");
        if (role.managed)
            throw new Error("Integration-managed roles cannot be assigned automatically.");
        if (role.position >= botMember.roles.highest.position || !role.editable)
            throw new Error("Move the selected Auto Role below the Liy System bot role.");
        const protectedRoleIds = new Set(Object.entries(settings.roles)
            .filter(([key, roleId]) => key !== "member" && Boolean(roleId))
            .map(([, roleId]) => roleId));
        if (protectedRoleIds.has(role.id))
            throw new Error("Staff, security and quarantine roles cannot be assigned automatically.");
        if (DANGEROUS_AUTO_ROLE_PERMISSIONS.some((permission) => role.permissions.has(permission))) {
            throw new Error("The selected Auto Role has elevated permissions. Choose a basic member role without moderation or management access.");
        }
    }
    roleHasCapability(settings, roleId, capability) {
        const definition = ROLE_DEFINITIONS.find((role) => settings.roles[role.key] === roleId && role.access);
        return Boolean(definition?.access && can(definition.access, capability));
    }
    roleIdsWithCapability(settings, capability) {
        return ROLE_DEFINITIONS
            .filter((definition) => definition.access && can(definition.access, capability))
            .map((definition) => settings.roles[definition.key])
            .filter((roleId) => Boolean(roleId));
    }
    assertModeratable(actor, target, settings) {
        if (target.id === target.guild.ownerId || target.id === actor.id || target.user.bot)
            throw new Error("That member cannot be moderated.");
        const actorAccess = this.memberAccess(actor, settings);
        const targetAccess = this.memberAccess(target, settings);
        if (target.roles.cache.has(settings.roles.owner) && actor.id !== actor.guild.ownerId)
            throw new Error("Owner roles are protected.");
        if (authorityFor(targetAccess) >= authorityFor(actorAccess))
            throw new Error("Your configured dashboard role must have higher authority than the target member.");
        if (actor.id !== actor.guild.ownerId && actor.roles.highest.comparePositionTo(target.roles.highest) <= 0)
            throw new Error("Your highest role must be above the target member.");
        if (!target.moderatable)
            throw new Error("The bot role must be above the target member.");
    }
    foundationChannelType(kind) {
        if (kind === "category")
            return ChannelType.GuildCategory;
        if (kind === "announcement")
            return ChannelType.GuildAnnouncement;
        if (kind === "forum")
            return ChannelType.GuildForum;
        if (kind === "voice")
            return ChannelType.GuildVoice;
        return ChannelType.GuildText;
    }
    async findFoundationChannels(guild) {
        const fetched = await guild.channels.fetch();
        const channels = [...fetched.values()].filter((channel) => Boolean(channel && [
            ChannelType.GuildCategory,
            ChannelType.GuildText,
            ChannelType.GuildAnnouncement,
            ChannelType.GuildForum,
            ChannelType.GuildVoice,
        ].includes(channel.type)));
        const resources = {};
        for (const item of FOUNDATION_BLUEPRINT) {
            const expectedType = this.foundationChannelType(item.kind);
            const acceptedNames = new Set(foundationNames(item));
            const matches = channels.filter((channel) => channel.type === expectedType && acceptedNames.has(normalizeDiscordName(channel.name)));
            const parentId = item.parentKey ? resources[item.parentKey]?.id : undefined;
            const match = item.parentKey
                ? matches.find((channel) => channel.parentId === parentId)
                : matches.find((channel) => !channel.parentId);
            if (match)
                resources[item.key] = match;
        }
        return resources;
    }
    async applyFoundationPermissions(guild, settings, channel, access) {
        const isVoice = channel.type === ChannelType.GuildVoice;
        const read = isVoice
            ? [PermissionFlagsBits.ViewChannel]
            : [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory];
        const write = isVoice
            ? [...read, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak, PermissionFlagsBits.Stream, PermissionFlagsBits.UseVAD]
            : [
                ...read,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.AddReactions,
                PermissionFlagsBits.CreatePublicThreads,
                PermissionFlagsBits.SendMessagesInThreads,
                PermissionFlagsBits.UseApplicationCommands,
            ];
        const rich = isVoice ? [] : [PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.AttachFiles];
        const full = [...write, ...rich];
        const moderate = isVoice
            ? [PermissionFlagsBits.MuteMembers, PermissionFlagsBits.DeafenMembers, PermissionFlagsBits.MoveMembers]
            : [PermissionFlagsBits.ManageMessages, PermissionFlagsBits.ManageThreads];
        const operate = [...full, ...moderate];
        const noWrite = isVoice
            ? [PermissionFlagsBits.Connect, PermissionFlagsBits.Speak]
            : [
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.EmbedLinks,
                PermissionFlagsBits.AttachFiles,
                PermissionFlagsBits.AddReactions,
                PermissionFlagsBits.CreatePublicThreads,
                PermissionFlagsBits.CreatePrivateThreads,
                PermissionFlagsBits.SendMessagesInThreads,
                PermissionFlagsBits.UseApplicationCommands,
            ];
        const overwrites = [];
        if (access === "public") {
            overwrites.push({ id: guild.roles.everyone.id, allow: write, deny: rich });
        }
        else if (access === "read-only") {
            overwrites.push({ id: guild.roles.everyone.id, allow: read, deny: noWrite });
        }
        else {
            overwrites.push({ id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] });
        }
        const grants = new Map();
        const rank = { read: 0, links: 1, files: 1, full: 2, operate: 3 };
        const grant = (id, mode) => {
            if (!id || !guild.roles.cache.has(id) || id === settings.roles.owner)
                return;
            const current = grants.get(id);
            if (!current || rank[mode] > rank[current])
                grants.set(id, mode);
        };
        if (access === "public") {
            grant(settings.roles.manager, "operate");
            grant(settings.roles.developer, "full");
            grant(settings.roles.admin, "operate");
            grant(settings.roles.serviceBot, "full");
            grant(settings.roles.media, "full");
            grant(settings.roles.premium, "full");
            grant(settings.roles.hosted, "full");
            grant(settings.roles.vanity, "links");
            grant(settings.roles.tag, "files");
        }
        if (access === "read-only") {
            grant(settings.roles.manager, "operate");
            grant(settings.roles.developer, "full");
            grant(settings.roles.admin, "operate");
            grant(settings.roles.serviceBot, "full");
        }
        if (access === "developer") {
            grant(settings.roles.manager, "operate");
            grant(settings.roles.developer, "full");
            grant(settings.roles.admin, "read");
        }
        if (access === "moderation") {
            grant(settings.roles.manager, "operate");
            grant(settings.roles.admin, "operate");
            grant(settings.roles.developer, "read");
        }
        if (access === "premium") {
            grant(settings.roles.manager, "operate");
            grant(settings.roles.admin, "operate");
            grant(settings.roles.premium, "full");
        }
        if (access === "hosted") {
            grant(settings.roles.manager, "operate");
            grant(settings.roles.developer, "full");
            grant(settings.roles.admin, "operate");
            grant(settings.roles.hosted, "full");
        }
        if (access === "logs" || access === "security") {
            grant(settings.roles.manager, "read");
            grant(settings.roles.developer, "read");
            grant(settings.roles.admin, "read");
        }
        if (access === "jailed") {
            grant(settings.roles.manager, "operate");
            grant(settings.roles.admin, "operate");
            grant(settings.roles.developer, "read");
            grant(settings.roles.quarantine, "full");
        }
        for (const [roleId, mode] of grants) {
            if (mode === "operate")
                overwrites.push({ id: roleId, allow: operate });
            if (mode === "full")
                overwrites.push({ id: roleId, allow: full });
            if (mode === "read")
                overwrites.push({ id: roleId, allow: read, deny: noWrite });
            if (mode === "links")
                overwrites.push({ id: roleId, allow: [...write, PermissionFlagsBits.EmbedLinks], deny: [PermissionFlagsBits.AttachFiles] });
            if (mode === "files")
                overwrites.push({ id: roleId, allow: [...write, PermissionFlagsBits.AttachFiles], deny: [PermissionFlagsBits.EmbedLinks] });
        }
        const quarantineRole = settings.roles.quarantine ? guild.roles.cache.get(settings.roles.quarantine) : undefined;
        if (quarantineRole && access !== "jailed") {
            overwrites.push({ id: quarantineRole.id, deny: [PermissionFlagsBits.ViewChannel] });
        }
        overwrites.push({
            id: this.client.user.id,
            allow: [
                ...full,
                PermissionFlagsBits.ManageMessages,
                PermissionFlagsBits.ManageChannels,
                PermissionFlagsBits.MoveMembers,
            ],
        });
        await channel.permissionOverwrites.set(overwrites, "Liy System role and channel matrix");
    }
    async sendLog(guild, settings, title, description, route = "general") {
        const channelId = route === "join" ? settings.logging.joinChannelId || settings.logging.channelId
            : route === "leave" ? settings.logging.leaveChannelId || settings.logging.channelId
                : route === "moderation" ? settings.logging.moderationChannelId || settings.logging.channelId
                    : route === "ticket" ? settings.logging.ticketChannelId || settings.logging.channelId
                        : settings.logging.channelId;
        if (!channelId)
            return;
        const channel = await guild.channels.fetch(channelId).catch(() => undefined);
        if (!channel?.isTextBased() || channel.isDMBased())
            return;
        await channel.send({ embeds: [new EmbedBuilder().setColor(this.color(settings.appearance.primaryColor)).setTitle(title).setDescription(description).setTimestamp()], allowedMentions: { parse: [] } }).catch(() => undefined);
    }
    color(hex) {
        return Number.parseInt(hex.replace("#", ""), 16) || BRAND_ACCENT;
    }
    runEvent(event, operation) {
        void operation.catch((error) => {
            const message = error instanceof Error ? error.message.slice(0, 500) : "Unknown event failure";
            console.error(JSON.stringify({ level: "error", event: `discord.${event}.failed`, message }));
        });
    }
}
//# sourceMappingURL=bot.js.map