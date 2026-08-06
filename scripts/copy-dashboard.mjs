import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";

const source = path.resolve("dashboard");
const destination = path.resolve("dist/dashboard");
await rm(destination, { recursive: true, force: true });
await mkdir(destination, { recursive: true });
await cp(source, destination, { recursive: true });
console.log("Dashboard copied to dist/dashboard.");
