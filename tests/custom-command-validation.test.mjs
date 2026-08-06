import assert from "node:assert/strict";
import test from "node:test";
import { customCommandInputSchema } from "../dist/server/shared/validation.js";

const reply = { content: "Hello {mention}", ephemeral: false, embed: null };
const valid = {
  name: "hello",
  description: "Say hello",
  enabled: true,
  responseMode: "static",
  response: reply,
  variants: [reply, { ...reply, content: "Hi {user}" }],
  rules: [],
  fallback: { ...reply, content: "Unavailable" },
  access: { everyone: true, roleKeys: [], channelIds: [] },
};

test("custom command schema accepts safe templates", () => {
  assert.equal(customCommandInputSchema.parse(valid).name, "hello");
});

test("custom command schema rejects built-ins, mass mentions and unknown variables", () => {
  assert.equal(customCommandInputSchema.safeParse({ ...valid, name: "help" }).success, false);
  assert.equal(customCommandInputSchema.safeParse({ ...valid, response: { ...reply, content: "@everyone" } }).success, false);
  assert.equal(customCommandInputSchema.safeParse({ ...valid, response: { ...reply, content: "{unknown}" } }).success, false);
});

test("random and rule modes enforce their required data", () => {
  assert.equal(customCommandInputSchema.safeParse({ ...valid, responseMode: "random", variants: [reply] }).success, false);
  assert.equal(customCommandInputSchema.safeParse({ ...valid, responseMode: "rules", rules: [] }).success, false);
});
