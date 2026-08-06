// Pterodactyl-compatible launcher. The repository includes compiled files,
// so startup stays lightweight and works within small memory limits.
import { access } from "node:fs/promises";

const entry = new URL("../dist/server/server/index.js", import.meta.url);

try {
  await access(entry);
} catch {
  console.error("Compiled server files are missing. Upload the complete release ZIP, including the dist folder.");
  process.exit(1);
}

await import(entry.href);
