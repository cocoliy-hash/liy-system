import assert from "node:assert/strict";
import test from "node:test";

const { accessForRoleIds, authorityFor, can, capabilitiesFor, clearLimit, timeoutLimitMinutes } = await import("../dist/server/server/permissions.js");

const roles = {
  owner: "100000000000000001",
  manager: "100000000000000002",
  developer: "100000000000000003",
  admin: "100000000000000004",
  headModerator: "",
  moderator: "",
  trialModerator: "",
  ticketSupport: "",
  staff: "",
  helper: "",
  quarantine: "100000000000000011",
  member: "100000000000000012",
  serviceBot: "100000000000000013",
  media: "100000000000000014",
  booster: "100000000000000015",
  premium: "",
  hosted: "100000000000000016",
  vanity: "100000000000000017",
  tag: "100000000000000018",
};

test("dashboard capabilities remain separated by role", () => {
  assert.equal(can("developer", "settings.bot"), true);
  assert.equal(can("developer", "settings.autorole"), false);
  assert.equal(can("developer", "embeds.manage"), true);
  assert.equal(can("developer", "commands.manage"), true);
  assert.equal(can("admin", "moderation.ban"), true);
  assert.equal(can("admin", "settings.roles"), false);
  assert.equal(can("manager", "settings.cleanup"), false);
  assert.equal(can("manager", "moderation.jail"), true);
  assert.equal(can("owner", "settings.setup"), true);
  assert.equal(can("manager", "settings.setup"), false);
  assert.equal(can("owner", "settings.cleanup"), true);
});

test("multiple dashboard roles combine their capabilities", () => {
  assert.equal(can(["developer", "admin"], "settings.bot"), true);
  assert.equal(can(["developer", "admin"], "moderation.ban"), true);
});

test("utility and quarantine roles never grant dashboard access", () => {
  assert.deepEqual(accessForRoleIds([roles.media, roles.booster, roles.member, roles.quarantine], roles), []);
  assert.deepEqual(accessForRoleIds([roles.developer, roles.admin], roles), ["developer"]);
  assert.deepEqual(accessForRoleIds([roles.manager], roles), ["manager"]);
  assert.deepEqual(accessForRoleIds([], roles, true), ["owner"]);
});

test("legacy moderation levels keep bounded limits", () => {
  assert.equal(timeoutLimitMinutes(["trial_moderator"]), 60);
  assert.equal(clearLimit(["trial_moderator"]), 25);
  assert.equal(timeoutLimitMinutes(["trial_moderator", "head_moderator"]), 10_080);
  assert.ok(authorityFor(["moderator"]) > authorityFor(["trial_moderator"]));
  assert.deepEqual(capabilitiesFor(undefined), []);
});
