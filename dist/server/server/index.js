import { randomUUID, timingSafeEqual } from "node:crypto";
import path from "node:path";
import cookieParser from "cookie-parser";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { ZodError, z } from "zod";
import { appearancePatchSchema, archivedCleanupSchema, autoRolePatchSchema, customCommandInputSchema, customCommandUpdateSchema, customEmbedMessageSchema, loggingPatchSchema, presencePatchSchema, roleAssignmentsSchema, serverSetupApplySchema, rulesPatchSchema, serverContentPatchSchema, securityPatchSchema, ticketPatchSchema, welcomePatchSchema, } from "../shared/validation.js";
import { AuthStore } from "./auth.js";
import { LiyBot } from "./bot.js";
import { runtime } from "./config.js";
import { can, capabilitiesFor } from "./permissions.js";
import { CommandRevisionConflictError, Store } from "./store.js";
const COOKIE = runtime.cookieSecure ? "__Host-liy_session" : "liy_session";
const API = "https://discord.com/api/v10";
const discordIdSchema = z.string().regex(/^\d{17,20}$/, "Discord IDs must contain 17–20 digits.");
const app = express();
const store = runtime.demoMode ? new Store(":memory:") : new Store();
await store.init();
const auth = new AuthStore(store);
const bot = new LiyBot(store);
void bot.start().catch((error) => {
    console.error(JSON.stringify({ level: "error", event: "discord.connection.failed", message: safeError(error) }));
});
app.disable("x-powered-by");
app.set("trust proxy", runtime.ngrok.enabled ? "loopback" : false);
app.use((request, response, next) => {
    const requestId = randomUUID();
    response.locals.requestId = requestId;
    response.setHeader("x-request-id", requestId);
    response.setHeader("cache-control", "no-store");
    next();
});
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'"],
            // Embed Studio previews user-supplied HTTPS images. Images may load from
            // any TLS origin, while scripts, connections and frames remain self-only.
            imgSrc: ["'self'", "data:", "https:"],
            connectSrc: ["'self'"],
            frameAncestors: ["'none'"],
            formAction: ["'self'", "https://discord.com"],
            objectSrc: ["'none'"],
            baseUri: ["'self'"],
        },
    },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: "no-referrer" },
}));
app.use(express.json({ limit: "32kb", strict: true }));
app.use(cookieParser());
app.use(rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 240,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many requests. Please wait and try again." },
}));
const localHosts = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);
app.use((request, response, next) => {
    const hostname = (request.hostname || "").toLowerCase();
    if (!runtime.allowRemote && !localHosts.has(hostname))
        return response.status(403).send("Local access only.");
    if (runtime.allowRemote) {
        const expectedHost = new URL(runtime.dashboardOrigin).host.toLowerCase();
        const suppliedHost = (request.get("host") || "").toLowerCase();
        if (suppliedHost !== expectedHost)
            return response.status(421).send("Unexpected dashboard hostname.");
    }
    next();
});
const allowedOrigins = new Set([
    runtime.dashboardOrigin,
    `http://${runtime.host}:${runtime.port}`,
    `http://127.0.0.1:${runtime.port}`,
    `http://localhost:${runtime.port}`,
    "http://127.0.0.1:5173",
    "http://localhost:5173",
]);
app.use((request, response, next) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method))
        return next();
    const origin = request.get("origin");
    if (origin && !allowedOrigins.has(origin))
        return response.status(403).json({ error: "Untrusted request origin." });
    next();
});
const authLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 12, legacyHeaders: false, message: "Too many sign-in attempts." });
const writeLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 60, legacyHeaders: false, message: { error: "Too many changes. Please wait and try again." } });
const commandSyncLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 20, legacyHeaders: false, message: { error: "Too many Discord command updates. Please wait and try again." } });
function cookieOptions() {
    return { httpOnly: true, sameSite: "lax", secure: runtime.cookieSecure, path: "/", maxAge: 30 * 60 * 1000 };
}
function setSessionCookie(response, id) {
    response.cookie(COOKIE, id, cookieOptions());
}
function clearSessionCookie(response) {
    const { maxAge: _maxAge, ...options } = cookieOptions();
    response.clearCookie(COOKIE, options);
}
function currentSession(request) {
    return auth.get(request.cookies?.[COOKIE]);
}
async function requireSession(request, response, next) {
    const session = currentSession(request);
    if (!session)
        return void response.status(401).json({ error: "Sign in with Discord to continue." });
    try {
        const currentAccess = await bot.accessForUser(session.user.id);
        if (Object.keys(currentAccess).length === 0) {
            auth.delete(session.id);
            clearSessionCookie(response);
            await store.audit({ actorId: session.user.id, actorName: session.user.username, action: "auth.access.revoked", result: "denied", requestId: requestId(response) });
            return void response.status(403).json({ error: "Your Discord roles no longer grant dashboard access." });
        }
        session.access = currentAccess;
        auth.updateAccess(session.id, currentAccess);
        response.locals.session = session;
        setSessionCookie(response, session.id);
        next();
    }
    catch {
        response.status(503).json({ error: "Discord role verification is temporarily unavailable." });
    }
}
function requireCsrf(_request, response, next) {
    const request = _request;
    const session = response.locals.session;
    const supplied = request.get("x-csrf-token") ?? "";
    const left = Buffer.from(supplied);
    const right = Buffer.from(session.csrfToken);
    if (!supplied || left.length !== right.length || !timingSafeEqual(left, right)) {
        response.status(403).json({ error: "The request could not be verified. Refresh and try again." });
        return;
    }
    next();
}
function routeParam(request, name) {
    const raw = request.params[name];
    return Array.isArray(raw) ? raw[0] ?? "" : raw ?? "";
}
function requireCapability(capability) {
    return (request, response, next) => {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        if (!can(session.access[guildId], capability)) {
            void store.audit({
                actorId: session.user.id,
                actorName: session.user.username,
                guildId,
                action: `dashboard.${request.method.toLowerCase()}.${request.path}`,
                result: "denied",
                requestId: requestId(response),
            });
            response.status(403).json({ error: "Your Discord role does not allow this action." });
            return;
        }
        next();
    };
}
function guildForCapability(session, capability) {
    return Object.entries(session.access).find(([, access]) => can(access, capability))?.[0];
}
function requestId(response) {
    return String(response.locals.requestId || "");
}
app.get("/healthz", (_request, response) => {
    response.json({ ok: true, botOnline: bot.getStatus().online });
});
app.get("/readyz", async (_request, response) => {
    const health = await store.health();
    const ready = health.databaseOk && health.auditChainOk && (runtime.demoMode || bot.getStatus().online);
    response.status(ready ? 200 : 503).json({ ready, ...health, botOnline: bot.getStatus().online });
});
app.get("/auth/discord", authLimiter, async (request, response, next) => {
    try {
        if (runtime.demoMode) {
            const access = await bot.accessForUser("100000000000009999");
            const session = auth.createSession({ id: "100000000000009999", username: "demo-user" }, access);
            setSessionCookie(response, session.id);
            await store.audit({ actorId: session.user.id, actorName: session.user.username, action: "auth.login.demo", result: "success", requestId: requestId(response) });
            return response.redirect("/");
        }
        const state = auth.createState(request.ip || "local");
        const url = new URL("https://discord.com/oauth2/authorize");
        url.searchParams.set("client_id", runtime.clientId);
        url.searchParams.set("response_type", "code");
        url.searchParams.set("redirect_uri", runtime.redirectUri);
        url.searchParams.set("scope", "identify");
        url.searchParams.set("state", state);
        response.redirect(url.toString());
    }
    catch (error) {
        next(error);
    }
});
app.get("/auth/callback", authLimiter, async (request, response, next) => {
    try {
        const code = typeof request.query.code === "string" ? request.query.code : "";
        const state = typeof request.query.state === "string" ? request.query.state : "";
        if (!code || !state || !auth.consumeState(state, request.ip || "local"))
            return response.status(400).send("The Discord sign-in request expired or was invalid.");
        const form = new URLSearchParams({ client_id: runtime.clientId, client_secret: runtime.clientSecret, grant_type: "authorization_code", code, redirect_uri: runtime.redirectUri });
        const tokenResponse = await fetch(`${API}/oauth2/token`, {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: form,
            signal: AbortSignal.timeout(10_000),
        });
        if (!tokenResponse.ok)
            return response.status(401).send("Discord rejected the sign-in request.");
        const token = (await tokenResponse.json());
        if (!token.access_token)
            return response.status(401).send("Discord did not return an access token.");
        const userResponse = await fetch(`${API}/users/@me`, { headers: { authorization: `Bearer ${token.access_token}` }, signal: AbortSignal.timeout(10_000) });
        if (!userResponse.ok)
            return response.status(401).send("Discord profile lookup failed.");
        const profile = (await userResponse.json());
        const access = await bot.accessForUser(profile.id);
        if (Object.keys(access).length === 0) {
            await store.audit({ actorId: profile.id, actorName: profile.global_name || profile.username, action: "auth.login", result: "denied", requestId: requestId(response) });
            return response.status(403).send("Your Discord roles do not grant dashboard access.");
        }
        const user = {
            id: profile.id,
            username: profile.global_name || profile.username,
            avatarUrl: profile.avatar ? `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png?size=128` : undefined,
        };
        const session = auth.createSession(user, access);
        setSessionCookie(response, session.id);
        await store.audit({ actorId: user.id, actorName: user.username, action: "auth.login", result: "success", requestId: requestId(response) });
        response.redirect("/");
    }
    catch (error) {
        next(error);
    }
});
app.post("/auth/logout", requireSession, requireCsrf, async (request, response) => {
    const session = response.locals.session;
    auth.delete(session.id);
    clearSessionCookie(response);
    await store.audit({ actorId: session.user.id, actorName: session.user.username, action: "auth.logout", result: "success", requestId: requestId(response) });
    response.status(204).end();
});
app.get("/api/session", requireSession, (_request, response) => {
    const session = response.locals.session;
    response.json({ user: session.user, csrfToken: session.csrfToken, access: session.access, demoMode: runtime.demoMode });
});
app.get("/api/dashboard", requireSession, async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guilds = await bot.guildSummaries(session.access);
        const requested = typeof request.query.guildId === "string" ? request.query.guildId : "";
        const selectedId = guilds.some((guild) => guild.id === requested) ? requested : guilds[0]?.id;
        const selectedGuild = selectedId ? store.getGuild(selectedId) : undefined;
        if (!selectedGuild || !selectedId)
            return response.status(403).json({ error: "No configured server is available to you." });
        const today = new Date().toISOString().slice(0, 10);
        const capabilities = capabilitiesFor(session.access[selectedId]);
        let audit = capabilities.includes("audit.read")
            ? (await store.recentAudit(150)).filter((entry) => !entry.guildId || Boolean(session.access[entry.guildId]))
            : [];
        let tickets = capabilities.includes("tickets.read") ? store.tickets(selectedId, 100) : [];
        const moderationCases = capabilities.includes("moderation.read") ? store.moderationCases(selectedId, 100) : [];
        const incidents = capabilities.includes("incidents.read") || capabilities.includes("settings.security") ? store.incidents(selectedId, 100) : [];
        if (runtime.demoMode && audit.length === 0)
            audit = demoAudit(selectedId, session.user);
        if (runtime.demoMode && tickets.length === 0)
            tickets = demoTickets(selectedId);
        const health = await store.health();
        const status = bot.getStatus();
        const [channels, roles] = await Promise.all([bot.channels(selectedId), bot.roles(selectedId)]);
        const payload = {
            user: session.user,
            csrfToken: session.csrfToken,
            demoMode: runtime.demoMode,
            capabilities,
            bot: { ...status, presence: store.getConfig().presence },
            health,
            guilds,
            selectedGuild,
            channels,
            roles,
            tickets,
            moderationCases,
            incidents,
            audit,
            metrics: {
                openTickets: tickets.filter((ticket) => ticket.status === "open" || ticket.status === "creating").length,
                actionsToday: audit.filter((entry) => entry.at.startsWith(today)).length,
                warnings: store.warnings(selectedId, 1_000).length,
                openIncidents: incidents.filter((incident) => incident.status === "open").length,
                casesToday: moderationCases.filter((entry) => entry.createdAt.startsWith(today)).length,
                securityScore: securityScore(selectedGuild.security, incidents, health.databaseOk && health.auditChainOk),
            },
        };
        response.json(payload);
    }
    catch (error) {
        next(error);
    }
});
app.get("/api/guilds/:guildId/commands", requireSession, requireCapability("commands.manage"), (request, response, next) => {
    try {
        response.json(store.customCommands(routeParam(request, "guildId")));
    }
    catch (error) {
        next(error);
    }
});
app.post("/api/guilds/:guildId/commands", writeLimiter, requireSession, requireCsrf, requireCapability("commands.manage"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        const command = store.createCustomCommand(guildId, customCommandInputSchema.parse(request.body));
        await auditChange(request, response, session, guildId, "commands.create", `command=${command.name}`);
        response.status(201).json(command);
    }
    catch (error) {
        next(error);
    }
});
app.patch("/api/guilds/:guildId/commands/:commandId", writeLimiter, requireSession, requireCsrf, requireCapability("commands.manage"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        const command = store.updateCustomCommand(guildId, routeParam(request, "commandId"), customCommandUpdateSchema.parse(request.body));
        await auditChange(request, response, session, guildId, "commands.update", `command=${command.name}; revision=${command.revision}`);
        response.json(command);
    }
    catch (error) {
        next(error);
    }
});
app.post("/api/guilds/:guildId/commands/:commandId/publish", commandSyncLimiter, requireSession, requireCsrf, requireCapability("commands.manage"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        const command = await bot.publishCustomCommand(guildId, routeParam(request, "commandId"));
        await auditChange(request, response, session, guildId, command.enabled ? "commands.publish" : "commands.disable", `command=${command.name}`);
        response.json(command);
    }
    catch (error) {
        next(error);
    }
});
app.delete("/api/guilds/:guildId/commands/:commandId", commandSyncLimiter, requireSession, requireCsrf, requireCapability("commands.manage"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        const command = store.getCustomCommand(routeParam(request, "commandId"), guildId);
        if (!command)
            return response.status(404).json({ error: "Custom command not found." });
        await bot.deleteCustomCommand(guildId, command.id);
        await auditChange(request, response, session, guildId, "commands.delete", `command=${command.name}`);
        response.status(204).end();
    }
    catch (error) {
        next(error);
    }
});
app.post("/api/guilds/:guildId/commands/reconcile", commandSyncLimiter, requireSession, requireCsrf, requireCapability("commands.manage"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        const commands = await bot.reconcileCustomCommands(guildId);
        await auditChange(request, response, session, guildId, "commands.reconcile", `commands=${commands.length}`);
        response.json(commands);
    }
    catch (error) {
        next(error);
    }
});
app.patch("/api/guilds/:guildId/roles", writeLimiter, requireSession, requireCsrf, requireCapability("settings.roles"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        const roles = roleAssignmentsSchema.parse(request.body);
        await bot.validateRoleAssignments(guildId, roles);
        const guild = await store.updateRoles(guildId, roles);
        await auditChange(request, response, session, guildId, "roles.matrix.update");
        response.json(guild.roles);
    }
    catch (error) {
        next(error);
    }
});
app.get("/api/guilds/:guildId/setup/permissions", requireSession, requireCapability("settings.setup"), async (request, response, next) => {
    try {
        response.json(await bot.serverSetupPreview(routeParam(request, "guildId")));
    }
    catch (error) {
        next(error);
    }
});
app.post("/api/guilds/:guildId/setup/permissions", writeLimiter, requireSession, requireCsrf, requireCapability("settings.setup"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        const input = serverSetupApplySchema.parse(request.body);
        response.json(await bot.applyServerSetup(guildId, session.user.id, session.user.username, input.fingerprint, input.confirmation));
    }
    catch (error) {
        next(error);
    }
});
app.get("/api/guilds/:guildId/maintenance/archived", requireSession, requireCapability("settings.cleanup"), async (request, response, next) => {
    try {
        response.json(await bot.archivedCleanupPreview(routeParam(request, "guildId")));
    }
    catch (error) {
        next(error);
    }
});
app.post("/api/guilds/:guildId/maintenance/archived", writeLimiter, requireSession, requireCsrf, requireCapability("settings.cleanup"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        const input = archivedCleanupSchema.parse(request.body);
        response.json(await bot.cleanupArchived(guildId, session.user.id, session.user.username, input.fingerprint, input.confirmation));
    }
    catch (error) {
        next(error);
    }
});
app.patch("/api/guilds/:guildId/welcome", writeLimiter, requireSession, requireCsrf, requireCapability("settings.guild"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guild = await store.updateWelcome(routeParam(request, "guildId"), welcomePatchSchema.parse(request.body));
        await auditChange(request, response, session, guild.id, "welcome.settings.update");
        response.json(guild.welcome);
    }
    catch (error) {
        next(error);
    }
});
app.patch("/api/guilds/:guildId/autorole", writeLimiter, requireSession, requireCsrf, requireCapability("settings.autorole"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        const autoRole = autoRolePatchSchema.parse(request.body);
        await bot.validateAutoRole(guildId, autoRole);
        const guild = await store.updateAutoRole(guildId, autoRole);
        await auditChange(request, response, session, guild.id, "autorole.settings.update");
        response.json(guild.autoRole);
    }
    catch (error) {
        next(error);
    }
});
app.patch("/api/guilds/:guildId/appearance", writeLimiter, requireSession, requireCsrf, requireCapability("settings.appearance"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guild = await store.updateAppearance(routeParam(request, "guildId"), appearancePatchSchema.parse(request.body));
        await auditChange(request, response, session, guild.id, "appearance.settings.update");
        response.json(guild.appearance);
    }
    catch (error) {
        next(error);
    }
});
app.post("/api/guilds/:guildId/embeds/send", writeLimiter, requireSession, requireCsrf, requireCapability("embeds.manage"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        const result = await bot.sendCustomEmbed(guildId, customEmbedMessageSchema.parse(request.body), session.user.id, session.user.username);
        response.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
});
app.patch("/api/guilds/:guildId/embeds/:messageId", writeLimiter, requireSession, requireCsrf, requireCapability("embeds.manage"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        const messageId = discordIdSchema.parse(routeParam(request, "messageId"));
        const result = await bot.updateCustomEmbed(guildId, messageId, customEmbedMessageSchema.parse(request.body), session.user.id, session.user.username);
        response.json(result);
    }
    catch (error) {
        next(error);
    }
});
app.delete("/api/guilds/:guildId/embeds/:channelId/:messageId", writeLimiter, requireSession, requireCsrf, requireCapability("embeds.manage"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        const channelId = discordIdSchema.parse(routeParam(request, "channelId"));
        const messageId = discordIdSchema.parse(routeParam(request, "messageId"));
        await bot.deleteCustomEmbed(guildId, channelId, messageId, session.user.id, session.user.username);
        response.status(204).end();
    }
    catch (error) {
        next(error);
    }
});
app.patch("/api/guilds/:guildId/rules", writeLimiter, requireSession, requireCsrf, requireCapability("settings.rules"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guild = await store.updateRulesPanel(routeParam(request, "guildId"), rulesPatchSchema.parse(request.body));
        await auditChange(request, response, session, guild.id, "rules.settings.update");
        response.json(guild.rulesPanel);
    }
    catch (error) {
        next(error);
    }
});
app.post("/api/guilds/:guildId/rules/deploy", writeLimiter, requireSession, requireCsrf, requireCapability("settings.rules"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        await bot.deployRulesPanel(guildId, session.user.id);
        response.status(204).end();
    }
    catch (error) {
        next(error);
    }
});
app.post("/api/guilds/:guildId/welcome/test", writeLimiter, requireSession, requireCsrf, requireCapability("settings.guild"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        await bot.sendTestWelcome(guildId, session.user.id);
        await auditChange(request, response, session, guildId, "welcome.test");
        response.status(204).end();
    }
    catch (error) {
        next(error);
    }
});
app.patch("/api/guilds/:guildId/content", writeLimiter, requireSession, requireCsrf, requireCapability("settings.guild"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guild = await store.updateServerContent(routeParam(request, "guildId"), serverContentPatchSchema.parse(request.body));
        await auditChange(request, response, session, guild.id, "content.settings.update");
        response.json(guild.serverContent);
    }
    catch (error) {
        next(error);
    }
});
app.post("/api/guilds/:guildId/content/deploy", writeLimiter, requireSession, requireCsrf, requireCapability("settings.guild"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        await bot.deployEnabledServerContent(guildId, session.user.id, session.user.username);
        response.status(204).end();
    }
    catch (error) {
        next(error);
    }
});
app.post("/api/guilds/:guildId/content/:key/deploy", writeLimiter, requireSession, requireCsrf, requireCapability("settings.guild"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        const key = routeParam(request, "key");
        if (!["welcome", "commands", "news", "changelog", "repo", "status"].includes(key))
            return response.status(400).json({ error: "Unknown server content template." });
        await bot.deployServerContent(guildId, key, session.user.id, session.user.username);
        response.status(204).end();
    }
    catch (error) {
        next(error);
    }
});
app.patch("/api/guilds/:guildId/tickets", writeLimiter, requireSession, requireCsrf, requireCapability("tickets.configure"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guild = await store.updateTickets(routeParam(request, "guildId"), ticketPatchSchema.parse(request.body));
        await auditChange(request, response, session, guild.id, "tickets.settings.update");
        response.json(guild.tickets);
    }
    catch (error) {
        next(error);
    }
});
app.post("/api/guilds/:guildId/tickets/deploy", writeLimiter, requireSession, requireCsrf, requireCapability("tickets.configure"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        await bot.deployTicketPanel(guildId, session.user.id);
        response.status(204).end();
    }
    catch (error) {
        next(error);
    }
});
app.post("/api/guilds/:guildId/tickets/:ticketId/close", writeLimiter, requireSession, requireCsrf, requireCapability("tickets.close"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        await bot.closeTicketFromDashboard(routeParam(request, "guildId"), routeParam(request, "ticketId"), session.user.id, session.user.username);
        response.status(204).end();
    }
    catch (error) {
        next(error);
    }
});
app.patch("/api/guilds/:guildId/logging", writeLimiter, requireSession, requireCsrf, requireCapability("logs.configure"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guild = await store.updateLogging(routeParam(request, "guildId"), loggingPatchSchema.parse(request.body));
        await auditChange(request, response, session, guild.id, "logging.settings.update");
        response.json(guild.logging);
    }
    catch (error) {
        next(error);
    }
});
app.patch("/api/guilds/:guildId/security", writeLimiter, requireSession, requireCsrf, requireCapability("settings.security"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guild = await store.updateSecurity(routeParam(request, "guildId"), securityPatchSchema.parse(request.body));
        await auditChange(request, response, session, guild.id, "security.settings.update");
        response.json(guild.security);
    }
    catch (error) {
        next(error);
    }
});
app.post("/api/guilds/:guildId/incidents/:incidentId/resolve", writeLimiter, requireSession, requireCsrf, requireCapability("incidents.resolve"), async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = routeParam(request, "guildId");
        const incident = await store.resolveIncident(routeParam(request, "incidentId"), guildId, session.user.id);
        if (!incident)
            return response.status(404).json({ error: "Security incident not found." });
        await auditChange(request, response, session, guildId, "security.incident.resolve", incident.id);
        response.json(incident);
    }
    catch (error) {
        next(error);
    }
});
app.patch("/api/presence", writeLimiter, requireSession, requireCsrf, async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = guildForCapability(session, "settings.bot");
        if (!guildId)
            return response.status(403).json({ error: "Your Discord role cannot change the bot presence." });
        const presence = presencePatchSchema.parse(request.body);
        await store.updatePresence(presence);
        await bot.setPresence(presence);
        await auditChange(request, response, session, guildId, "bot.presence.update");
        response.json(presence);
    }
    catch (error) {
        next(error);
    }
});
app.post("/api/system/backup", writeLimiter, requireSession, requireCsrf, async (request, response, next) => {
    try {
        const session = response.locals.session;
        const guildId = guildForCapability(session, "system.backup");
        if (!guildId)
            return response.status(403).json({ error: "Only the server owner can create backups." });
        await store.createBackup();
        await auditChange(request, response, session, guildId, "system.backup.create");
        response.status(204).end();
    }
    catch (error) {
        next(error);
    }
});
const staticPath = path.resolve(process.cwd(), "dist/dashboard");
app.use(express.static(staticPath, { index: false, etag: true, maxAge: "5m", immutable: false }));
app.use((request, response, next) => {
    if (request.method !== "GET" || request.path.startsWith("/api/") || request.path.startsWith("/auth/"))
        return next();
    response.setHeader("cache-control", "no-store");
    response.sendFile(path.join(staticPath, "index.html"));
});
app.use((error, _request, response, _next) => {
    const id = requestId(response);
    if (error instanceof ZodError)
        return response.status(400).json({
            error: "Some fields need attention.",
            issues: error.issues.map((issue) => ({ path: issue.path, message: issue.message })),
            requestId: id,
        });
    if (error instanceof CommandRevisionConflictError)
        return response.status(409).json({ error: error.message, code: "COMMAND_REVISION_CONFLICT", requestId: id });
    const message = safeError(error);
    console.error(JSON.stringify({ level: "error", event: "request.failed", requestId: id, message }));
    const expected = /unavailable|not found|not ready|no longer exists|could not find|already being|active ticket|valid discord|select a valid|needs manage|review set changed|archived cleanup|archived resources|move .{1,100} (?:above|below) .{1,100}|role matrix|integration|auto role|elevated permissions|rules panel|text channel|custom command|command name|maximum of 50|discord command registration/i.test(message);
    response.status(expected ? 409 : 500).json({ error: expected ? message : "The action could not be completed.", requestId: id });
});
const server = app.listen(runtime.port, runtime.host);
await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
});
console.log(`Liy System dashboard upstream: http://${runtime.host}:${runtime.port}`);
if (runtime.demoMode)
    console.log("Demo mode is active. Discord actions are simulated.");
