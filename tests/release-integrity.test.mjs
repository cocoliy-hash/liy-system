import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = process.cwd();
const read = (file) => readFile(path.join(root, file), "utf8");

async function names(directory) {
  return (await readdir(path.join(root, directory))).sort();
}

test("release metadata uses one version", async () => {
  const packageJson = JSON.parse(await read("package.json"));
  const lock = JSON.parse(await read("package-lock.json"));
  assert.equal(packageJson.version, "3.10.1");
  assert.equal(lock.version, packageJson.version);
  assert.equal(lock.packages[""].version, packageJson.version);
});

test("dashboard source and deployment copy stay synchronized", async () => {
  assert.deepEqual(await names("dashboard"), await names("dist/dashboard"));
  for (const file of await names("dashboard")) {
    assert.equal(await read(`dashboard/${file}`), await read(`dist/dashboard/${file}`), file);
  }
});

test("server setup remains structure-safe and role-aware", async () => {
  const setup = await read("src/server/setup.ts");
  const bot = await read("src/server/bot.ts");
  const store = await read("src/server/store.ts");
  assert.match(setup, /permissionOverwrites\.set/);
  assert.match(setup, /permissionProfileBits/);
  assert.match(await read("dashboard/app.js"), /timeoutMs: 120_000/);
  assert.match(setup, /setPermissions/);
  assert.match(setup, /Move \${role\.name} above/);
  assert.doesNotMatch(setup, /channels\.create|roles\.create/);
  assert.match(setup, /premiumSubscriberRole/);
  assert.match(setup, /botRoleFor/);
  assert.match(setup, /Liy System bot member/);
  assert.match(setup, /Auto Role → member/);
  assert.match(store, /CREATE TABLE IF NOT EXISTS jail_assignments/);
  assert.match(bot, /commandName === "jail"/);
  assert.match(bot, /commandName === "unjail"/);
  assert.match(await read("src/server/index.ts"), /\/setup\/permissions/);
  assert.match(await read("dashboard/app.js"), /APPLY PERMISSIONS/);
});

test("the active public role model does not require a custom premium role", async () => {
  const env = await read(".env.example");
  const roleConfig = await read("dashboard/config.js");
  assert.doesNotMatch(env, /^PREMIUM_ROLE_ID=/m);
  assert.match(roleConfig, /Server Booster/);
  assert.match(roleConfig, /manual role for service bots/i);
});
