import assert from "node:assert/strict";
import test from "node:test";

const { CHANNEL_TOPOLOGY, topologyNames, planArchivedTargets } = await import("../dist/server/shared/topology.js");

test("the server access profile uses the compact Liy structure", () => {
  const hub = CHANNEL_TOPOLOGY.find((item) => item.key === "hub");
  const changelog = CHANNEL_TOPOLOGY.find((item) => item.key === "changelog");
  const boost = CHANNEL_TOPOLOGY.find((item) => item.key === "boost");
  assert.equal(hub?.name, "hub");
  assert.deepEqual(topologyNames(changelog), ["chlog", "changelog", "release-notes"]);
  assert.deepEqual(topologyNames(boost), ["boost", "premium", "booster", "supporters"]);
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
