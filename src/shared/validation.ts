import { z } from "zod";

const snowflake = z.string().regex(/^\d{17,20}$/, "Select a valid Discord resource.");
const optionalSnowflake = z.union([z.literal(""), snowflake]);
const buttonEmoji = z
  .string()
  .trim()
  .max(40)
  .refine(
    (value) =>
      !value ||
      /^<a?:[A-Za-z0-9_]{2,32}:\d{17,20}>$/.test(value) ||
      ([...value].length <= 8 && !/[\p{L}\p{N}\s<>@#]/u.test(value)),
    { message: "Use one standard emoji or a valid custom Discord emoji." },
  );
const safeText = (maximum: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(maximum)
    .refine((value) => !/@(?:everyone|here)/i.test(value), { message: "Mass mentions are not allowed." });
const optionalSafeText = (maximum: number) =>
  z
    .string()
    .trim()
    .max(maximum)
    .refine((value) => !/@(?:everyone|here)/i.test(value), { message: "Mass mentions are not allowed." });
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Choose a six-digit hex color.");
const optionalHttpsUrl = z
  .string()
  .trim()
  .max(2_048)
  .refine((value) => {
    if (!value) return true;
    try {
      return new URL(value).protocol === "https:";
    } catch {
      return false;
    }
  }, { message: "Use an empty value or a valid HTTPS URL." });

export const welcomePatchSchema = z
  .object({
    enabled: z.boolean(),
    channelId: optionalSnowflake,
    message: safeText(160),
    style: z.enum(["text", "embed"]),
    embedTitle: optionalSafeText(256),
    embedDescription: optionalSafeText(4_096),
    embedColor: hexColor,
    thumbnailUrl: optionalHttpsUrl,
    imageUrl: optionalHttpsUrl,
    footerText: optionalSafeText(2_048),
  })
  .strict()
  .refine((value) => !value.enabled || Boolean(value.channelId), {
    path: ["channelId"],
    message: "Choose a welcome channel before enabling greetings.",
  })
  .refine((value) => value.style !== "embed" || Boolean(value.embedTitle || value.embedDescription || value.imageUrl), {
    path: ["embedDescription"],
    message: "Add a title, description or image to the welcome embed.",
  });

export const autoRolePatchSchema = z
  .object({
    enabled: z.boolean(),
    roleId: optionalSnowflake,
    delaySeconds: z.number().int().min(0).max(300),
  })
  .strict()
  .refine((value) => !value.enabled || Boolean(value.roleId), {
    path: ["roleId"],
    message: "Choose a role before enabling Auto Role.",
  });

export const appearancePatchSchema = z
  .object({
    dashboardName: safeText(40),
    embedAuthor: optionalSafeText(256),
    embedAuthorIconUrl: optionalHttpsUrl,
    embedFooter: optionalSafeText(2_048),
    embedFooterIconUrl: optionalHttpsUrl,
    primaryColor: hexColor,
    successColor: hexColor,
    warningColor: hexColor,
    dangerColor: hexColor,
    neutralColor: hexColor,
  })
  .strict()
  .refine((value) => !value.embedAuthorIconUrl || Boolean(value.embedAuthor), {
    path: ["embedAuthor"],
    message: "Add an embed author name before using an author icon.",
  })
  .refine((value) => !value.embedFooterIconUrl || Boolean(value.embedFooter), {
    path: ["embedFooter"],
    message: "Add footer text before using a footer icon.",
  });

export const ticketPatchSchema = z
  .object({
    enabled: z.boolean(),
    panelChannelId: optionalSnowflake,
    categoryId: optionalSnowflake,
    reportProfileCategoryId: optionalSnowflake,
    archiveCategoryId: optionalSnowflake,
    logChannelId: optionalSnowflake,
    panelTitle: safeText(80),
    panelDescription: safeText(500),
    panelAccent: hexColor,
    panelAuthor: safeText(256),
    privacyTitle: safeText(256),
    privacyDescription: safeText(1_024),
    buttonLabel: safeText(80),
    buttonEmoji,
    buttonStyle: z.enum(["primary", "secondary", "success", "danger"]),
    openingTitle: safeText(80),
    openingDescription: safeText(600),
    footerText: safeText(120),
    supportLabel: safeText(100),
    supportDescription: safeText(100),
    supportEmoji: buttonEmoji,
    reportLabel: safeText(100),
    reportDescription: safeText(100),
    reportEmoji: buttonEmoji,
    pingStaff: z.boolean(),
  })
  .strict()
  .refine((value) => !value.enabled || Boolean(value.panelChannelId && value.categoryId && value.reportProfileCategoryId && value.archiveCategoryId && value.logChannelId), {
    path: ["panelChannelId"],
    message: "Choose the panel, all three ticket queues, ticket archive and transcript channel before enabling tickets.",
  });

const customEmbedFieldSchema = z.object({
  name: safeText(256),
  value: safeText(1_024),
  inline: z.boolean(),
}).strict();

const customEmbedLinkButtonSchema = z.object({
  label: safeText(80),
  url: optionalHttpsUrl.refine(Boolean, { message: "Every link button needs an HTTPS URL." }),
  emoji: buttonEmoji,
}).strict();

export const customEmbedMessageSchema = z
  .object({
    channelId: snowflake,
    content: optionalSafeText(2_000),
    title: optionalSafeText(256),
    url: optionalHttpsUrl,
    description: optionalSafeText(4_096),
    color: hexColor,
    authorName: optionalSafeText(256),
    authorUrl: optionalHttpsUrl,
    authorIconUrl: optionalHttpsUrl,
    thumbnailUrl: optionalHttpsUrl,
    imageUrl: optionalHttpsUrl,
    footerText: optionalSafeText(2_048),
    footerIconUrl: optionalHttpsUrl,
    timestamp: z.boolean(),
    fields: z.array(customEmbedFieldSchema).max(25),
    buttons: z.array(customEmbedLinkButtonSchema).max(5),
  })
  .strict()
  .refine((value) => Boolean(value.content || value.title || value.description || value.authorName || value.thumbnailUrl || value.imageUrl || value.footerText || value.fields.length || value.buttons.length), {
    path: ["description"],
    message: "Add message content or at least one visible embed element.",
  })
  .refine((value) => !value.url || Boolean(value.title), {
    path: ["title"],
    message: "A clickable embed URL requires a title.",
  })
  .refine((value) => !(value.authorUrl || value.authorIconUrl) || Boolean(value.authorName), {
    path: ["authorName"],
    message: "Author links and icons require an author name.",
  })
  .refine((value) => !value.footerIconUrl || Boolean(value.footerText), {
    path: ["footerText"],
    message: "A footer icon requires footer text.",
  })
  .refine((value) => {
    const fieldCharacters = value.fields.reduce((total, field) => total + field.name.length + field.value.length, 0);
    return value.title.length + value.description.length + value.authorName.length + value.footerText.length + fieldCharacters <= 6_000;
  }, {
    path: ["fields"],
    message: "Discord allows at most 6,000 total characters across one embed.",
  });


const customCommandRoleKey = z.enum([
  "owner", "manager", "developer", "admin", "quarantine",
  "booster", "premium", "hosted", "vanity", "tag", "member",
]);
const allowedCommandVariables = new Set(["user", "mention", "server", "channel", "memberCount"]);
const builtInCommandNames = new Set(["help", "server", "clear", "timeout", "warn", "warnings", "kick", "ban", "unban", "jail", "unjail", "lock", "unlock", "slowmode", "setup-status"]);

function hasOnlyKnownCommandVariables(value: string): boolean {
  return [...value.matchAll(/\{([a-zA-Z]+)\}/g)].every((match) => allowedCommandVariables.has(match[1] ?? ""));
}

const commandTemplateText = (maximum: number, optional = false) => {
  const base = optional ? optionalSafeText(maximum) : safeText(maximum);
  return base.refine(hasOnlyKnownCommandVariables, {
    message: "Use only {user}, {mention}, {server}, {channel}, or {memberCount}.",
  });
};

const customCommandEmbedSchema = z.object({
  title: commandTemplateText(256, true),
  description: commandTemplateText(4_096, true),
  color: hexColor,
  authorName: commandTemplateText(256, true),
  authorIconUrl: optionalHttpsUrl,
  thumbnailUrl: optionalHttpsUrl,
  imageUrl: optionalHttpsUrl,
  footerText: commandTemplateText(2_048, true),
  footerIconUrl: optionalHttpsUrl,
  timestamp: z.boolean(),
  fields: z.array(z.object({
    name: commandTemplateText(256),
    value: commandTemplateText(1_024),
    inline: z.boolean(),
  }).strict()).max(25),
}).strict()
  .refine((value) => !value.authorIconUrl || Boolean(value.authorName), {
    path: ["authorName"], message: "An author icon requires an author name.",
  })
  .refine((value) => !value.footerIconUrl || Boolean(value.footerText), {
    path: ["footerText"], message: "A footer icon requires footer text.",
  })
  .refine((value) => {
    const fields = value.fields.reduce((total, field) => total + field.name.length + field.value.length, 0);
    return value.title.length + value.description.length + value.authorName.length + value.footerText.length + fields <= 6_000;
  }, { path: ["fields"], message: "Discord allows at most 6,000 total characters across one embed." });

const customCommandReplySchema = z.object({
  content: commandTemplateText(2_000, true),
  ephemeral: z.boolean(),
  embed: customCommandEmbedSchema.nullable(),
}).strict().refine((value) => Boolean(
  value.content || value.embed?.title || value.embed?.description || value.embed?.authorName ||
  value.embed?.thumbnailUrl || value.embed?.imageUrl || value.embed?.footerText || value.embed?.fields.length
), { path: ["content"], message: "Add message text or at least one visible embed element." });

const uniqueArray = (values: readonly string[]) => new Set(values).size === values.length;

const customCommandRuleSchema = z.object({
  roleKeys: z.array(customCommandRoleKey).max(10).refine(uniqueArray, "Do not select the same role twice."),
  channelIds: z.array(snowflake).max(20).refine(uniqueArray, "Do not select the same channel twice."),
  reply: customCommandReplySchema,
}).strict().refine((value) => value.roleKeys.length > 0 || value.channelIds.length > 0, {
  path: ["roleKeys"], message: "Each rule needs at least one role or channel condition.",
});

const customCommandAccessSchema = z.object({
  everyone: z.boolean(),
  roleKeys: z.array(customCommandRoleKey).max(10).refine(uniqueArray, "Do not select the same role twice."),
  channelIds: z.array(snowflake).max(20).refine(uniqueArray, "Do not select the same channel twice."),
}).strict().refine((value) => value.everyone || value.roleKeys.length > 0 || value.channelIds.length > 0, {
  path: ["roleKeys"], message: "Allow everyone or select at least one role or channel.",
});

const customCommandShape = {
  name: z.string().trim().min(1).max(32).regex(/^[a-z0-9_-]+$/, "Use lowercase letters, numbers, hyphens, or underscores.")
    .refine((value) => !builtInCommandNames.has(value), "This name is reserved by a built-in command."),
  description: safeText(100),
  enabled: z.boolean(),
  responseMode: z.enum(["static", "random", "rules"]),
  response: customCommandReplySchema,
  variants: z.array(customCommandReplySchema).max(10),
  rules: z.array(customCommandRuleSchema).max(10),
  fallback: customCommandReplySchema,
  access: customCommandAccessSchema,
} as const;

function refineCustomCommand(value: { responseMode: "static" | "random" | "rules"; variants: unknown[]; rules: unknown[] }, context: z.RefinementCtx): void {
  if (value.responseMode === "random" && value.variants.length < 2) {
    context.addIssue({ code: "custom", path: ["variants"], message: "Random responses need at least two variants." });
  }
  if (value.responseMode === "rules" && value.rules.length < 1) {
    context.addIssue({ code: "custom", path: ["rules"], message: "Rule-based responses need at least one rule." });
  }
}

export const customCommandInputSchema = z.object(customCommandShape).strict().superRefine(refineCustomCommand);
export const customCommandUpdateSchema = z.object({ ...customCommandShape, revision: z.number().int().min(1) }).strict().superRefine(refineCustomCommand);

export const rulesPatchSchema = z
  .object({
    enabled: z.boolean(),
    channelId: optionalSnowflake,
    panelTitle: safeText(256),
    panelDescription: safeText(4_096),
    panelColor: hexColor,
    panelImageUrl: optionalHttpsUrl,
    buttonLabel: safeText(80),
    buttonEmoji,
    buttonStyle: z.enum(["primary", "secondary", "success", "danger"]),
    rulesTitle: safeText(256),
    rulesDescription: safeText(4_096),
    rulesColor: hexColor,
    rulesThumbnailUrl: optionalHttpsUrl,
    rulesImageUrl: optionalHttpsUrl,
    rulesFooter: optionalSafeText(2_048),
  })
  .strict()
  .refine((value) => !value.enabled || Boolean(value.channelId), {
    path: ["channelId"],
    message: "Choose a channel before enabling the Rules Panel.",
  });

export const loggingPatchSchema = z
  .object({
    channelId: optionalSnowflake,
    joinChannelId: optionalSnowflake,
    leaveChannelId: optionalSnowflake,
    moderationChannelId: optionalSnowflake,
    ticketChannelId: optionalSnowflake,
    antiNukeChannelId: optionalSnowflake,
    antiRaidChannelId: optionalSnowflake,
    jailChannelId: optionalSnowflake,
    memberEvents: z.boolean(),
    moderationEvents: z.boolean(),
    ticketEvents: z.boolean(),
    securityEvents: z.boolean(),
  })
  .strict();


export const serverSetupApplySchema = z.object({
  confirmation: z.literal("APPLY PERMISSIONS"),
  fingerprint: z.string().regex(/^[0-9a-f]{64}$/i, "Refresh the setup preview before applying permissions."),
}).strict();

export const archivedCleanupSchema = z
  .object({
    confirmation: z.literal("DELETE ARCHIVED"),
    fingerprint: z.string().regex(/^[0-9a-f]{64}$/i, "Refresh the cleanup preview before confirming."),
  })
  .strict();

export const securityPatchSchema = z
  .object({
    enabled: z.boolean(),
    alertChannelId: optionalSnowflake,
    antiSpamEnabled: z.boolean(),
    spamMessageLimit: z.number().int().min(3).max(20),
    spamWindowSeconds: z.number().int().min(3).max(60),
    repeatedMessageLimit: z.number().int().min(2).max(10),
    mentionLimit: z.number().int().min(3).max(30),
    timeoutMinutes: z.number().int().min(1).max(1_440),
    antiRaidEnabled: z.boolean(),
    raidJoinLimit: z.number().int().min(3).max(50),
    raidWindowSeconds: z.number().int().min(5).max(120),
    minimumAccountAgeHours: z.number().int().min(0).max(8_760),
    quarantineMinutes: z.number().int().min(1).max(1_440),
    dangerousFiles: z.boolean(),
    blockServerInvites: z.boolean(),
  })
  .strict()
  .refine((value) => !value.enabled || Boolean(value.alertChannelId), {
    path: ["alertChannelId"],
    message: "Choose an alert channel before enabling the security engine.",
  });

export const presencePatchSchema = z
  .object({
    status: z.enum(["online", "idle", "dnd", "invisible"]),
    rotationEnabled: z.boolean(),
    intervalSeconds: z.number().int().min(15).max(86_400),
    activities: z.array(z.object({
      type: z.enum(["Playing", "Watching", "Listening", "Competing", "Streaming"]),
      text: safeText(80),
      streamUrl: optionalHttpsUrl,
    }).strict()).min(1).max(12),
  })
  .strict()
  .superRefine((value, context) => {
    value.activities.forEach((activity, index) => {
      if (activity.type === "Streaming" && !activity.streamUrl) {
        context.addIssue({ code: "custom", path: ["activities", index, "streamUrl"], message: "Streaming activities require an HTTPS stream URL." });
      }
    });
  });

const serverContentKey = z.enum(["welcome", "commands", "news", "changelog", "repo", "status"]);
const serverContentMessageSchema = z.object({
  key: serverContentKey,
  enabled: z.boolean(),
  channelId: optionalSnowflake,
  title: safeText(256),
  description: safeText(4_096),
  color: hexColor,
  footerText: optionalSafeText(2_048),
  thumbnailUrl: optionalHttpsUrl,
  imageUrl: optionalHttpsUrl,
  timestamp: z.boolean(),
}).strict().refine((value) => !value.enabled || Boolean(value.channelId), {
  path: ["channelId"],
  message: "Choose a destination channel before enabling this message.",
});

export const serverContentPatchSchema = z.object({
  messages: z.array(serverContentMessageSchema).length(6),
}).strict().superRefine((value, context) => {
  const keys = value.messages.map((message) => message.key);
  if (new Set(keys).size !== 6) context.addIssue({ code: "custom", path: ["messages"], message: "Each server content template must appear exactly once." });
});

export const roleAssignmentsSchema = z
  .object({
    owner: snowflake,
    manager: snowflake,
    developer: snowflake,
    admin: optionalSnowflake,
    headModerator: optionalSnowflake,
    moderator: optionalSnowflake,
    trialModerator: optionalSnowflake,
    ticketSupport: optionalSnowflake,
    staff: optionalSnowflake,
    helper: optionalSnowflake,
    quarantine: snowflake,
    member: snowflake,
    serviceBot: snowflake,
    media: optionalSnowflake,
    booster: optionalSnowflake,
    premium: optionalSnowflake,
    hosted: optionalSnowflake,
    vanity: optionalSnowflake,
    tag: optionalSnowflake,
  })
  .strict()
  .superRefine((roles, context) => {
    const configured = Object.entries(roles).filter(([, id]) => Boolean(id));
    const seen = new Map<string, string>();
    for (const [key, id] of configured) {
      const previous = seen.get(id);
      if (previous) context.addIssue({ code: "custom", path: [key], message: `This role is already assigned to ${previous}.` });
      else seen.set(id, key);
    }
  });

export function safeTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{([a-zA-Z]+)\}/g, (full, key: string) => values[key] ?? full);
}
