import assert from "node:assert/strict";
import test from "node:test";

const { CHANNEL_TOPOLOGY, topologyNames, planArchivedTargets } = await import("../dist/server/shared/topology.js");

test("the internal channel topology uses stable generic names", () => {
  const updates = CHANNEL_TOPOLOGY.find((item) => item.key === "updates");
  const access = CHANNEL_TOPOLOGY.find((item) => item.key === "getToken");
  assert.equal(updates?.name, "updates");
  assert.deepEqual(topologyNames(updates), ["updates"]);
  assert.deepEqual(topologyNames(access), ["access", "get-tkn", "get-token"]);
});

test("archived cleanup protects ticket archives", () => {
  const plan = planArchivedTargets([
    { id: "1", name: "/ archived", kind: "category" },
    { id: "2", name: "old-logs", kind: "channel", parentId: "1" },
    { id: "3", name: "tickets archived", kind: "category" },
    { id: "4", name: "ticket-live", kind: "channel", parentId: "3" },
  ], new Set());

  assert.deepEqual(plan.targets.map((target) => target.id), ["2", "1"]);
  assert.deepEqual(plan.protectedTicketArchiveIds, ["3", "4"]);
});
