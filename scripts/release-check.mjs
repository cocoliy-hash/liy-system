import { access, readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const errors = [];

async function text(file) {
  return readFile(path.join(root, file), "utf8");
}

async function exists(file) {
  try {
    await access(path.join(root, file));
    return true;
  } catch {
    return false;
  }
}

async function walk(directory) {
  const absolute = path.join(root, directory);
  const entries = await readdir(absolute, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const relative = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(relative));
    else files.push(relative);
  }
  return files;
}

function fail(message) {
  errors.push(message);
}

const packageJson = JSON.parse(await text("package.json"));
const lock = JSON.parse(await text("package-lock.json"));
if (packageJson.version !== lock.version || packageJson.version !== lock.packages?.[""]?.version) {
  fail("package.json and package-lock.json versions do not match.");
}

const dashboardFiles = (await walk("dashboard")).sort();
const generatedDashboardFiles = (await walk("dist/dashboard")).sort();
if (JSON.stringify(dashboardFiles.map((file) => path.relative("dashboard", file))) !== JSON.stringify(generatedDashboardFiles.map((file) => path.relative("dist/dashboard", file)))) {
  fail("dashboard/ and dist/dashboard/ contain different file sets.");
} else {
  for (const source of dashboardFiles) {
    const relative = path.relative("dashboard", source);
    const generated = path.join("dist/dashboard", relative);
    if (await text(source) !== await text(generated)) fail(`${source} is not synchronized with ${generated}.`);
  }
}

const implementationFiles = [
  ...(await walk("src")),
  ...(await walk("dashboard")),
  ...(await walk("tests")),
].filter((file) => /\.(?:ts|js|mjs|html|css)$/.test(file) && file !== "tests/release-integrity.test.mjs");

const removedPatterns = [
  /settings\.structure/i,
  /autoPublishOnSetup/i,
  /server setup/i,
  /foundation(?:Status|Runs|Names|Blueprint|Channel|Permissions|Resource)/i,
];
for (const file of implementationFiles) {
  const content = await text(file);
  for (const pattern of removedPatterns) {
    if (pattern.test(content)) fail(`${file} still contains removed server-setup implementation: ${pattern}`);
  }
}

if (await exists("dist/server/shared/foundation.js")) fail("Stale dist/server/shared/foundation.js is still present.");
if (!(await text("src/server/index.ts")).includes("/maintenance/archived")) fail("Maintenance API route is missing.");
if ((await text("dashboard/app.js")).includes('style="')) fail("Dashboard app contains inline style attributes that conflict with the CSP.");

const forbiddenPaths = [".env", "data", "backups", "backup"];
for (const entry of forbiddenPaths) {
  if (await exists(entry)) fail(`Public release contains forbidden runtime path: ${entry}`);
}

const publicFiles = [
  ...(await walk("src")),
  ...(await walk("dashboard")),
  ...(await walk("scripts")),
  ...(await walk("docs")),
  "README.md",
  "SECURITY.md",
  "PERMISSIONS.md",
].filter((file) => !file.endsWith(".map"));
const secretPatterns = [
  /\bgh[opsu]_[A-Za-z0-9_]{20,}\b/,
  /\b(?:xox[baprs]-)[A-Za-z0-9-]{20,}\b/,
  /\b(?:ngrok_)?[A-Za-z0-9]{30,}\b.*(?:authtoken|ngrok)/i,
  /DISCORD_TOKEN\s*=\s*[^\s<][^\r\n]*/,
];
for (const file of publicFiles) {
  const content = await text(file);
  for (const pattern of secretPatterns) {
    if (pattern.test(content)) fail(`${file} may contain a committed credential.`);
  }
}

if (errors.length) {
  console.error("Release verification failed:\n");
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  const size = (await stat(path.join(root, "dist/server/server/index.js"))).size;
  console.log(`✓ Release ${packageJson.version} is synchronized, setup-free and ready to publish (${size} byte server entry).`);
}
