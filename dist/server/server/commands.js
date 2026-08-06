import { EmbedBuilder, REST, Routes, SlashCommandBuilder, } from "discord.js";
import { safeTemplate } from "../shared/validation.js";
import { runtime } from "./config.js";
export const BUILT_IN_COMMANDS = [
    new SlashCommandBuilder().setName("help").setDescription("Show the commands available to you."),
    new SlashCommandBuilder().setName("server").setDescription("Show a compact server overview."),
    new SlashCommandBuilder()
        .setName("clear")
        .setDescription("Delete recent messages safely.")
        .addIntegerOption((option) => option.setName("amount").setDescription("Messages to delete (1–100).").setMinValue(1).setMaxValue(100).setRequired(true)),
    new SlashCommandBuilder()
        .setName("timeout")
        .setDescription("Temporarily restrict a member.")
        .addUserOption((option) => option.setName("member").setDescription("Member to restrict.").setRequired(true))
        .addIntegerOption((option) => option.setName("minutes").setDescription("Duration in minutes.").setMinValue(1).setMaxValue(10_080).setRequired(true))
        .addStringOption((option) => option.setName("reason").setDescription("Reason shown in the audit log.").setMaxLength(300)),
    new SlashCommandBuilder()
        .setName("warn")
        .setDescription("Add a private moderation warning.")
        .addUserOption((option) => option.setName("member").setDescription("Member to warn.").setRequired(true))
        .addStringOption((option) => option.setName("reason").setDescription("Warning reason.").setMaxLength(300).setRequired(true)),
    new SlashCommandBuilder()
        .setName("warnings")
        .setDescription("Review a member's recorded warnings.")
        .addUserOption((option) => option.setName("member").setDescription("Member to review.").setRequired(true)),
    new SlashCommandBuilder()
        .setName("kick")
        .setDescription("Remove a member from the server.")
        .addUserOption((option) => option.setName("member").setDescription("Member to remove.").setRequired(true))
        .addStringOption((option) => option.setName("reason").setDescription("Reason shown in the audit log.").setMaxLength(300).setRequired(true)),
    new SlashCommandBuilder()
        .setName("ban")
        .setDescription("Ban a member from the server.")
        .addUserOption((option) => option.setName("member").setDescription("Member to ban.").setRequired(true))
        .addStringOption((option) => option.setName("reason").setDescription("Reason shown in the audit log.").setMaxLength(300).setRequired(true))
        .addIntegerOption((option) => option.setName("delete_hours").setDescription("Delete recent messages (0–168 hours).").setMinValue(0).setMaxValue(168)),
    new SlashCommandBuilder()
        .setName("unban")
        .setDescription("Remove a ban using a Discord user ID.")
        .addStringOption((option) => option.setName("user_id").setDescription("The banned user's Discord ID.").setMinLength(17).setMaxLength(20).setRequired(true))
        .addStringOption((option) => option.setName("reason").setDescription("Reason shown in the audit log.").setMaxLength(300)),
    new SlashCommandBuilder()
        .setName("jail")
        .setDescription("Isolate a member from the server.")
        .addUserOption((option) => option.setName("member").setDescription("Member to isolate.").setRequired(true))
        .addStringOption((option) => option.setName("reason").setDescription("Reason shown in the moderation log.").setMaxLength(300).setRequired(true)),
    new SlashCommandBuilder()
        .setName("unjail")
        .setDescription("Release a member from server isolation.")
        .addUserOption((option) => option.setName("member").setDescription("Member to release.").setRequired(true))
        .addStringOption((option) => option.setName("reason").setDescription("Reason shown in the moderation log.").setMaxLength(300)),
    new SlashCommandBuilder()
        .setName("setup-status")
        .setDescription("Review the server permission setup without changing anything."),
    new SlashCommandBuilder().setName("lock").setDescription("Lock the current text channel."),
    new SlashCommandBuilder().setName("unlock").setDescription("Unlock the current text channel."),
    new SlashCommandBuilder()
        .setName("slowmode")
        .setDescription("Set the current channel's slowmode.")
        .addIntegerOption((option) => option.setName("seconds").setDescription("Delay per message (0–21600 seconds).").setMinValue(0).setMaxValue(21_600).setRequired(true)),
];
export class CustomCommandManager {
    store;
    client;
    rest = runtime.demoMode ? undefined : new REST({ version: "10" }).setToken(runtime.token);
    applicationId;
    constructor(store, client) {
        this.store = store;
        this.client = client;
    }
    async initialize(applicationId) {
        this.applicationId = applicationId;
        for (const guild of this.store.getConfig().guilds) {
            if (!guild.id)
                continue;
            await this.reconcile(guild.id).catch(async (error) => {
                const message = safeError(error);
                for (const command of this.store.customCommands(guild.id)) {
                    if (command.published)
                        this.store.markCustomCommandFailed(command.id, message);
                }
                console.error(JSON.stringify({ level: "error", event: "commands.reconcile.failed", guildId: guild.id, message }));
            });
        }
    }
    async publish(guildId, commandId) {
        const command = this.store.getCustomCommand(commandId, guildId);
        if (!command)
            throw new Error("Custom command not found.");
        const published = this.store.getPublishedCustomCommand(command.id);
        this.store.markCustomCommandPending(command.id);
        if (runtime.demoMode) {
            return this.store.markCustomCommandSynced(command.id, command.enabled ? command.discordCommandId ?? `demo-${command.id}` : undefined, command.enabled);
        }
        try {
            this.assertReady();
            if (!command.enabled) {
                let remoteId = command.discordCommandId;
                if (!remoteId && published) {
                    remoteId = (await this.remoteCommands(guildId)).find((entry) => entry.name === published.name)?.id;
                }
                if (remoteId)
                    await this.deleteRemote(guildId, remoteId);
                return this.store.markCustomCommandSynced(command.id, undefined, false);
            }
            const remote = await this.upsertCustom(guildId, command);
            return this.store.markCustomCommandSynced(command.id, remote.id, true);
        }
        catch (error) {
            this.store.markCustomCommandFailed(command.id, safeError(error));
            throw error;
        }
    }
    async delete(guildId, commandId) {
        const command = this.store.getCustomCommand(commandId, guildId);
        if (!command)
            throw new Error("Custom command not found.");
        if (!runtime.demoMode && command.published) {
            this.assertReady();
            const published = this.store.getPublishedCustomCommand(command.id);
            let remoteId = command.discordCommandId;
            if (!remoteId && published) {
                remoteId = (await this.remoteCommands(guildId)).find((entry) => entry.name === published.name)?.id;
            }
            if (remoteId)
                await this.deleteRemote(guildId, remoteId);
        }
        if (!this.store.deleteCustomCommandLocal(guildId, commandId))
            throw new Error("Custom command not found.");
    }
    async reconcile(guildId) {
        if (runtime.demoMode)
            return this.store.customCommands(guildId);
        this.assertReady();
        const remote = await this.remoteCommands(guildId);
        for (const builder of BUILT_IN_COMMANDS) {
            const payload = builder.toJSON();
            const existing = remote.find((entry) => entry.name === payload.name);
            if (!existing) {
                const created = await this.createRemote(guildId, payload);
                remote.push(created);
            }
            else if (!sameDefinition(existing, payload)) {
                const updated = await this.patchRemote(guildId, existing.id, payload);
                Object.assign(existing, updated);
            }
        }
        for (const command of this.store.customCommands(guildId)) {
            const published = this.store.getPublishedCustomCommand(command.id);
            if (!published)
                continue;
            try {
                const existing = command.discordCommandId
                    ? remote.find((entry) => entry.id === command.discordCommandId)
                    : remote.find((entry) => entry.name === published.name);
                if (command.syncState === "pending") {
                    if (!command.enabled && !existing) {
                        this.store.markCustomCommandSynced(command.id, undefined, false);
                        continue;
                    }
                    if (command.enabled && existing && sameDefinition(existing, customPayload(command))) {
                        this.store.markCustomCommandSynced(command.id, existing.id, true);
                        continue;
                    }
                    this.store.markCustomCommandFailed(command.id, "The previous publish was interrupted. Review the draft and publish it again.");
                    continue;
                }
                if (command.syncState === "local" || command.syncState === "failed") {
                    if (!existing)
                        this.store.markCustomCommandFailed(command.id, "The published Discord command is missing. Publish the draft to restore it.");
                    else if (!command.discordCommandId)
                        this.store.updateCustomCommandRemoteId(command.id, existing.id);
                    continue;
                }
                const payload = customPayload(published);
                const saved = existing
                    ? (sameDefinition(existing, payload) ? existing : await this.patchRemote(guildId, existing.id, payload))
                    : await this.createRemote(guildId, payload);
                if (!existing)
                    remote.push(saved);
                this.store.markCustomCommandSynced(command.id, saved.id, true);
            }
            catch (error) {
                this.store.markCustomCommandFailed(command.id, safeError(error));
            }
        }
        return this.store.customCommands(guildId);
    }
    async handle(interaction) {
        if (!interaction.guild)
            return false;
        const command = this.store.findPublishedCustomCommandByName(interaction.guild.id, interaction.commandName);
        if (!command)
            return false;
        const settings = this.store.getGuild(interaction.guild.id);
        if (!settings || !command.enabled) {
            await interaction.reply({ content: "This command is currently unavailable.", ephemeral: true });
            return true;
        }
        const member = await interaction.guild.members.fetch(interaction.user.id);
        if (!this.canUse(command, member, interaction.channelId, settings)) {
            await this.store.audit({
                actorId: interaction.user.id,
                actorName: interaction.user.tag,
                guildId: interaction.guild.id,
                action: `command.custom.${command.name}`,
                result: "denied",
            });
            await interaction.reply({ content: "You do not have access to this command.", ephemeral: true });
            return true;
        }
        try {
            const reply = this.selectReply(command, member, interaction.channelId, settings);
            await interaction.reply(this.replyPayload(reply, interaction, settings));
            this.store.recordCustomCommandInvocation(command.id);
            return true;
        }
        catch (error) {
            const message = safeError(error);
            await this.store.audit({
                actorId: interaction.user.id,
                actorName: interaction.user.tag,
                guildId: interaction.guild.id,
                action: `command.custom.${command.name}`,
                result: "failed",
                detail: message,
            });
            if (interaction.replied || interaction.deferred)
                await interaction.editReply("This command could not be completed.");
            else
                await interaction.reply({ content: "This command could not be completed.", ephemeral: true });
            return true;
        }
    }
    canUse(command, member, channelId, settings) {
        if (command.access.channelIds.length > 0 && !command.access.channelIds.includes(channelId))
            return false;
        if (command.access.everyone)
            return true;
        if (command.access.roleKeys.length === 0)
            return command.access.channelIds.length > 0;
        return this.hasAnyRoleKey(member, command.access.roleKeys, settings);
    }
    selectReply(command, member, channelId, settings) {
        if (command.responseMode === "static")
            return command.response;
        if (command.responseMode === "random") {
            return command.variants[Math.floor(Math.random() * command.variants.length)] ?? command.fallback;
        }
        const rule = command.rules.find((candidate) => {
            const roleMatch = candidate.roleKeys.length === 0 || this.hasAnyRoleKey(member, candidate.roleKeys, settings);
            const channelMatch = candidate.channelIds.length === 0 || candidate.channelIds.includes(channelId);
            return roleMatch && channelMatch;
        });
        return rule?.reply ?? command.fallback;
    }
    hasAnyRoleKey(member, keys, settings) {
        if (member.id === member.guild.ownerId && keys.includes("owner"))
            return true;
        return keys.some((key) => {
            const resolvedKey = key === "premium" ? "booster" : key;
            const roleId = settings.roles[resolvedKey];
            return Boolean(roleId && member.roles.cache.has(roleId));
        });
    }
    replyPayload(reply, interaction, settings) {
        const channelName = interaction.channel &&
            "name" in interaction.channel &&
            typeof interaction.channel.name === "string"
            ? interaction.channel.name
            : "channel";
        const values = {
            user: interaction.user.username,
            mention: `<@${interaction.user.id}>`,
            server: interaction.guild.name,
            channel: channelName,
            memberCount: String(interaction.guild.memberCount),
        };
        const embeds = [];
        if (reply.embed) {
            const source = reply.embed;
            const embed = new EmbedBuilder().setColor(parseColor(source.color || settings.appearance.primaryColor));
            if (source.title)
                embed.setTitle(safeTemplate(source.title, values));
            if (source.description)
                embed.setDescription(safeTemplate(source.description, values));
            if (source.authorName)
                embed.setAuthor({ name: safeTemplate(source.authorName, values), iconURL: source.authorIconUrl || undefined });
            if (source.thumbnailUrl)
                embed.setThumbnail(source.thumbnailUrl);
            if (source.imageUrl)
                embed.setImage(source.imageUrl);
            if (source.footerText)
                embed.setFooter({ text: safeTemplate(source.footerText, values), iconURL: source.footerIconUrl || undefined });
            if (source.timestamp)
                embed.setTimestamp();
            if (source.fields.length)
                embed.addFields(source.fields.map((field) => ({
                    name: safeTemplate(field.name, values),
                    value: safeTemplate(field.value, values),
                    inline: field.inline,
                })));
            embeds.push(embed);
        }
        return {
            content: reply.content ? safeTemplate(reply.content, values) : undefined,
            embeds,
            ephemeral: reply.ephemeral,
            allowedMentions: { parse: [], users: [interaction.user.id] },
        };
    }
    async upsertCustom(guildId, command) {
        const payload = customPayload(command);
        if (command.discordCommandId) {
            try {
                return await this.patchRemote(guildId, command.discordCommandId, payload);
            }
            catch (error) {
                if (!/unknown command|404/i.test(safeError(error)))
                    throw error;
            }
        }
        const remote = await this.remoteCommands(guildId);
        const byName = remote.find((entry) => entry.name === command.name);
        if (byName && !command.published) {
            throw new Error("A Discord command with this name already exists outside the dashboard.");
        }
        return byName ? this.patchRemote(guildId, byName.id, payload) : this.createRemote(guildId, payload);
    }
    async remoteCommands(guildId) {
        return await this.rest.get(Routes.applicationGuildCommands(this.applicationId, guildId));
    }
    async createRemote(guildId, payload) {
        return await this.rest.post(Routes.applicationGuildCommands(this.applicationId, guildId), { body: payload });
    }
    async patchRemote(guildId, commandId, payload) {
        return await this.rest.patch(Routes.applicationGuildCommand(this.applicationId, guildId, commandId), { body: payload });
    }
    async deleteRemote(guildId, commandId) {
        await this.rest.delete(Routes.applicationGuildCommand(this.applicationId, guildId, commandId));
    }
    assertReady() {
        if (!this.applicationId || !this.client.isReady() || !this.rest)
            throw new Error("Discord command registration is not ready.");
    }
}
function customPayload(command) {
    return { name: command.name, description: command.description, options: [] };
}
function sameDefinition(remote, payload) {
    return remote.name === payload.name
        && (remote.description ?? "") === (payload.description ?? "")
        && JSON.stringify(remote.options ?? []) === JSON.stringify(payload.options ?? []);
}
function parseColor(hex) {
    return Number.parseInt(hex.replace("#", ""), 16) || 0x8b5cf6;
}
function safeError(error) {
    return error instanceof Error ? error.message.slice(0, 500) : "Unknown command error";
}
//# sourceMappingURL=commands.js.map