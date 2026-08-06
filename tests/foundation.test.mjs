import assert from "node:assert/strict";
import test from "node:test";

const { FOUNDATION_BLUEPRINT, foundationNames, planArchivedTargets, summarizeFoundation } = await import("../dist/server/shared/foundation.js");

const permissions = {
  manageChannels: true,
  manageRoles: true,
  viewAuditLog: true,
  roleHierarchy: true,
  roleMatrix: true,
};

test("the default foundation uses generic public channel names", () => {
  const updates = FOUNDATION_BLUEPRINT.find((item) => item.key === "updates");
  const access = FOUNDATION_BLUEPRINT.find((item) => item.key === "getToken");
  assert.equal(updates?.name, "updates");
  assert.deepEqual(foundationNames(updates), ["updates"]);
  assert.deepEqual(foundationNames(access), ["access", "get-tkn", "get-token"]);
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

test("foundation readiness requires every mapping and permission", () => {
  const found = Object.fromEntries(FOUNDATION_BLUEPRINT.map((item, index) => [item.key, String(100000000000000000n + BigInt(index))]));
  assert.equal(summarizeFoundation(found, permissions, true).ready, true);
  assert.equal(summarizeFoundation({ ...found, chat: undefined }, permissions, true).ready, false);
  assert.equal(summarizeFoundation(found, { ...permissions, roleHierarchy: false }, true).ready, false);
  assert.equal(summarizeFoundation(found, permissions, false).ready, false);
});
