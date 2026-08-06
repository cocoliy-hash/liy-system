import { createDecipheriv } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config({ path: ".env", quiet: true });

const [inputArg, outputArg] = process.argv.slice(2);
if (!inputArg || !outputArg) {
  console.error("Usage: npm run backup:decrypt -- data/backups/FILE.sqlite.enc restored.sqlite");
  process.exit(1);
}

const input = path.resolve(inputArg);
const output = path.resolve(outputArg);
if (!existsSync(input)) throw new Error("The encrypted backup file does not exist.");
if (existsSync(output)) throw new Error("Refusing to overwrite an existing output file.");
if (input === output) throw new Error("Input and output must be different files.");

const keyHex = process.env.DATA_ENCRYPTION_KEY?.trim() ?? "";
if (!/^[0-9a-fA-F]{64}$/.test(keyHex)) throw new Error("DATA_ENCRYPTION_KEY is missing or invalid.");

const payload = await readFile(input);
if (payload.length < 35 || payload.subarray(0, 6).toString("ascii") !== "LIYDB1") throw new Error("This is not a supported Liy System backup.");

const iv = payload.subarray(6, 18);
const tag = payload.subarray(18, 34);
const ciphertext = payload.subarray(34);
const decipher = createDecipheriv("aes-256-gcm", Buffer.from(keyHex, "hex"), iv);
decipher.setAuthTag(tag);
const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);

await mkdir(path.dirname(output), { recursive: true, mode: 0o700 });
await writeFile(output, plaintext, { mode: 0o600, flag: "wx" });
console.log(`Backup verified and decrypted to ${output}`);
