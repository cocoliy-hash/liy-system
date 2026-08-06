import { spawnSync } from "node:child_process";

const isWindows = process.platform === "win32";
const localCommand = isWindows ? "tsc.cmd" : "tsc";
const args = ["--noEmit", "-p", "tsconfig.json"];

let result = spawnSync(localCommand, args, { stdio: "inherit" });
if (result.error?.code === "ENOENT") {
  const npx = isWindows ? "npx.cmd" : "npx";
  result = spawnSync(npx, ["--yes", "--package", "typescript@5.8.3", "tsc", ...args], { stdio: "inherit" });
}

if (result.error) throw result.error;
process.exit(result.status ?? 1);
