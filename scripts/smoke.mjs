import { spawn } from "node:child_process";
import process from "node:process";

const port = 8791;
const origin = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, ["dist/server/server/index.js"], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    DEMO_MODE: "true",
    DASHBOARD_HOST: "127.0.0.1",
    DASHBOARD_PORT: String(port),
    DASHBOARD_ORIGIN: origin,
    DISCORD_REDIRECT_URI: `${origin}/auth/callback`,
    ALLOW_REMOTE_DASHBOARD: "false",
    COOKIE_SECURE: "false",
    NGROK_AUTHTOKEN: "",
    NGROK_DOMAIN: "",
  },
  stdio: ["ignore", "pipe", "pipe"],
});

let output = "";
child.stdout.on("data", (chunk) => { output += chunk.toString(); });
child.stderr.on("data", (chunk) => { output += chunk.toString(); });

async function waitForServer() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`Demo server exited early.\n${output}`);
    try {
      const response = await fetch(`${origin}/healthz`);
      if (response.ok) return response;
    } catch {
      // Startup is still in progress.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Demo server did not become healthy.\n${output}`);
}

try {
  const healthResponse = await waitForServer();
  const health = await healthResponse.json();
  if (health.ok !== true || health.botOnline !== true) throw new Error(`Unexpected health payload: ${JSON.stringify(health)}`);
  const readyResponse = await fetch(`${origin}/readyz`);
  const readiness = await readyResponse.json();
  if (!readyResponse.ok || readiness.ready !== true || readiness.databaseOk !== true || readiness.auditChainOk !== true) {
    throw new Error(`Unexpected readiness payload: ${JSON.stringify(readiness)}`);
  }
  const dashboard = await fetch(origin);
  if (!dashboard.ok || !(await dashboard.text()).includes("<div id=\"app\"")) {
    throw new Error("The dashboard entry page was not served correctly.");
  }
  console.log("✓ Demo server, health endpoint and dashboard entry page are ready.");
} finally {
  child.kill("SIGTERM");
  await Promise.race([
    new Promise((resolve) => child.once("exit", resolve)),
    new Promise((resolve) => setTimeout(resolve, 3_000)),
  ]);
}
