import { spawnSync } from "node:child_process";

for (const [command, args] of [
  [process.execPath, ["scripts/build-server.mjs"]],
  [process.execPath, ["scripts/copy-dashboard.mjs"]],
]) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if ((result.status ?? 1) !== 0) process.exit(result.status ?? 1);
}
