import { existsSync } from "node:fs";
import process from "node:process";
import dotenv from "dotenv";

const checks = [];
const snowflake = /^\d{17,20}$/;

if (!existsSync(".env")) {
  console.error("✗ .env is missing. Copy .env.example and add your Discord IDs locally.");
  process.exit(1);
}

dotenv.config({ path: ".env", quiet: true });

function check(condition, message) {
  checks.push({ condition, message });
}

const requiredSecrets = ["DISCORD_TOKEN", "DISCORD_CLIENT_ID", "DISCORD_CLIENT_SECRET", "SESSION_SECRET", "DATA_ENCRYPTION_KEY"];
for (const key of requiredSecrets) check(Boolean(process.env[key]?.trim()), `${key} is configured`);
check(/^[0-9a-fA-F]{64}$/.test(process.env.SESSION_SECRET ?? ""), "SESSION_SECRET is a 64-character hex value");
check(/^[0-9a-fA-F]{64}$/.test(process.env.DATA_ENCRYPTION_KEY ?? ""), "DATA_ENCRYPTION_KEY is a 64-character hex value");
check(process.env.DATA_ENCRYPTION_KEY !== process.env.SESSION_SECRET, "Session and data keys are different");

const idKeys = [
  "GUILD_ID",
  "OWNER_ROLE_ID",
  "MANAGER_ROLE_ID",
  "DEVELOPER_ROLE_ID",
  "QUARANTINE_ROLE_ID",
];
for (const key of idKeys) check(snowflake.test(process.env[key] ?? ""), `${key} is a valid Discord ID`);

const optionalRoleKeys = [
  "ADMIN_ROLE_ID",
  "SERVICE_BOT_ROLE_ID",
  "MEDIA_ROLE_ID",
  "PREMIUM_ROLE_ID",
  "HOSTED_ROLE_ID",
  "VANITY_ROLE_ID",
  "TAG_ROLE_ID",
  "MEMBER_ROLE_ID",
  "HEAD_MODERATOR_ROLE_ID",
  "MODERATOR_ROLE_ID",
  "TRIAL_MODERATOR_ROLE_ID",
  "TICKET_SUPPORT_ROLE_ID",
  "STAFF_ROLE_ID",
  "HELPER_ROLE_ID",
];
for (const key of optionalRoleKeys) {
  const value = process.env[key]?.trim() ?? "";
  check(!value || snowflake.test(value), `${key} is empty or a valid Discord ID`);
}
const configuredRoleIds = [
  ...idKeys.filter((key) => key.endsWith("_ROLE_ID")).map((key) => process.env[key]),
  ...optionalRoleKeys.map((key) => process.env[key]),
]
  .map((value) => value?.trim() ?? "")
  .filter(Boolean);
check(new Set(configuredRoleIds).size === configuredRoleIds.length, "Configured role IDs are unique");

check(!process.env.TICKET_GUILD_ID && !process.env.TICKET_OWNER_ROLE_ID && !process.env.TICKET_STAFF_ROLE_ID, "Legacy second-server settings are removed");

const redirect = process.env.DISCORD_REDIRECT_URI ?? "";
const origin = process.env.DASHBOARD_ORIGIN ?? "http://127.0.0.1:8787";
const host = process.env.DASHBOARD_HOST ?? "127.0.0.1";
const allowRemote = process.env.ALLOW_REMOTE_DASHBOARD === "true";
const ngrokToken = process.env.NGROK_AUTHTOKEN?.trim() ?? "";
const ngrokDomain = process.env.NGROK_DOMAIN?.trim().toLowerCase() ?? "";
const ngrokEnabled = Boolean(ngrokToken && ngrokDomain);

check(["127.0.0.1", "localhost", "::1"].includes(host), "Dashboard upstream remains bound to localhost");
if (allowRemote) {
  check(origin.startsWith("https://"), "Public dashboard origin uses HTTPS");
  check(process.env.COOKIE_SECURE === "true", "Public dashboard cookies are Secure");
  check(redirect === `${origin}/auth/callback`, "OAuth callback exactly matches the public dashboard origin");
  check(ngrokEnabled, "Secure ngrok tunnel is fully configured");
  check(origin === `https://${ngrokDomain}`, "ngrok domain exactly matches the dashboard origin");
} else {
  check(/^http:\/\/(127\.0\.0\.1|localhost):\d+\/auth\/callback$/.test(redirect), "OAuth callback is local and exact");
  check(origin === "http://127.0.0.1:8787", "Dashboard origin is the expected local address");
  check(process.env.COOKIE_SECURE !== "true", "Local HTTP cookies are configured correctly");
  check(!ngrokToken && !ngrokDomain, "Public tunnel is disabled in local mode");
}
check(process.env.DEMO_MODE !== "true", "Demo mode is disabled");

let failed = 0;
for (const result of checks) {
  console.log(`${result.condition ? "✓" : "✗"} ${result.message}`);
  if (!result.condition) failed += 1;
}

if (failed) {
  console.error(`\n${failed} configuration check${failed === 1 ? "" : "s"} failed. No secret values were printed.`);
  process.exit(1);
}

console.log("\nConfiguration looks ready. The required Owner, Manager, Developer and Quarantine roles are configured. Map optional roles in Dashboard > Role access. No connection was made to Discord.");
