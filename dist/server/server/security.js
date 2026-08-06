import { AuditLogEvent, ChannelType, EmbedBuilder, } from "discord.js";
import { ROLE_DEFINITIONS } from "../shared/roles.js";
const SECURITY_COLOR = 0xf05d6f;
const DANGEROUS_EXTENSIONS = new Set([
    "ade", "adp", "apk", "app", "bat", "bin", "cab", "cmd", "com", "cpl", "dll", "dmg", "exe", "hta", "inf", "ins",
    "iso", "jar", "js", "jse", "lnk", "mde", "msc", "msi", "msp", "mst", "pkg", "ps1", "reg", "scr", "sct", "shb", "sys",
    "vb", "vbe", "vbs", "vxd", "wsc", "wsf", "wsh",
]);
export class SecurityEngine {
    store;
    messages = new Map();
    joins = new Map();
    destructive = new Map();
    actionCooldowns = new Map();
    cleanupTimer;
    constructor(store) {
        this.store = store;
        this.cleanupTimer = setInterval(() => this.cleanup(), 10 * 60 * 1_000);
        this.cleanupTimer.unref();
    }
    stop() {
        clearInterval(this.cleanupTimer);
        this.messages.clear();
        this.joins.clear();
        this.destructive.clear();
        this.actionCooldowns.clear();
    }
    async inspectMessage(message) {
        if (!message.guild || message.author.bot || !message.member)
            return;
        const settings = this.store.getGuild(message.guild.id);
        if (!settings?.security.enabled || this.isPrivileged(message.member, settings))
            return;
        const security = settings.security;
        const now = Date.now();
        const key = `${message.guild.id}:${message.author.id}`;
        const samples = (this.messages.get(key) ?? []).filter((sample) => now - sample.at <= security.spamWindowSeconds * 1_000);
        const normalized = message.content.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 500);
        samples.push({ at: now, content: normalized });
        this.messages.set(key, samples.slice(-40));
        const dangerousFile = security.dangerousFiles && [...message.attachments.values()].find((attachment) => this.isDangerousFile(attachment.name));
        const rawMentionCount = message.content.match(/<@!?\d{17,20}>|<@&\d{17,20}>/g)?.length ?? 0;
        const mentionCount = Math.max(rawMentionCount, message.mentions.users.size + message.mentions.roles.size);
        const repeated = security.antiSpamEnabled && normalized.length >= 3 && samples.filter((sample) => sample.content === normalized).length >= security.repeatedMessageLimit;
        const flooding = security.antiSpamEnabled && samples.length >= security.spamMessageLimit;
        const invite = security.blockServerInvites && /(?:discord\.gg|discord(?:app)?\.com\/invite)\/[a-z0-9-]+/i.test(message.content);
        if (dangerousFile) {
            await this.containMessage(message, settings, "dangerous-file", "critical", `Blocked attachment: ${dangerousFile.name ?? "unnamed file"}`);
        }
        else if (mentionCount >= security.mentionLimit) {
            await this.containMessage(message, settings, "mention-spam", "high", `Message contained ${mentionCount} direct mentions.`);
        }
        else if (flooding || repeated) {
            await this.containMessage(message, settings, repeated ? "repeated-spam" : "message-flood", "medium", repeated ? "Repeated message pattern detected." : `${samples.length} messages in ${security.spamWindowSeconds} seconds.`);
        }
        else if (invite) {
            await this.containMessage(message, settings, "server-invite", "medium", "External Discord invite blocked by server policy.");
        }
    }
    async inspectJoin(member) {
        const settings = this.store.getGuild(member.guild.id);
        if (!settings?.security.enabled || !settings.security.antiRaidEnabled)
            return false;
        const now = Date.now();
        const windowMs = settings.security.raidWindowSeconds * 1_000;
        const joins = (this.joins.get(member.guild.id) ?? []).filter((at) => now - at <= windowMs);
        joins.push(now);
        this.joins.set(member.guild.id, joins);
        if (joins.length < settings.security.raidJoinLimit)
            return false;
        const accountAgeHours = Math.floor((now - member.user.createdTimestamp) / 3_600_000);
        const youngAccount = accountAgeHours < settings.security.minimumAccountAgeHours;
        let actionTaken = "Team alerted; no automatic member action was required.";
        if (youngAccount && member.moderatable) {
            await member.timeout(settings.security.quarantineMinutes * 60_000, "Automatic raid quarantine").catch(() => undefined);
            actionTaken = `Account quarantined for ${settings.security.quarantineMinutes} minutes.`;
        }
        await this.recordIncident(member.guild, settings, {
            type: "join-raid",
            severity: youngAccount ? "critical" : "high",
            actorId: member.id,
            targetId: member.id,
            detail: `${joins.length} joins in ${settings.security.raidWindowSeconds} seconds; account age ${accountAgeHours} hours.`,
            actionTaken,
        });
        return youngAccount;
    }
    async inspectDestructiveAction(guild, type) {
        const settings = this.store.getGuild(guild.id);
        if (!settings?.security.enabled)
            return;
        const auditType = type === "channel-delete" ? AuditLogEvent.ChannelDelete : type === "role-delete" ? AuditLogEvent.RoleDelete : AuditLogEvent.MemberBanAdd;
        const logs = await guild.fetchAuditLogs({ type: auditType, limit: 1 }).catch(() => undefined);
        const entry = logs?.entries.first();
        if (!entry?.executorId || Date.now() - entry.createdTimestamp > 8_000)
            return;
        if (entry.executorId === guild.ownerId || entry.executorId === guild.client.user.id)
            return;
        const key = `${guild.id}:${entry.executorId}`;
        const now = Date.now();
        const events = (this.destructive.get(key) ?? []).filter((sample) => now - sample.at <= 20_000);
        events.push({ at: now, type });
        this.destructive.set(key, events);
        const member = await guild.members.fetch(entry.executorId).catch(() => undefined);
        let actionTaken = "High-risk server change recorded and team alerted.";
        let severity = events.length >= 3 ? "critical" : "high";
        if (events.length >= 3 && member && member.manageable) {
            const removableRoles = ROLE_DEFINITIONS
                .filter((definition) => Boolean(definition.access) && definition.key !== "owner")
                .map((definition) => settings.roles[definition.key])
                .filter((roleId) => Boolean(roleId && member.roles.cache.has(roleId)))
                .filter((roleId) => guild.roles.cache.get(roleId)?.editable);
            if (removableRoles.length) {
                await member.roles.remove(removableRoles, "Liy System automatic containment after destructive action burst").catch(() => undefined);
            }
            const quarantineRole = settings.roles.quarantine ? guild.roles.cache.get(settings.roles.quarantine) : undefined;
            const quarantined = Boolean(quarantineRole?.editable) && await member.roles
                .add(quarantineRole, "Liy System quarantine pending owner review")
                .then(() => true)
                .catch(() => false);
            if (removableRoles.length || quarantined) {
                actionTaken = `${removableRoles.length} operational role${removableRoles.length === 1 ? "" : "s"} removed${quarantined ? " and Quarantine assigned" : ""}; owner review required.`;
                severity = "critical";
            }
        }
        await this.recordIncident(guild, settings, {
            type,
            severity,
            actorId: entry.executorId,
            targetId: entry.targetId ?? undefined,
            detail: `${events.length} destructive action${events.length === 1 ? "" : "s"} detected within 20 seconds.`,
            actionTaken,
        });
    }
    async recordIncident(guild, settings, incident) {
        const cooldownActor = incident.type === "join-raid" ? "join-burst" : incident.actorId ?? "system";
        const cooldownKey = `${guild.id}:${cooldownActor}:${incident.type}`;
        const now = Date.now();
        if ((this.actionCooldowns.get(cooldownKey) ?? 0) > now)
            return undefined;
        this.actionCooldowns.set(cooldownKey, now + 30_000);
        const complete = await this.store.addIncident({ guildId: guild.id, ...incident });
        await this.store.audit({
            actorId: incident.actorId ?? "Liy System",
            actorName: incident.actorId ?? "Liy System",
            guildId: guild.id,
            action: `security.${incident.type}`,
            result: "success",
            detail: `${incident.detail} ${incident.actionTaken}`,
        });
        await this.sendAlert(guild, settings, complete);
        return complete;
    }
    async containMessage(message, settings, type, severity, detail) {
        const deletionSucceeded = await message.delete().then(() => true).catch(() => false);
        let actionTaken = deletionSucceeded ? "Message deleted." : "Message could not be deleted; team alerted.";
        if (message.member?.moderatable && settings.security.timeoutMinutes > 0) {
            const timedOut = await message.member
                .timeout(settings.security.timeoutMinutes * 60_000, `Liy System: ${type}`)
                .then(() => true)
                .catch(() => false);
            if (timedOut)
                actionTaken += ` Member timed out for ${settings.security.timeoutMinutes} minutes.`;
        }
        await this.recordIncident(message.guild, settings, {
            type,
            severity,
            actorId: message.author.id,
            targetId: message.channel.id,
            detail,
            actionTaken,
        });
    }
    isDangerousFile(name) {
        if (!name)
            return false;
        const normalized = name.toLowerCase().replace(/\s+/g, "");
        const parts = normalized.split(".").filter(Boolean);
        const extension = parts.at(-1) ?? "";
        if (DANGEROUS_EXTENSIONS.has(extension))
            return true;
        return parts.length >= 3 && DANGEROUS_EXTENSIONS.has(parts.at(-2) ?? "");
    }
    cleanup() {
        const now = Date.now();
        for (const [key, samples] of this.messages) {
            const fresh = samples.filter((sample) => now - sample.at <= 5 * 60 * 1_000);
            if (fresh.length)
                this.messages.set(key, fresh);
            else
                this.messages.delete(key);
        }
        for (const [key, joins] of this.joins) {
            const fresh = joins.filter((at) => now - at <= 5 * 60 * 1_000);
            if (fresh.length)
                this.joins.set(key, fresh);
            else
                this.joins.delete(key);
        }
        for (const [key, samples] of this.destructive) {
            const fresh = samples.filter((sample) => now - sample.at <= 60_000);
            if (fresh.length)
                this.destructive.set(key, fresh);
            else
                this.destructive.delete(key);
        }
        for (const [key, expiresAt] of this.actionCooldowns)
            if (expiresAt <= now)
                this.actionCooldowns.delete(key);
    }
    isPrivileged(member, settings) {
        return (member.id === member.guild.ownerId ||
            Boolean(settings.roles.owner && member.roles.cache.has(settings.roles.owner)));
    }
    async sendAlert(guild, settings, incident) {
        const destinations = new Set();
        if (incident.type === "join-raid")
            destinations.add(settings.logging.antiRaidChannelId);
        else if (["channel-delete", "role-delete", "member-ban"].includes(incident.type))
            destinations.add(settings.logging.antiNukeChannelId);
        else
            destinations.add(settings.security.alertChannelId || settings.logging.channelId);
        if (/quarantin|jailed/i.test(incident.actionTaken))
            destinations.add(settings.logging.jailChannelId);
        destinations.delete("");
        const embed = new EmbedBuilder()
            .setColor(SECURITY_COLOR)
            .setAuthor({ name: "Liy System · security" })
            .setTitle(`${incident.severity.toUpperCase()} · ${incident.type.replaceAll("-", " ")}`)
            .setDescription(incident.detail)
            .addFields({ name: "Action taken", value: incident.actionTaken })
            .setFooter({ text: `Incident ${incident.id.slice(0, 8)}` })
            .setTimestamp();
        for (const channelId of destinations) {
            const channel = await guild.channels.fetch(channelId).catch(() => undefined);
            if (!channel || ![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type))
                continue;
            await channel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => undefined);
        }
    }
}
//# sourceMappingURL=security.js.map