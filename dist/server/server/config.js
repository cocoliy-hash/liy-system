import { randomBytes } from "node:crypto";
import "dotenv/config";
function value(name, fallback = "") {
    return process.env[name]?.trim() || fallback;
}
function flag(name, fallback = false) {
    const raw = value(name);
    if (!raw)
        return fallback;
    return raw.toLowerCase() === "true";
}
const demoMode = flag("DEMO_MODE");
const host = value("DASHBOARD_HOST", "127.0.0.1");
const allowRemote = flag("ALLOW_REMOTE_DASHBOARD");
const cookieSecure = flag("COOKIE_SECURE");
const dashboardOrigin = value("DASHBOARD_ORIGIN", `http://${host}:${value("DASHBOARD_PORT", "8787")}`);
const redirectUri = value("DISCORD_REDIRECT_URI", "http://127.0.0.1:8787/auth/callback");
const ngrokAuthtoken = value("NGROK_AUTHTOKEN");
const ngrokDomain = value("NGROK_DOMAIN").toLowerCase();
const ngrokEnabled = Boolean(ngrokAuthtoken && ngrokDomain);
let dashboardUrl;
try {
    dashboardUrl = new URL(dashboardOrigin);
}
catch {
    throw new Error("DASHBOARD_ORIGIN must be an absolute HTTP or HTTPS origin.");
}
if (dashboardOrigin !== dashboardUrl.origin) {
    throw new Error("DASHBOARD_ORIGIN must not contain a path, query, credentials or trailing slash.");
}
if (!["127.0.0.1", "::1", "localhost"].includes(host) && !allowRemote) {
    throw new Error("Refusing to expose the dashboard outside localhost. Set ALLOW_REMOTE_DASHBOARD=true only behind a private VPN.");
}
if (allowRemote && (!dashboardOrigin.startsWith("https://") || !cookieSecure)) {
    throw new Error("Remote dashboard access requires an exact HTTPS DASHBOARD_ORIGIN and COOKIE_SECURE=true.");
}
if (allowRemote && redirectUri !== `${dashboardOrigin}/auth/callback`) {
    throw new Error("DISCORD_REDIRECT_URI must exactly match DASHBOARD_ORIGIN plus /auth/callback.");
}
if (Boolean(ngrokAuthtoken) !== Boolean(ngrokDomain)) {
    throw new Error("NGROK_AUTHTOKEN and NGROK_DOMAIN must either both be configured or both be empty.");
}
if (ngrokEnabled) {
    if (!allowRemote || !cookieSecure) {
        throw new Error("The ngrok tunnel requires ALLOW_REMOTE_DASHBOARD=true and COOKIE_SECURE=true.");
    }
    if (!["127.0.0.1", "::1", "localhost"].includes(host)) {
        throw new Error("Keep DASHBOARD_HOST on localhost when using ngrok so the dashboard port is not exposed directly.");
    }
    if (dashboardUrl.protocol !== "https:" || dashboardUrl.hostname !== ngrokDomain || dashboardUrl.port) {
        throw new Error("DASHBOARD_ORIGIN must be https:// followed by the exact NGROK_DOMAIN.");
    }
}
const sessionSecret = value("SESSION_SECRET", demoMode ? randomBytes(32).toString("hex") : "");
if (!demoMode && !/^[0-9a-fA-F]{64}$/.test(sessionSecret)) {
    throw new Error("SESSION_SECRET must be a 64-character hex value generated with openssl rand -hex 32.");
}
const dataEncryptionKey = value("DATA_ENCRYPTION_KEY", demoMode ? randomBytes(32).toString("hex") : "");
if (!demoMode && !/^[0-9a-fA-F]{64}$/.test(dataEncryptionKey)) {
    throw new Error("DATA_ENCRYPTION_KEY must be a 64-character hex value generated with openssl rand -hex 32.");
}
if (!demoMode && sessionSecret === dataEncryptionKey) {
    throw new Error("SESSION_SECRET and DATA_ENCRYPTION_KEY must be different values.");
}
const required = [
    "DISCORD_TOKEN",
    "DISCORD_CLIENT_ID",
    "DISCORD_CLIENT_SECRET",
    "DISCORD_REDIRECT_URI",
    "GUILD_ID",
    "OWNER_ROLE_ID",
    "MANAGER_ROLE_ID",
    "DEVELOPER_ROLE_ID",
    "SERVICE_BOT_ROLE_ID",
    "MEMBER_ROLE_ID",
    "QUARANTINE_ROLE_ID",
];
const optionalRoleIds = [
    "ADMIN_ROLE_ID",
    "MEDIA_ROLE_ID",
    "HOSTED_ROLE_ID",
    "VANITY_ROLE_ID",
    "TAG_ROLE_ID",
    // Legacy mappings remain accepted so an existing database can be opened safely.
    "HEAD_MODERATOR_ROLE_ID",
    "MODERATOR_ROLE_ID",
    "TRIAL_MODERATOR_ROLE_ID",
    "TICKET_SUPPORT_ROLE_ID",
    "STAFF_ROLE_ID",
    "HELPER_ROLE_ID",
];
if (!demoMode) {
    for (const key of required) {
        if (!value(key))
            throw new Error(`${key} is required.`);
    }
    const snowflakeKeys = required.filter((key) => key.endsWith("_ID"));
    for (const key of snowflakeKeys) {
        if (!/^\d{17,20}$/.test(value(key)))
            throw new Error(`${key} must be a valid Discord ID.`);
    }
    for (const key of optionalRoleIds) {
        if (value(key) && !/^\d{17,20}$/.test(value(key)))
            throw new Error(`${key} must be empty or a valid Discord ID.`);
    }
    const configuredRoleIds = [
        value("OWNER_ROLE_ID"),
        value("MANAGER_ROLE_ID"),
        value("DEVELOPER_ROLE_ID"),
        value("QUARANTINE_ROLE_ID"),
        ...optionalRoleIds.map((key) => value(key)),
    ].filter(Boolean);
    if (new Set(configuredRoleIds).size !== configuredRoleIds.length)
        throw new Error("Every configured Discord role ID must be unique.");
}
export const runtime = {
    demoMode,
    host,
    port: Number(value("DASHBOARD_PORT", "8787")),
    allowRemote,
    cookieSecure,
    dashboardOrigin,
    token: value("DISCORD_TOKEN"),
    clientId: value("DISCORD_CLIENT_ID"),
    clientSecret: value("DISCORD_CLIENT_SECRET"),
    redirectUri,
    sessionSecret,
    dataEncryptionKey,
    ngrok: {
        enabled: ngrokEnabled,
        domain: ngrokDomain,
    },
    guild: {
        id: value("GUILD_ID", demoMode ? "100000000000000001" : ""),
        label: value("GUILD_LABEL", "My Discord Server"),
        ownerRoleId: value("OWNER_ROLE_ID", demoMode ? "100000000000000011" : ""),
        staffRoleId: value("STAFF_ROLE_ID", ""),
        roles: {
            owner: value("OWNER_ROLE_ID", demoMode ? "100000000000000011" : ""),
            manager: value("MANAGER_ROLE_ID", demoMode ? "100000000000000013" : ""),
            developer: value("DEVELOPER_ROLE_ID", demoMode ? "100000000000000014" : ""),
            admin: value("ADMIN_ROLE_ID", demoMode ? "100000000000000015" : ""),
            headModerator: value("HEAD_MODERATOR_ROLE_ID"),
            moderator: value("MODERATOR_ROLE_ID"),
            trialModerator: value("TRIAL_MODERATOR_ROLE_ID"),
            ticketSupport: value("TICKET_SUPPORT_ROLE_ID"),
            staff: value("STAFF_ROLE_ID"),
            helper: value("HELPER_ROLE_ID"),
            quarantine: value("QUARANTINE_ROLE_ID", demoMode ? "100000000000000021" : ""),
            member: value("MEMBER_ROLE_ID"),
            serviceBot: value("SERVICE_BOT_ROLE_ID", demoMode ? "100000000000000023" : ""),
            media: value("MEDIA_ROLE_ID", demoMode ? "100000000000000024" : ""),
            booster: value("BOOSTER_ROLE_ID", demoMode ? "100000000000000025" : ""),
            premium: "",
            hosted: value("HOSTED_ROLE_ID", demoMode ? "100000000000000026" : ""),
            vanity: value("VANITY_ROLE_ID", demoMode ? "100000000000000027" : ""),
            tag: value("TAG_ROLE_ID", demoMode ? "100000000000000028" : ""),
        },
    },
};
if (!Number.isInteger(runtime.port) || runtime.port < 1024 || runtime.port > 65535) {
    throw new Error("DASHBOARD_PORT must be an integer between 1024 and 65535.");
}
//# sourceMappingURL=config.js.map