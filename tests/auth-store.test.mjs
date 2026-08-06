import assert from "node:assert/strict";
import test from "node:test";

process.env.DEMO_MODE = "true";
process.env.ALLOW_REMOTE_DASHBOARD = "false";
process.env.COOKIE_SECURE = "false";
process.env.NGROK_AUTHTOKEN = "";
process.env.NGROK_DOMAIN = "";

const { AuthStore } = await import("../dist/server/server/auth.js");
const { Store } = await import("../dist/server/server/store.js");

test("browser session IDs are hashed before storage", async () => {
  const store = new Store(":memory:");
  await store.init();
  try {
    const auth = new AuthStore(store);
    const session = auth.createSession({ id: "100000000000000099", username: "member" }, { "100000000000000001": ["owner"] });
    assert.equal(store.getSession(session.id), undefined);
    assert.equal(auth.get(session.id)?.user.username, "member");
  } finally {
    store.close();
  }
});

test("OAuth state is single-use and bound to the client address", async () => {
  const store = new Store(":memory:");
  await store.init();
  try {
    const auth = new AuthStore(store);
    const state = auth.createState("127.0.0.1");
    assert.equal(auth.consumeState(state, "127.0.0.2"), false);
    assert.equal(auth.consumeState(state, "127.0.0.1"), false);

    const second = auth.createState("127.0.0.1");
    assert.equal(auth.consumeState(second, "127.0.0.1"), true);
    assert.equal(auth.consumeState(second, "127.0.0.1"), false);
  } finally {
    store.close();
  }
});
