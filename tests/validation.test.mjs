import assert from "node:assert/strict";
import test from "node:test";

const {
  customEmbedMessageSchema,
  roleAssignmentsSchema,
  safeTemplate,
  securityPatchSchema,
  welcomePatchSchema,
} = await import("../dist/server/shared/validation.js");

const validWelcome = {
  enabled: true,
  channelId: "100000000000000201",
  message: "Hi {mention}",
  style: "text",
  embedTitle: "Welcome",
  embedDescription: "Welcome {mention}.",
  embedColor: "#5865F2",
  thumbnailUrl: "",
  imageUrl: "",
  footerText: "Liy System",
};

test("managed messages accept known variables and block mass mentions", () => {
  assert.equal(welcomePatchSchema.safeParse(validWelcome).success, true);
  assert.equal(welcomePatchSchema.safeParse({ ...validWelcome, message: "@everyone hello" }).success, false);
  assert.equal(safeTemplate("Hi {mention} — welcome to {server}", { mention: "<@1>", server: "Example" }), "Hi <@1> — welcome to Example");
});

test("custom embeds require HTTPS and stay within Discord limits", () => {
  const embed = {
    channelId: "100000000000000201",
    content: "",
    title: "Community update",
    url: "https://example.com/update",
    description: "Everything you need to know.",
    color: "#5865F2",
    authorName: "Liy System",
    authorUrl: "",
    authorIconUrl: "",
    thumbnailUrl: "",
    imageUrl: "",
    footerText: "Official update",
    footerIconUrl: "",
    timestamp: true,
    fields: [{ name: "Status", value: "Ready", inline: true }],
    buttons: [{ label: "Read more", url: "https://example.com", emoji: "↗️" }],
  };

  assert.equal(customEmbedMessageSchema.safeParse(embed).success, true);
  assert.equal(customEmbedMessageSchema.safeParse({ ...embed, content: "@here" }).success, false);
  assert.equal(customEmbedMessageSchema.safeParse({ ...embed, buttons: [{ ...embed.buttons[0], url: "http://example.com" }] }).success, false);
});

test("the role matrix requires unique core roles", () => {
  const roles = {
    owner: "100000000000000001",
    manager: "100000000000000002",
    developer: "100000000000000003",
    admin: "",
    headModerator: "",
    moderator: "",
    trialModerator: "",
    ticketSupport: "",
    staff: "",
    helper: "",
    quarantine: "100000000000000011",
    member: "100000000000000012",
    serviceBot: "100000000000000013",
    media: "",
    booster: "",
    premium: "",
    hosted: "",
    vanity: "",
    tag: "",
  };

  assert.equal(roleAssignmentsSchema.safeParse(roles).success, true);
  assert.equal(roleAssignmentsSchema.safeParse({ ...roles, developer: "" }).success, false);
  assert.equal(roleAssignmentsSchema.safeParse({ ...roles, quarantine: roles.manager }).success, false);
});

test("security settings reject missing alert channels and extreme durations", () => {
  const policy = {
    enabled: true,
    alertChannelId: "100000000000000201",
    antiSpamEnabled: true,
    spamMessageLimit: 7,
    spamWindowSeconds: 8,
    repeatedMessageLimit: 3,
    mentionLimit: 6,
    timeoutMinutes: 10,
    antiRaidEnabled: true,
    raidJoinLimit: 8,
    raidWindowSeconds: 12,
    minimumAccountAgeHours: 24,
    quarantineMinutes: 30,
    dangerousFiles: true,
    blockServerInvites: false,
  };

  assert.equal(securityPatchSchema.safeParse(policy).success, true);
  assert.equal(securityPatchSchema.safeParse({ ...policy, alertChannelId: "" }).success, false);
  assert.equal(securityPatchSchema.safeParse({ ...policy, timeoutMinutes: 10_000 }).success, false);
});