let tunnel;
if (runtime.ngrok.enabled) {
    try {
        const { default: ngrok } = await import("@ngrok/ngrok");
        tunnel = await ngrok.forward({ addr: runtime.port, authtoken_from_env: true, domain: runtime.ngrok.domain, schemes: ["HTTPS"], compression: true });
        const publicUrl = tunnel.url();
        if (!publicUrl || new URL(publicUrl).origin !== runtime.dashboardOrigin) {
            await tunnel.close();
            tunnel = undefined;
            throw new Error("ngrok returned a different public URL than DASHBOARD_ORIGIN.");
        }
        console.log(`Secure public dashboard: ${publicUrl}`);
    }
    catch (error) {
        server.close();
        await bot.stop();
        store.close();
        throw new Error(`Secure tunnel failed: ${safeError(error)}`);
    }
}
if (!runtime.demoMode) {
    await ensureDailyBackup();
    const backupTimer = setInterval(() => void ensureDailyBackup(), 12 * 60 * 60 * 1000);
    backupTimer.unref();
}
let shuttingDown = false;
async function shutdown(reason) {
    if (shuttingDown)
        return;
    shuttingDown = true;
    console.log(JSON.stringify({ level: "info", event: "system.shutdown", reason }));
    if (tunnel)
        await tunnel.close().catch(() => undefined);
    await bot.stop().catch(() => undefined);
    await new Promise((resolve) => server.close(() => resolve()));
    store.close();
}
for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => void shutdown(signal).finally(() => process.exit(0)));
}
process.on("unhandledRejection", (error) => console.error(JSON.stringify({ level: "error", event: "process.unhandledRejection", message: safeError(error) })));
process.on("uncaughtException", (error) => void shutdown("uncaughtException").finally(() => {
    console.error(JSON.stringify({ level: "fatal", event: "process.uncaughtException", message: safeError(error) }));
    process.exit(1);
}));
async function auditChange(request, response, session, guildId, action, detail) {
    await store.audit({ actorId: session.user.id, actorName: session.user.username, guildId, action, result: "success", detail, requestId: requestId(response) });
}
async function ensureDailyBackup() {
    try {
        const health = await store.health();
        const last = health.lastBackupAt ? new Date(health.lastBackupAt).getTime() : 0;
        if (Date.now() - last >= 24 * 60 * 60 * 1000)
            await store.createBackup();
    }
    catch (error) {
        console.error(JSON.stringify({ level: "error", event: "backup.failed", message: safeError(error) }));
    }
}
function securityScore(settings, incidents, integrityOk) {
    let score = 100;
    if (!settings.enabled)
        score -= 45;
    if (!settings.antiSpamEnabled)
        score -= 10;
    if (!settings.antiRaidEnabled)
        score -= 10;
    if (!settings.dangerousFiles)
        score -= 10;
    if (!integrityOk)
        score -= 15;
    score -= incidents.filter((entry) => entry.status === "open" && entry.severity === "critical").length * 10;
    score -= incidents.filter((entry) => entry.status === "open" && entry.severity === "high").length * 5;
    return Math.max(0, Math.min(100, score));
}
function safeError(error) {
    return error instanceof Error ? error.message.slice(0, 500) : "Unknown error";
}
function demoAudit(guildId, user) {
    const now = Date.now();
    return [
        { id: "demo-1", at: new Date(now - 4 * 60_000).toISOString(), actorId: user.id, actorName: user.username, guildId, action: "welcome.settings.update", result: "success" },
        { id: "demo-2", at: new Date(now - 17 * 60_000).toISOString(), actorId: "Liy System", actorName: "Liy System", guildId, action: "tickets.close", result: "success", detail: "Transcript saved" },
        { id: "demo-3", at: new Date(now - 52 * 60_000).toISOString(), actorId: user.id, actorName: user.username, guildId, action: "moderation.warn", result: "success", detail: "Member warned" },
    ];
}
function demoTickets(guildId) {
    return [{ id: "demo-ticket", guildId, channelId: "100000000000000301", creatorId: "100000000000000401", creatorName: "example", status: "open", createdAt: new Date(Date.now() - 28 * 60_000).toISOString() }];
}
//# sourceMappingURL=index.js.map