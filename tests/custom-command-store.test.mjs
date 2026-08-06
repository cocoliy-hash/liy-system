import assert from "node:assert/strict";
import test from "node:test";

process.env.DEMO_MODE = "true";
process.env.ALLOW_REMOTE_DASHBOARD = "false";
process.env.COOKIE_SECURE = "false";
process.env.NGROK_AUTHTOKEN = "";
process.env.NGROK_DOMAIN = "";

const { Store, CommandRevisionConflictError } = await import("../dist/server/server/store.js");

const reply = { content: "Hello {mention}", ephemeral: false, embed: null };
const input = {
  name: "hello",
  description: "Say hello",
  enabled: true,
  responseMode: "static",
  response: reply,
  variants: [reply, { ...reply, content: "Hi {user}" }],
  rules: [],
  fallback: { ...reply, content: "This command is unavailable here." },
  access: { everyone: true, roleKeys: [], channelIds: [] },
};

test("custom commands support revision-safe CRUD and sync state", async () => {
  const store = new Store(":memory:");
  await store.init();
  try {
    const guildId = store.getConfig().guilds[0].id;
    const created = store.createCustomCommand(guildId, input);
    assert.equal(created.revision, 1);
    assert.equal(created.syncState, "local");
    assert.equal(created.published, false);

    const updated = store.updateCustomCommand(guildId, created.id, { ...input, description: "Updated", revision: 1 });
    assert.equal(updated.revision, 2);
    assert.equal(updated.description, "Updated");

    assert.throws(
      () => store.updateCustomCommand(guildId, created.id, { ...input, revision: 1 }),
      CommandRevisionConflictError,
    );

    const synced = store.markCustomCommandSynced(created.id, "100000000000000301", true);
    assert.equal(synced.syncState, "synced");
    assert.equal(synced.published, true);
    assert.equal(synced.discordCommandId, "100000000000000301");
    assert.equal(store.findPublishedCustomCommandByName(guildId, "hello")?.description, "Updated");

    const draft = store.updateCustomCommand(guildId, created.id, { ...input, name: "hello-v2", description: "Draft only", revision: 2 });
    assert.equal(draft.syncState, "local");
    assert.equal(draft.published, true);
    assert.equal(store.findPublishedCustomCommandByName(guildId, "hello")?.description, "Updated");
    assert.equal(store.findPublishedCustomCommandByName(guildId, "hello-v2"), undefined);

    store.recordCustomCommandInvocation(created.id);
    assert.equal(store.getCustomCommand(created.id)?.invocationCount, 1);
    assert.equal(store.deleteCustomCommandLocal(guildId, created.id), true);
  } finally {
    store.close();
  }
});

test("legacy premium command rules are read as Server Booster rules", async () => {
  const store = new Store(":memory:");
  await store.init();
  try {
    const guildId = store.getConfig().guilds[0].id;
    const legacy = store.createCustomCommand(guildId, {
      ...input,
      name: "booster-info",
      access: { everyone: false, roleKeys: ["premium"], channelIds: [] },
      rules: [{ roleKeys: ["premium"], channelIds: [], reply }],
    });
    assert.deepEqual(store.getCustomCommand(legacy.id)?.access.roleKeys, ["booster"]);
    assert.deepEqual(store.getCustomCommand(legacy.id)?.rules[0]?.roleKeys, ["booster"]);
  } finally {
    store.close();
  }
});
