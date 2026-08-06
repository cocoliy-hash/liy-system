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
  assert.equal(packageJson.version, "3.8.0");
  assert.equal(lock.version, packageJson.version);
  assert.equal(lock.packages[""].version, packageJson.version);
});

test("dashboard source and deployment copy stay synchronized", async () => {
  assert.deepEqual(await names("dashboard"), await names("dist/dashboard"));
  for (const file of await names("dashboard")) {
    assert.equal(await read(`dashboard/${file}`), await read(`dist/dashboard/${file}`), file);
  }
});

test("automatic server structure management is absent", async () => {
  const files = [
    "src/server/index.ts",
    "src/server/bot.ts",
    "src/server/store.ts",
    "src/server/permissions.ts",
    "src/shared/types.ts",
    "src/shared/validation.ts",
    "dashboard/app.js",
    "dashboard/config.js",
  ];
  const removed = /settings\.structure|autoPublishOnSetup|server setup|applyFoundation|foundationStatus/i;
  for (const file of files) assert.doesNotMatch(await read(file), removed, file);
  assert.match(await read("src/server/index.ts"), /\/maintenance\/archived/);
});
