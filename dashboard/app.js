import { brandMark, icon } from "./icons.js";
import { COMMAND_ROLE_DEFS, CONTENT_META, NAV, PAGE_META, ROLE_DEFS } from "./config.js";

const app = document.getElementById("app");
const state = {
  data: null,
  page: "overview",
  loading: true,
  mobileNav: false,
  embed: null,
  embedTemplates: [],
  embedHistory: [],
  selectedEmbedTemplate: "",
  selectedEmbedMessageId: "",
  content: null,
  selectedContent: "welcome",
  presence: null,
  previewActivity: 0,
  archived: null,
  cleanupConfirmation: "",
  setupPreview: null,
  setupConfirmation: "",
  setupBusy: false,
  toastTimer: null,
  commands: [],
  selectedCommandId: "",
  commandDraft: null,
  commandDirty: false,
  commandSearch: "",
  commandBusy: false,
  commandIssues: [],
  commandPalette: false,
  paletteIndex: 0,
  requestedGuildId: "",
  lastLoadedAt: null,
  loadController: null,
};







function esc(value = "") {
  return String(value).replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character]);
}
function attr(value = "") { return esc(value); }
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function storageKey(kind) { return `liy.v3.9.${kind}.${state.data?.selectedGuild?.id || "default"}`; }
function readStorage(kind, fallback) {
  try { const value = localStorage.getItem(storageKey(kind)); return value ? JSON.parse(value) : fallback; }
  catch { return fallback; }
}
function writeStorage(kind, value) { try { localStorage.setItem(storageKey(kind), JSON.stringify(value)); } catch { /* Private browsing or disabled storage. */ } }
function readPreference(key, fallback = "") { try { return localStorage.getItem(key) || fallback; } catch { return fallback; } }
function writePreference(key, value) { try { localStorage.setItem(key, value); } catch { /* Storage may be unavailable. */ } }
function saveEmbedDraft() { if (state.embed) writeStorage("embed-draft", state.embed); }
function saveEmbedLibrary() { writeStorage("embed-templates", state.embedTemplates); writeStorage("embed-history", state.embedHistory); }
function selectedEmbedRecord() { return state.embedHistory.find((entry) => entry.messageId === state.selectedEmbedMessageId) || null; }
function cap(capability) { return state.data?.capabilities?.includes(capability); }
function anyCap(list = []) { return !list.length || list.some(cap); }
function channelName(id) { return state.data?.channels?.find((channel) => channel.id === id)?.name || "channel"; }
function selectedGuild() { return state.data.selectedGuild; }
function formatUptime(seconds = 0) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}
function relativeTime(value) {
  const seconds = Math.max(1, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}
function human(value = "") { return value.replaceAll(".", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()); }
function checked(value) { return value ? "checked" : ""; }
function selected(value, expected) { return value === expected ? "selected" : ""; }

function routePage() {
  const route = location.hash.replace(/^#\/?/, "").split("/")[0];
  return NAV.some(([id]) => id === route) ? route : "overview";
}
function navigate(page, replace = false) {
  if (!NAV.some(([id]) => id === page)) return;
  if (state.page === "commands" && page !== "commands" && state.commandDirty && !confirm("Discard unsaved command changes?")) return;
  state.page = page;
  state.mobileNav = false;
  state.commandPalette = false;
  const nextHash = `#/${page}`;
  if (location.hash !== nextHash) {
    if (replace) history.replaceState(null, "", nextHash);
    else history.pushState(null, "", nextHash);
  }
  render();
  requestAnimationFrame(() => document.getElementById("main-content")?.focus({ preventScroll: true }));
}
function currentPageMeta() {
  const nav = NAV.find(([id]) => id === state.page) || NAV[0];
  return { id: nav[0], icon: nav[1], label: nav[2], group: nav[4] || "Workspace" };
}

async function api(path, requestOptions = {}) {
  const { timeoutMs = 15_000, ...options } = requestOptions;
  const headers = new Headers(options.headers || {});
  if (options.body) headers.set("content-type", "application/json");
  if (state.data?.csrfToken && !["GET", "HEAD"].includes(options.method || "GET")) headers.set("x-csrf-token", state.data.csrfToken);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  options.signal?.addEventListener("abort", () => controller.abort(), { once: true });
  try {
    const response = await fetch(path, { credentials: "same-origin", ...options, headers, signal: controller.signal });
    if (response.status === 204) return undefined;
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(body.issues?.[0]?.message || body.error || "The action could not be completed.");
      error.issues = body.issues || [];
      error.code = body.code;
      error.requestId = body.requestId;
      throw error;
    }
    return body;
  } catch (error) {
    if (error?.name === "AbortError") throw new Error("The request took too long. Check the server connection and try again.");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function toast(tone, text) {
  clearTimeout(state.toastTimer);
  document.querySelector(".toast")?.remove();
  const node = document.createElement("div");
  node.className = `toast ${tone}`;
  node.setAttribute("role", tone === "error" ? "alert" : "status");
  node.setAttribute("aria-live", tone === "error" ? "assertive" : "polite");
  node.textContent = text;
  document.body.appendChild(node);
  state.toastTimer = setTimeout(() => node.remove(), 3600);
}

async function load(showLoading = false, guildId = state.requestedGuildId) {
  state.loadController?.abort();
  const controller = new AbortController();
  state.loadController = controller;
  if (showLoading) { state.loading = true; render(); }
  try {
    const query = guildId ? `?guildId=${encodeURIComponent(guildId)}` : "";
    const dashboard = await api(`/api/dashboard${query}`, { signal: controller.signal });
    if (controller.signal.aborted) return;
    state.data = dashboard;
    state.requestedGuildId = dashboard.selectedGuild.id;
    writePreference("liy.selectedGuild", state.requestedGuildId);
    state.commands = dashboard.capabilities.includes("commands.manage")
      ? await api(`/api/guilds/${dashboard.selectedGuild.id}/commands`, { signal: controller.signal })
      : [];
    if (controller.signal.aborted) return;

    const selected = state.commands.find((entry) => entry.id === state.selectedCommandId);
    if (selected) state.commandDraft = clone(selected);
    else {
      state.selectedCommandId = state.commands[0]?.id || "";
      state.commandDraft = state.commands[0] ? clone(state.commands[0]) : blankCommand();
    }
    state.commandDirty = false;
    state.loading = false;
    state.lastLoadedAt = new Date();
    document.title = `${dashboard.selectedGuild.appearance.dashboardName} · Control Center`;
    state.content = clone(dashboard.selectedGuild.serverContent);
    state.presence = clone(dashboard.bot.presence);
    const storedTemplates = readStorage("embed-templates", []);
    const storedHistory = readStorage("embed-history", []);
    state.embedTemplates = Array.isArray(storedTemplates) ? storedTemplates.filter((entry) => entry?.name && entry?.payload) : [];
    state.embedHistory = Array.isArray(storedHistory) ? storedHistory.filter((entry) => entry?.messageId && entry?.channelId && entry?.payload) : [];
    state.embed = readStorage("embed-draft", null) || blankEmbed();
    render();
  } catch (error) {
    if (controller.signal.aborted) return;
    state.loading = false;
    if (String(error.message).includes("Sign in")) renderLogin();
    else renderFatal(error.message);
  }
}

function blankEmbed() {
  const guild = state.data?.selectedGuild;
  return {
    channelId: "", content: "", title: "", url: "", description: "",
    color: guild?.appearance?.primaryColor || "#8B5CF6", authorName: "", authorUrl: "", authorIconUrl: "",
    thumbnailUrl: "", imageUrl: "", footerText: "", footerIconUrl: "", timestamp: false,
    fields: [], buttons: [],
  };
}

function renderLogin() {
  app.innerHTML = `<main class="auth-shell">
    <div class="auth-ambient" aria-hidden="true"><span></span><span></span><span></span></div>
    <section class="auth-card">
      <div class="auth-brand">${brandMark("large")}<div><strong>liy system</strong><span>Control Center</span></div></div>
      <div class="auth-copy"><span class="eyebrow">Private operations workspace</span><h1>Your server.<br><em>Under control.</em></h1><p>Sign in with Discord to manage commands, security, content and server operations from one protected workspace.</p></div>
      <div class="auth-trust"><span>${icon("shield")}Live role verification</span><span>${icon("lock")}Session protected</span><span>${icon("history")}Fully audited</span></div>
      <a class="primary-button auth-button" href="/auth/discord"><span>Continue with Discord</span>${icon("external")}</a>
      <small class="auth-footnote">Access is checked against your current Discord roles on every protected request.</small>
    </section>
    <aside class="auth-showcase" aria-hidden="true">
      <div class="showcase-orbit"><span></span><span></span><span></span></div>
      <div class="showcase-window"><div class="showcase-bar"><i></i><i></i><i></i><span>Operations overview</span></div><div class="showcase-body"><div class="showcase-sidebar"></div><div class="showcase-content"><div class="showcase-hero"></div><div class="showcase-metrics"><i></i><i></i><i></i></div><div class="showcase-panels"><i></i><i></i></div></div></div></div>
      <div class="showcase-status"><i></i><div><strong>All systems operational</strong><span>Discord connection secured</span></div></div>
    </aside>
  </main>`;
}
function renderFatal(message) {
  app.innerHTML = `<main class="auth-shell single"><section class="auth-card error-card">${brandMark("large")}<span class="eyebrow">Dashboard unavailable</span><h1>We could not open the workspace.</h1><p>${esc(message)}</p><button class="primary-button auth-button" id="retry-load"><span>Try again</span>${icon("refresh")}</button></section></main>`;
  document.getElementById("retry-load")?.addEventListener("click", () => load(true));
}
function renderLoading() {
  app.innerHTML = `<main class="loading-shell"><div class="loading-mark">${brandMark("large")}<span></span></div><div><strong>Opening the control center</strong><span>Verifying Discord access and server state…</span></div><div class="loading-track"><i></i></div></main>`;
}

function renderPalette(allowed) {
  if (!state.commandPalette) return "";
  return `<div class="palette-backdrop" data-action="close-palette"><section class="command-palette" role="dialog" aria-modal="true" aria-label="Quick navigation" data-palette-panel>
    <div class="palette-search">${icon("search")}<input id="palette-search" autocomplete="off" placeholder="Go to a page…" aria-label="Search dashboard pages" /><kbd>ESC</kbd></div>
    <div class="palette-results" id="palette-results">${allowed.map(([id, iconName, label, , group]) => `<button data-page="${id}" data-palette-item data-search="${attr(`${label} ${group}`.toLowerCase())}"><span>${icon(iconName)}</span><div><strong>${esc(label)}</strong><small>${esc(group)}</small></div>${icon("chevron")}</button>`).join("")}</div>
    <div class="palette-empty" id="palette-empty" hidden>No matching page.</div>
    <footer><span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span><span><kbd>↵</kbd> Open</span><span>Quick navigation</span></footer>
  </section></div>`;
}

function render() {
  if (state.loading || !state.data) return renderLoading();
  const data = state.data;
  const guild = data.selectedGuild;
  const summary = data.guilds.find((entry) => entry.id === guild.id) || data.guilds[0];
  const allowed = NAV.filter(([, , , capabilities]) => anyCap(capabilities));
  if (!allowed.some(([id]) => id === state.page)) state.page = "overview";
  const current = currentPageMeta();
  const groups = [...new Set(allowed.map((entry) => entry[4] || "Workspace"))];
  app.innerHTML = `
    <a class="skip-link" href="#main-content">Skip to content</a>
    <div class="app-backdrop" aria-hidden="true"><span></span><span></span><span></span></div>
    <div class="app-shell">
      <aside class="sidebar ${state.mobileNav ? "is-open" : ""}">
        <div class="brand-row">${brandMark()}<div><strong>${esc(guild.appearance.dashboardName)}</strong><span>Control Center</span></div><button class="icon-button mobile-only" data-action="close-nav" aria-label="Close navigation">${icon("close")}</button></div>
        <div class="workspace-card"><span class="workspace-avatar">${esc(guild.label.charAt(0).toUpperCase())}</span><label><small>Active server</small>${data.guilds.length > 1 ? `<select id="guild-switcher" aria-label="Active Discord server">${data.guilds.map((entry) => `<option value="${attr(entry.id)}" ${selected(entry.id, guild.id)}>${esc(entry.label)}</option>`).join("")}</select>` : `<strong>${esc(summary?.label || guild.label)}</strong>`}</label><span class="workspace-live"><i></i>Live</span></div>
        <nav class="navigation" aria-label="Primary navigation">${groups.map((group) => `<section class="nav-group"><p class="nav-label">${esc(group)}</p>${allowed.filter((entry) => (entry[4] || "Workspace") === group).map(([id, iconName, label]) => `<button class="nav-item ${state.page === id ? "is-active" : ""}" data-page="${id}" ${state.page === id ? 'aria-current="page"' : ""}><span class="nav-icon">${icon(iconName)}</span><span>${esc(label)}</span>${state.page === id ? `<i></i>` : ""}</button>`).join("")}</section>`).join("")}</nav>
        <div class="sidebar-foot"><div class="user-block">${data.user.avatarUrl ? `<img class="avatar" src="${attr(data.user.avatarUrl)}" alt="" />` : `<span class="avatar fallback">${esc(data.user.username.charAt(0).toUpperCase())}</span>`}<div><strong>${esc(data.user.username)}</strong><span>${esc(summary?.access || "verified")} access</span></div></div><button class="icon-button" data-action="logout" title="Sign out" aria-label="Sign out">${icon("logout")}</button></div>
      </aside>
      ${state.mobileNav ? `<button class="nav-scrim" data-action="close-nav" aria-label="Close navigation"></button>` : ""}
      <main class="main-shell">
        <header class="topbar">
          <div class="topbar-left"><button class="icon-button mobile-only" data-action="open-nav" aria-label="Open navigation">${icon("menu")}</button><div class="breadcrumb"><span>${esc(current.group)}</span>${icon("chevron")}<strong>${esc(current.label)}</strong></div></div>
          <div class="topbar-right"><button class="quick-search-button" data-action="open-palette">${icon("search")}<span>Jump to…</span><kbd>⌘ K</kbd></button><span class="refresh-meta">Updated ${state.lastLoadedAt ? relativeTime(state.lastLoadedAt) : "just now"}</span><span class="status-chip ${data.bot.online ? "online" : "offline"}"><i></i>${data.bot.online ? "Systems online" : "Bot offline"}</span>${data.demoMode ? `<span class="demo-chip">Demo</span>` : ""}<button class="icon-button" data-action="refresh" title="Refresh data" aria-label="Refresh data">${icon("refresh")}</button></div>
        </header>
        <div class="page-wrap" id="main-content" tabindex="-1">${renderPage()}</div>
      </main>
    </div>${renderPalette(allowed)}`;
  bindGlobal();
  bindPage();
}

function pageHeader(eyebrow, title, description) {
  const current = currentPageMeta();
  return `<header class="page-header"><div class="page-icon">${icon(current.icon)}</div><div class="page-heading"><span class="eyebrow">${esc(eyebrow)}</span><h1>${esc(title)}</h1><p>${esc(description)}</p></div><div class="page-header-meta"><span>${icon("shield")}Protected workspace</span><small>v3.10.1</small></div></header>`;
}
function sectionTitle(title, description, action = "") { return `<div class="section-title"><div><h3>${esc(title)}</h3><p>${esc(description)}</p></div>${action}</div>`; }
function metric(iconName, label, value, meta, tone = "") { return `<article class="metric-card ${tone}"><div class="metric-card-head"><div class="metric-icon">${icon(iconName)}</div><span>${esc(label)}</span></div><strong>${esc(value)}</strong><small>${esc(meta)}</small><i class="metric-glow"></i></article>`; }
function field(label, control, hint = "") { return `<label class="field"><span>${esc(label)}</span>${control}${hint ? `<small>${esc(hint)}</small>` : ""}</label>`; }
function toggle(name, value, label) { return `<button type="button" class="toggle ${value ? "on" : ""}" role="switch" aria-checked="${value}" data-toggle="${name}" aria-label="${esc(label)}"><span></span></button>`; }
function channelOptions(value, includeCategories = false) {
  const allowed = state.data.channels.filter((channel) => channel.type === "text" || (includeCategories && channel.type === "category"));
  return `<option value="">Select a channel</option>${allowed.map((channel) => `<option value="${attr(channel.id)}" ${selected(value, channel.id)}>${channel.parentName ? `${esc(channel.parentName)} / ` : ""}${channel.type === "category" ? "▾" : "#"} ${esc(channel.name)}</option>`).join("")}`;
}
function roleOptions(value, key = "") {
  return `<option value="">${ROLE_DEFS.find(([roleKey]) => roleKey === key)?.[3] ? "Select required role" : "Not mapped (optional)"}</option>${state.data.roles.filter((role) => !role.managed && (role.id === value || key === "owner" || key === "member" || role.belowBot)).map((role) => `<option value="${attr(role.id)}" ${selected(value, role.id)}>${esc(role.name)}${role.belowBot ? "" : " · above bot"}</option>`).join("")}`;
}
function embedPreview(message, author = "liy x system") {
  const authorLine = message.authorName ? `<small class="embed-author">${message.authorIconUrl ? `<img src="${attr(message.authorIconUrl)}" alt="" />` : ""}<span>${esc(message.authorName)}</span></small>` : "";
  const footer = message.footerText || "liy x system";
  return `<div class="discord-stage embed-stage"><div class="discord-message"><div class="bot-avatar small">L</div><div><strong>${esc(author)} <em>APP</em><time>Today at 21:18</time></strong>${message.content ? `<p>${esc(message.content)}</p>` : ""}<div class="discord-embed ${message.thumbnailUrl ? "has-thumbnail" : ""}"><div class="embed-main">${authorLine}<strong class="${message.url ? "linked" : ""}">${esc(message.title || "Untitled embed")}</strong><p class="rules-copy">${esc(message.description || "Your embed description appears here.")}</p>${message.fields?.length ? `<div class="embed-field-preview">${message.fields.map((entry) => `<span class="${entry.inline ? "inline" : ""}"><b>${esc(entry.name || "Field")}</b><small>${esc(entry.value || "Value")}</small></span>`).join("")}</div>` : ""}${message.imageUrl ? `<img class="embed-image" src="${attr(message.imageUrl)}" alt="" />` : ""}<footer>${message.footerIconUrl ? `<img src="${attr(message.footerIconUrl)}" alt="" />` : ""}<span>${esc(footer)}${message.timestamp ? " · Today at 21:18" : ""}</span></footer></div>${message.thumbnailUrl ? `<img class="embed-thumbnail" src="${attr(message.thumbnailUrl)}" alt="" />` : ""}</div>${message.buttons?.length ? `<div class="embed-button-preview">${message.buttons.map((button) => `<span>${esc(button.emoji)} ${esc(button.label || "Link")} ↗</span>`).join("")}</div>` : ""}</div></div></div>`;
}

function renderPage() {
  const pages = { overview: renderOverview, commands: renderCommands, maintenance: renderMaintenance, roles: renderRoles, setup: renderSetup, autorole: renderAutoRole, appearance: renderAppearance, welcome: renderWelcome, content: renderContent, tickets: renderTickets, rules: renderRules, moderation: renderModeration, security: renderSecurity, activity: renderActivity, audit: renderAudit };
  return pages[state.page]();
}

function blankCommandEmbed() {
  return { title: "", description: "", color: selectedGuild()?.appearance?.primaryColor || "#8B5CF6", authorName: "", authorIconUrl: "", thumbnailUrl: "", imageUrl: "", footerText: "", footerIconUrl: "", timestamp: false, fields: [] };
}
function blankCommandReply(content = "") { return { content, ephemeral: false, embed: null }; }
function blankCommand() {
  return {
    name: "", description: "", enabled: true, responseMode: "static",
    response: blankCommandReply("Hello {mention}!"),
    variants: [blankCommandReply("First response"), blankCommandReply("Second response")],
    rules: [], fallback: blankCommandReply("This command is not available here."),
    access: { everyone: true, roleKeys: [], channelIds: [] },
  };
}

function commandStatus(command) {
  if (!command.id) return ["New draft", "local"];
  if (command.syncState === "failed") return ["Needs attention", "failed"];
  if (command.syncState === "pending") return ["Publishing…", "pending"];
  if (!command.published) {
    if (!command.enabled && command.syncState === "synced") return ["Disabled", "disabled"];
    return ["Draft", "local"];
  }
  if (command.syncState === "synced") return ["Published", "synced"];
  return ["Draft changes", "local"];
}
function commandReplyForKey(key) {
  const draft = state.commandDraft;
  if (key === "response") return draft.response;
  if (key === "fallback") return draft.fallback;
  if (key.startsWith("variant:")) return draft.variants[Number(key.split(":")[1])];
  if (key.startsWith("rule:")) return draft.rules[Number(key.split(":")[1])]?.reply;
  return null;
}
function commandChannelSelect(values, dataName) {
  const selectedValues = new Set(values || []);
  const channels = state.data.channels.filter((channel) => channel.type === "text");
  return `<select multiple size="5" ${dataName}>${channels.map((channel) => `<option value="${attr(channel.id)}" ${selectedValues.has(channel.id) ? "selected" : ""}># ${esc(channel.name)}</option>`).join("")}</select>`;
}
function commandRoleChecks(values, dataPrefix) {
  const selectedValues = new Set(values || []), mapped = selectedGuild().roles;
  return `<div class="role-chip-grid">${COMMAND_ROLE_DEFS.map(([key, label]) => {
    const available = Boolean(mapped[key]);
    return `<label class="role-chip ${available ? "" : "is-disabled"}"><input type="checkbox" value="${key}" ${selectedValues.has(key) ? "checked" : ""} ${available ? "" : "disabled"} ${dataPrefix} /><span>${esc(label)}</span>${available ? "" : `<small>Not mapped</small>`}</label>`;
  }).join("")}</div>`;
}
function commandReplyEditor(reply, key, title, removable = "") {
  const embed = reply.embed;
  return `<section class="reply-editor" data-reply-editor="${attr(key)}">
    <div class="reply-editor-head"><div><strong>${esc(title)}</strong><small>Use {user}, {mention}, {server}, {channel}, or {memberCount}.</small></div>${removable}<button type="button" class="toggle ${reply.ephemeral ? "on" : ""}" role="switch" aria-checked="${reply.ephemeral}" data-reply-ephemeral="${attr(key)}"><span></span></button><em>Private reply</em></div>
    ${field("Message", `<textarea rows="4" maxlength="2000" data-reply-field="content" data-reply-key="${attr(key)}" placeholder="What should the bot send?">${esc(reply.content)}</textarea>`, `${reply.content.length} / 2000`)}
    <div class="reply-embed-toggle"><div><strong>Discord embed</strong><small>Add a structured card below the message.</small></div><button type="button" class="toggle ${embed ? "on" : ""}" role="switch" aria-checked="${Boolean(embed)}" data-reply-embed="${attr(key)}"><span></span></button></div>
    ${embed ? `<div class="command-embed-fields">
      <div class="form-grid two">${field("Embed title", `<input maxlength="256" value="${attr(embed.title)}" data-reply-field="embed.title" data-reply-key="${attr(key)}" />`)}${field("Color", `<input type="color" value="${attr(embed.color)}" data-reply-field="embed.color" data-reply-key="${attr(key)}" />`)}</div>
      ${field("Embed description", `<textarea rows="5" maxlength="4096" data-reply-field="embed.description" data-reply-key="${attr(key)}">${esc(embed.description)}</textarea>`)}
      <div class="form-grid two">${field("Author", `<input maxlength="256" value="${attr(embed.authorName)}" data-reply-field="embed.authorName" data-reply-key="${attr(key)}" />`)}${field("Author icon URL", `<input type="url" value="${attr(embed.authorIconUrl)}" data-reply-field="embed.authorIconUrl" data-reply-key="${attr(key)}" placeholder="https://" />`)}</div>
      <div class="form-grid two">${field("Thumbnail URL", `<input type="url" value="${attr(embed.thumbnailUrl)}" data-reply-field="embed.thumbnailUrl" data-reply-key="${attr(key)}" placeholder="https://" />`)}${field("Image URL", `<input type="url" value="${attr(embed.imageUrl)}" data-reply-field="embed.imageUrl" data-reply-key="${attr(key)}" placeholder="https://" />`)}</div>
      <div class="form-grid two">${field("Footer", `<input maxlength="2048" value="${attr(embed.footerText)}" data-reply-field="embed.footerText" data-reply-key="${attr(key)}" />`)}${field("Footer icon URL", `<input type="url" value="${attr(embed.footerIconUrl)}" data-reply-field="embed.footerIconUrl" data-reply-key="${attr(key)}" placeholder="https://" />`)}</div>
      <label class="check-line"><input type="checkbox" ${checked(embed.timestamp)} data-reply-field="embed.timestamp" data-reply-key="${attr(key)}" /><span>Add the current time</span></label>
      <div class="command-fields-head"><div><strong>Embed fields</strong><small>Up to 25 compact information blocks.</small></div><button type="button" class="secondary-button compact" data-add-command-field="${attr(key)}">Add field</button></div>
      <div class="command-field-list">${embed.fields.map((entry, index) => `<div class="command-field-row"><input maxlength="256" value="${attr(entry.name)}" data-command-field-name="${index}" data-reply-key="${attr(key)}" placeholder="Field name" /><textarea rows="2" maxlength="1024" data-command-field-value="${index}" data-reply-key="${attr(key)}" placeholder="Field value">${esc(entry.value)}</textarea><label class="check-line compact"><input type="checkbox" ${checked(entry.inline)} data-command-field-inline="${index}" data-reply-key="${attr(key)}" /><span>Inline</span></label><button type="button" class="icon-button danger" data-remove-command-field="${index}" data-reply-key="${attr(key)}" title="Remove field">×</button></div>`).join("") || `<div class="empty-state compact">No embed fields.</div>`}</div>
    </div>` : ""}
  </section>`;
}
function renderCommands() {
  const draft = state.commandDraft || blankCommand();
  const [statusLabel, statusTone] = commandStatus(draft);
  const query = state.commandSearch.trim().toLowerCase();
  const visible = state.commands.filter((command) => !query || command.name.includes(query) || command.description.toLowerCase().includes(query));
  const activeReply = draft.responseMode === "static" ? draft.response : draft.responseMode === "random" ? draft.variants[0] : draft.fallback;
  const validationSummary = state.commandIssues.length ? `<div class="command-validation" role="alert"><strong>Some fields need attention.</strong><ul>${state.commandIssues.map((issue) => `<li><b>${esc((issue.path || []).join(" → ") || "Command")}</b><span>${esc(issue.message)}</span></li>`).join("")}</ul></div>` : "";
  return `${pageHeader("Command studio", "Custom commands", "Create safe server commands without editing the bot files.")}
  <div class="command-toolbar"><div class="command-search"><span>⌕</span><input id="command-search" value="${attr(state.commandSearch)}" placeholder="Search commands" /></div><button class="secondary-button" id="reconcile-commands">Sync all with Discord</button><button class="primary-button" id="new-command">Create command</button></div>
  <section class="command-studio-layout">
    <aside class="panel command-list-panel">${sectionTitle("Commands", `${state.commands.length} of 50 used`)}<div class="command-list">${visible.length ? visible.map((command) => { const [label, tone] = commandStatus(command); return `<button class="command-list-item ${draft.id === command.id ? "is-active" : ""}" data-select-command="${attr(command.id)}"><span class="command-slash">/</span><div><strong>${esc(command.name)}</strong><small>${esc(command.description)}</small></div><i class="command-state ${tone}">${esc(label)}</i></button>`; }).join("") : `<div class="empty-state"><strong>No commands found</strong><span>Create a command or change the search.</span></div>`}</div></aside>
    <main class="panel command-editor-panel">
      <div class="command-editor-title"><div><span class="command-state ${statusTone}">${esc(statusLabel)}</span><h2>${draft.name ? `/${esc(draft.name)}` : "New command"}</h2><p>${state.commandDirty ? "Unsaved changes" : draft.id ? `Revision ${draft.revision}` : "Not saved yet"}</p></div><button type="button" class="toggle ${draft.enabled ? "on" : ""}" role="switch" aria-checked="${draft.enabled}" id="command-enabled"><span></span></button></div>
      <form id="command-form">
        ${validationSummary}
        <section class="settings-block">${sectionTitle("Details", "How the command appears in Discord.")}
          <div class="form-grid two">${field("Command name", `<div class="command-name-input"><span>/</span><input id="command-name" maxlength="32" pattern="[a-z0-9_-]+" value="${attr(draft.name)}" placeholder="rules" required /></div>`, "Lowercase letters, numbers, hyphens, and underscores.")}${field("Description", `<input id="command-description" maxlength="100" value="${attr(draft.description)}" placeholder="Show the server rules" required />`, `${draft.description.length} / 100`)}</div>
        </section>
        <section class="settings-block">${sectionTitle("Response", "Choose how the bot decides what to send.")}
          ${field("Response type", `<select id="command-response-mode"><option value="static" ${selected(draft.responseMode,"static")}>Message</option><option value="random" ${selected(draft.responseMode,"random")}>Random response</option><option value="rules" ${selected(draft.responseMode,"rules")}>Rule-based response</option></select>`)}
          ${draft.responseMode === "static" ? commandReplyEditor(draft.response, "response", "Command response") : ""}
          ${draft.responseMode === "random" ? `<div class="repeatable-command-list">${draft.variants.map((reply,index)=>commandReplyEditor(reply,`variant:${index}`,`Response ${index+1}`,draft.variants.length>2?`<button type="button" class="icon-button danger" data-remove-variant="${index}" title="Remove response">×</button>`:"" )).join("")}</div><button type="button" class="secondary-button" id="add-command-variant" ${draft.variants.length>=10?"disabled":""}>Add response</button>` : ""}
          ${draft.responseMode === "rules" ? `<div class="repeatable-command-list">${draft.rules.map((rule,index)=>`<section class="command-rule-card"><div class="command-rule-head"><div><strong>Rule ${index+1}</strong><small>Role and channel conditions are combined.</small></div><button type="button" class="icon-button danger" data-remove-rule="${index}">×</button></div><div class="condition-grid"><div><span class="field-label">Allowed roles</span>${commandRoleChecks(rule.roleKeys,`data-rule-role="${index}"`)}</div><div><span class="field-label">Allowed channels</span>${commandChannelSelect(rule.channelIds,`data-rule-channels="${index}"`)}</div></div>${commandReplyEditor(rule.reply,`rule:${index}`,"Rule response")}</section>`).join("") || `<div class="empty-state"><strong>No rules yet</strong><span>Add a rule to choose responses by role or channel.</span></div>`}</div><button type="button" class="secondary-button" id="add-command-rule" ${draft.rules.length>=10?"disabled":""}>Add rule</button>${commandReplyEditor(draft.fallback,"fallback","Fallback response")}` : ""}
        </section>
        <section class="settings-block">${sectionTitle("Access", "Choose who can use the command and where.")}
          <div class="access-mode-line"><div><strong>Everyone</strong><small>Channel restrictions below still apply.</small></div><button type="button" class="toggle ${draft.access.everyone ? "on" : ""}" role="switch" aria-checked="${draft.access.everyone}" id="command-access-everyone"><span></span></button></div>
          <div class="condition-grid"><div><span class="field-label">Server roles</span>${commandRoleChecks(draft.access.roleKeys,"data-command-access-role")}</div><div><span class="field-label">Channels</span>${commandChannelSelect(draft.access.channelIds,"data-command-access-channels")}<small class="field-hint">Leave empty to allow every channel.</small></div></div>
        </section>
        <div class="command-action-bar"><div><span class="command-state ${statusTone}">${esc(statusLabel)}</span>${draft.syncError ? `<small class="command-error">${esc(draft.syncError)}</small>` : `<small>${draft.lastSyncedAt ? `Last synced ${relativeTime(draft.lastSyncedAt)}` : "Save a draft before publishing."}</small>`}</div><div class="command-actions">${draft.id ? `<button type="button" class="secondary-button danger-outline" id="delete-command">Delete</button>` : ""}<button type="submit" class="secondary-button" ${state.commandBusy ? "disabled" : ""}>Save draft</button><button type="button" class="primary-button" id="publish-command" ${state.commandBusy ? "disabled" : ""}>${draft.enabled ? "Publish to Discord" : "Disable in Discord"}</button></div></div>
      </form>
    </main>
    <aside class="panel command-preview-panel">${sectionTitle("Preview", "A close representation of the Discord reply.")}<div id="command-preview">${commandPreview(activeReply,draft)}</div><div class="command-summary"><div><span>Name</span><strong>/${esc(draft.name || "command")}</strong></div><div><span>Visibility</span><strong>${activeReply?.ephemeral ? "Only the user" : "Public"}</strong></div><div><span>Uses</span><strong>${draft.invocationCount || 0}</strong></div><div><span>Discord ID</span><strong>${esc(draft.discordCommandId || "Not published")}</strong></div></div></aside>
  </section>`;
}
function commandPreview(reply, command) {
  if (!reply) return `<div class="empty-state">No response configured.</div>`;
  const mock = { user:"Alex", mention:"@Alex", server:selectedGuild().label, channel:"general", memberCount:"128" };
  const template = (value="") => String(value).replace(/\{([a-zA-Z]+)\}/g, (full,key)=>mock[key] ?? full);
  const embed = reply.embed ? { ...reply.embed, title:template(reply.embed.title), description:template(reply.embed.description), authorName:template(reply.embed.authorName), footerText:template(reply.embed.footerText), fields:reply.embed.fields.map((field)=>({...field,name:template(field.name),value:template(field.value)})) } : null;
  return `<div class="command-invocation"><span>Alex used</span><strong>/${esc(command.name || "command")}</strong></div>${reply.ephemeral ? `<div class="ephemeral-note">Only you can see this · Dismiss message</div>` : ""}${reply.content ? `<div class="command-message-preview">${esc(template(reply.content))}</div>` : ""}${embed ? embedPreview(embed) : ""}`;
}
function commandPayload() {
  const draft = clone(state.commandDraft);
  ["id","guildId","discordCommandId","published","syncState","syncError","revision","invocationCount","createdAt","updatedAt","lastSyncedAt","lastInvokedAt"].forEach((key)=>delete draft[key]);
  return draft;
}

function renderOverview() {
  const data = state.data, guild = selectedGuild();
  const recent = data.audit.slice(0, 6);
  const healthy = data.health.databaseOk && data.health.auditChainOk && data.bot.online;
  const scoreTone = data.metrics.securityScore >= 85 ? "high" : data.metrics.securityScore >= 65 ? "medium" : "low";
  const primaryActivity = data.bot.presence.activities[0] || { type: "Playing", text: "/help" };
  return `${pageHeader("Workspace overview", `Welcome back, ${data.user.username}.`, "Everything important across your server, presented as one operational view.")}
  <section class="overview-hero">
    <article class="overview-command-center">
      <div class="overview-hero-copy"><span class="system-kicker"><i class="${healthy ? "online" : "attention"}"></i>${healthy ? "All systems operational" : "Attention required"}</span><h2>${esc(guild.label)} is <em>${healthy ? "running smoothly" : "waiting for review"}.</em></h2><p>Manage Discord operations, publish content and review security without leaving the control center.</p><div class="hero-actions">${cap("commands.manage") ? `<button class="primary-button" data-page="commands">${icon("command")}Open command studio</button>` : ""}<button class="secondary-button" data-page="security">${icon("shield")}Review security</button></div></div>
      <div class="overview-system-map" aria-label="System status"><div class="system-map-core">${brandMark("large")}<span>Control<br>Center</span></div><div class="system-node node-bot ${data.bot.online ? "ok" : "warn"}">${icon("bot")}<span><b>Discord</b><small>${data.bot.online ? `${data.bot.ping ?? "—"} ms` : "Offline"}</small></span></div><div class="system-node node-db ${data.health.databaseOk ? "ok" : "warn"}">${icon("database")}<span><b>Database</b><small>${data.health.databaseOk ? "Healthy" : "Check required"}</small></span></div><div class="system-node node-audit ${data.health.auditChainOk ? "ok" : "warn"}">${icon("history")}<span><b>Audit chain</b><small>${data.health.auditChainOk ? "Verified" : "Attention"}</small></span></div></div>
    </article>
    <article class="security-orbit-card"><div class="security-orbit ${scoreTone}"><div><strong>${data.metrics.securityScore}</strong><span>/ 100</span></div></div><span class="quiet-label">Security posture</span><h3>${data.metrics.securityScore >= 85 ? "Strong protection" : data.metrics.securityScore >= 65 ? "Good, with room to improve" : "Review recommended"}</h3><p>${data.metrics.openIncidents ? `${data.metrics.openIncidents} open incident${data.metrics.openIncidents === 1 ? "" : "s"} need review.` : "No open security incidents."}</p><button class="text-button" data-page="security">Open security center ${icon("chevron")}</button></article>
  </section>
  <section class="metric-grid">${metric("bot", "Discord connection", data.bot.online ? "Online" : "Offline", data.bot.ping ? `${data.bot.ping} ms websocket latency` : "Waiting for Discord", data.bot.online ? "green" : "danger")}${metric("ticket", "Open tickets", String(data.metrics.openTickets), guild.tickets.enabled ? "Ticket system is active" : "Ticket system is disabled")}${metric("gavel", "Cases today", String(data.metrics.casesToday), `${data.metrics.actionsToday} audited actions today`)}${metric("shield", "Open incidents", String(data.metrics.openIncidents), data.metrics.openIncidents ? "Review recommended" : "Protection is quiet", data.metrics.openIncidents ? "danger" : "green")}</section>
  <section class="overview-grid">
    <article class="panel quick-control-panel">${sectionTitle("Quick controls", "The most common workflows, ready in one click.")}<div class="quick-grid">${quick("commands", "command", "Command studio", `${state.commands.length} custom command${state.commands.length === 1 ? "" : "s"}`, "accent")}${quick("appearance", "palette", "Embed studio", "Design and publish Discord embeds")}${quick("content", "fileText", "Server content", `${guild.serverContent.messages.filter((entry) => entry.enabled).length} managed messages enabled`)}${quick("tickets", "ticket", "Ticket desk", guild.tickets.enabled ? `${data.metrics.openTickets} currently open` : "Ready when enabled")}${quick("activity", "radio", "Bot presence", `${esc(primaryActivity.type)} ${esc(primaryActivity.text)}`)}${cap("settings.setup") ? quick("setup", "wrench", "Server setup", "Scan and apply the approved permission profile") : ""}${cap("settings.cleanup") ? quick("maintenance", "wrench", "Maintenance", "Review archived Discord resources") : ""}</div></article>
    <article class="panel activity-stream-panel">${sectionTitle("Recent activity", "The latest audited events visible to your role.", `<button class="text-button" data-page="audit">View all ${icon("chevron")}</button>`)}<div class="activity-stream">${recent.length ? recent.map((entry, index) => `<div class="activity-stream-item"><span class="activity-marker ${entry.result}">${entry.result === "success" ? icon("check") : icon("alert")}</span><div><strong>${esc(human(entry.action))}</strong><p>${esc(entry.detail || "Configuration event")}</p><small>${esc(entry.actorName)} · ${relativeTime(entry.at)}</small></div>${index === 0 ? `<span class="new-badge">Latest</span>` : ""}</div>`).join("") : `<div class="empty-state"><strong>No activity yet</strong><span>Important changes will appear here.</span></div>`}</div></article>
  </section>
  <section class="presence-strip"><div class="presence-profile"><div class="bot-avatar">L<i class="${esc(data.bot.presence.status)}"></i></div><div><span class="quiet-label">Current Discord presence</span><strong>liy x system <em>APP</em></strong><p>${esc(primaryActivity.type)} ${esc(primaryActivity.text)}</p></div></div><div class="presence-stats"><span><small>Rotation</small><strong>${data.bot.presence.rotationEnabled ? `${data.bot.presence.intervalSeconds}s` : "Fixed"}</strong></span><span><small>Uptime</small><strong>${formatUptime(data.bot.uptimeSeconds || 0)}</strong></span><span><small>Members</small><strong>${data.guilds[0]?.memberCount || 0}</strong></span></div><button class="secondary-button" data-page="activity">Manage presence</button></section>`;
}

function quick(page, iconName, title, detail, tone = "") { return `<button class="quick-action ${tone}" data-page="${page}"><span class="quick-icon">${icon(iconName)}</span><div><strong>${esc(title)}</strong><small>${esc(detail)}</small></div><span class="quick-arrow">${icon("chevron")}</span></button>`; }

function renderMaintenance() {
  const archived = state.archived;
  return `${pageHeader("Operations", "Maintenance", "Run explicit, reviewable maintenance tasks. Nothing here creates roles, channels or permission overwrites.")}
  <section class="maintenance-intro panel"><div class="maintenance-icon">${icon("wrench")}</div><div><span class="quiet-label">Safe by default</span><h2>No automatic structure changes</h2><p>Liy System now works with the roles and channels you select in each feature. Existing Discord structure is never reconciled or rewritten automatically.</p></div><span class="maintenance-badge">Manual control</span></section>
  <section class="panel archived-cleanup-panel">${sectionTitle("Archived resource cleanup", "Owner-only, two-step deletion. Active tickets and the configured ticket archive remain protected.", `<button class="secondary-button" id="scan-archived">${icon("refresh")} ${archived ? "Refresh scan" : "Scan archived"}</button>`)}${archived ? renderArchived(archived) : `<div class="archived-empty"><b>⌫</b><div><strong>Nothing is selected.</strong><span>Run a scan to inspect the exact irreversible deletion set before confirming anything.</span></div></div>`}</section>`;
}

function renderArchived(preview) {
  if (!preview.targetCount) return `<div class="archived-empty safe"><b>✓</b><div><strong>No archived resources found.</strong><span>There is nothing to remove.</span></div></div>`;
  return `<div class="cleanup-summary"><div><strong>${preview.targetCount}</strong><span>Total targets</span></div><div><strong>${preview.categoryCount}</strong><span>Categories</span></div><div><strong>${preview.channelCount}</strong><span>Channels</span></div><div><strong>${preview.protectedActiveTicketIds.length}</strong><span>Tickets protected</span></div><div><strong>${preview.protectedTicketArchiveIds.length}</strong><span>Archive protected</span></div></div><div class="archived-target-list">${preview.targets.map((target) => `<div><span class="resource-icon">${target.kind === "category" ? "▾" : "#"}</span><div><strong>${esc(target.parentName ? `${target.parentName} / ${target.name}` : target.name)}</strong><small>${esc(target.matchedBy)}</small></div><span class="danger-tag">delete</span></div>`).join("")}</div><div class="cleanup-confirmation"><div><label>Type <code>DELETE ARCHIVED</code> to confirm</label><input id="cleanup-confirm" value="${attr(state.cleanupConfirmation)}" /></div><button class="danger-button" id="run-cleanup" ${state.cleanupConfirmation === "DELETE ARCHIVED" ? "" : "disabled"}>Delete reviewed set</button></div>`;
}

function renderRoles() {
  const roles = selectedGuild().roles;
  const legacyKeys = ["admin","headModerator","moderator","trialModerator","ticketSupport","staff","helper","media","premium","hosted","vanity","tag"];
  const booster = state.data.roles.find((role) => role.managedKind === "booster");
  return `${pageHeader("Identity & authority", "Map the roles used by your server.", "The managed Liy System role and Discord Server Booster role are detected automatically.")}
  <section class="panel hierarchy-panel">${sectionTitle("Required Discord order", "liy stays above the managed app role. Every role Liy System manages stays below it.")}<div class="hierarchy-flow">${["liy", "liy system · app", "mods", "devs", "bot", "member", "jailed"].map((name, index, list) => `<span class="${name.includes("app") ? "bot" : name === "jailed" ? "helper" : ""}">${esc(name)}${index < list.length - 1 ? "<b>›</b>" : ""}</span>`).join("")}</div><p class="hierarchy-note">The manual <strong>bot</strong> role is separate from the managed <strong>Liy System</strong> app role. Server Booster is detected but never assigned or removed.</p></section>
  <section class="roles-layout"><form class="panel role-matrix-panel" id="roles-form">${sectionTitle("Role mapping", "Map liy, mods, devs, bot, member and jailed. Every selected role must be unique.")}
    <div class="role-matrix-list">${ROLE_DEFS.map(([key, label, description, required]) => key === "booster"
      ? `<div class="role-mapping-row detected-role"><span class="role-swatch"></span><div><strong>${esc(label)}</strong><small>${esc(description)}</small></div><span class="detected-value">${booster ? `${esc(booster.name)} · detected` : "Not detected yet"}</span><input type="hidden" name="booster" value="${attr(booster?.id || roles.booster || "")}"></div>`
      : `<label class="role-mapping-row"><span class="role-swatch"></span><div><strong>${esc(label)}</strong><small>${esc(description)}</small></div><select name="${key}">${roleOptions(roles[key], key)}</select></label>`).join("")}</div>
    ${legacyKeys.map((key) => `<input type="hidden" name="${key}" value="${attr(roles[key] || "")}">`).join("")}
    <div class="form-actions role-actions"><span class="matrix-state ready">Discord hierarchy is verified when saving.</span><button class="primary-button">Save role access</button></div>
  </form><aside class="panel helper-policy-card"><span class="quiet-label">Access model</span><div class="helper-policy-icon">◆</div><h2>Six roles. No overlap.</h2><p><strong>mods</strong> handles moderation, <strong>devs</strong> handles technical work and <strong>member</strong> opens the community through Auto Role.</p><div class="policy-list"><span>✓ bot is the manual service-bot role</span><span>✓ Liy System is detected as the managed app role</span><span>✓ Server Booster unlocks the boost area</span><span class="denied">× Booster and bot roles never grant dashboard access</span></div></aside></section>`;
}

function renderSetup() {
  const preview = state.setupPreview;
  const scanButton = `<button class="secondary-button" id="scan-setup" ${state.setupBusy ? "disabled" : ""}>${icon("refresh")} ${preview ? "Refresh scan" : "Scan server"}</button>`;
  return `${pageHeader("Server access profile", "Apply the access model without rebuilding your server.", "Liy System updates mapped base-role permissions and channel/category overwrites. It never creates, renames or deletes resources.")}
  <section class="maintenance-intro panel setup-intro"><div class="maintenance-icon">${icon("shield")}</div><div><span class="quiet-label">Access-profile setup</span><h2>Your structure stays yours.</h2><p>The scan recognizes start, liy, dev, hub, boost, ops and jail. It standardizes the mapped role permissions, applies channel access and links Auto Role, logs, alerts and managed content.</p></div><span class="maintenance-badge">Owner only</span></section>
  <section class="panel setup-panel">${sectionTitle("Server setup", "Check role hierarchy, managed identities and every expected resource before applying the access profile.", scanButton)}
    ${preview ? renderSetupPreview(preview) : `<div class="archived-empty"><b>◇</b><div><strong>No scan yet.</strong><span>Scan the server to review which mapped roles and existing resources will receive the access profile.</span></div></div>`}
  </section>`;
}

function renderSetupPreview(preview) {
  const readyRoles = preview.roles.filter((entry) => entry.state === "ready").length;
  const blockerCount = preview.roles.filter((entry) => entry.key !== "booster" && entry.state !== "ready").length + (preview.blockingBotPermissions?.length || 0);
  const roleRows = preview.roles.map((entry) => `<div class="setup-role-row"><span class="setup-state ${entry.state}">${entry.state === "ready" ? "✓" : "!"}</span><div><strong>${esc(entry.label)}</strong><small>${esc(entry.name || entry.note || "Not found")}</small></div><span class="status-pill ${entry.state === "ready" ? "green" : "orange"}">${esc(entry.source === "discord-managed" ? "detected" : entry.state)}</span></div>`).join("");
  const resources = preview.resources.map((entry) => `<div><span class="resource-icon">${entry.kind === "category" ? "▾" : entry.kind === "voice" ? "◉" : "#"}</span><div><strong>${esc(entry.parentKey ? `${entry.parentKey} / ${entry.actualName || entry.expectedName}` : entry.actualName || entry.expectedName)}</strong><small>${esc(entry.kind)} · ${esc(entry.state)}</small></div><span class="${entry.state === "ready" ? "ready-tag" : "danger-tag"}">${entry.state === "ready" ? "ready" : "skip"}</span></div>`).join("");
  return `<div class="cleanup-summary setup-summary"><div><strong>${preview.readyResources}</strong><span>Resources ready</span></div><div><strong>${preview.missingResources}</strong><span>Skipped</span></div><div><strong>${readyRoles}/${preview.roles.length}</strong><span>Roles ready</span></div><div><strong>${preview.missingBotPermissions.length}</strong><span>Bot permissions missing</span></div></div>
    <div class="setup-grid"><div><div class="section-title compact"><div><h3>Roles & hierarchy</h3><p>Both bot roles are checked separately.</p></div></div><div class="setup-role-list">${roleRows}</div></div><div><div class="section-title compact"><div><h3>Recognized structure</h3><p>Missing items are skipped, never created.</p></div></div><div class="archived-target-list setup-resource-list">${resources}</div></div></div>
    ${preview.missingBotPermissions.length ? `<div class="inline-warning"><strong>Managed app permissions still need review</strong><span>Liy System can standardize mapped manual roles, but Discord protects the bot's managed app role: ${esc(preview.missingBotPermissions.join(", "))}.${preview.blockingBotPermissions?.length ? ` Setup is blocked until ${esc(preview.blockingBotPermissions.join(" and "))} are enabled.` : " Permission setup can still run, but related commands stay unavailable."}</span></div>` : `<div class="inline-success">✓ The managed Liy System app role already has every recommended server permission.</div>`}
    <div class="setup-warnings">${preview.warnings.map((warning) => `<span>${icon("info")}${esc(warning)}</span>`).join("")}</div>
    <div class="cleanup-confirmation"><div><label>Type <code>APPLY PERMISSIONS</code> to confirm</label><input id="setup-confirm" value="${attr(state.setupConfirmation)}" ${preview.canApply ? "" : "disabled"} /></div><button class="primary-button" id="apply-setup" ${preview.canApply && state.setupConfirmation === "APPLY PERMISSIONS" && !state.setupBusy ? "" : "disabled"}>${state.setupBusy ? "Applying…" : `Apply to ${preview.readyResources} resources`}</button></div>
    ${blockerCount ? `<p class="hierarchy-note danger-note">${blockerCount} blocking issue${blockerCount === 1 ? "" : "s"} must be fixed before setup can run.</p>` : ""}`;
}

function renderAutoRole() {
  const settings = selectedGuild().autoRole;
  const protectedIds = new Set(Object.entries(selectedGuild().roles).filter(([key, id]) => key !== "member" && id).map(([, id]) => id));
  const eligible = state.data.roles.filter((role) => !role.managed && role.belowBot && !protectedIds.has(role.id));
  return `${pageHeader("Member onboarding", "One safe role, automatically.", "New human members receive one basic community role only after the security join check passes.")}<section class="editor-layout narrow-editor"><form class="panel editor-panel" id="autorole-form"><div class="setting-row"><div><strong>Automatic member role</strong><span>Bots, quarantined accounts and elevated roles are always rejected.</span></div>${toggle("autorole-enabled", settings.enabled, "Enable auto role")}</div>${field("Role to assign", `<select name="roleId"><option value="">Select a basic member role</option>${eligible.map((role) => `<option value="${attr(role.id)}" ${selected(settings.roleId, role.id)}>${esc(role.name)}</option>`).join("")}</select>`, "The role must stay below liy x system and cannot have moderation permissions.")}${field("Delay after joining (seconds)", `<input type="number" name="delaySeconds" min="0" max="300" value="${settings.delaySeconds}" />`)}<input type="hidden" name="enabled" value="${settings.enabled}"><div class="inline-success">✓ The member and role are re-fetched immediately before assignment.</div><div class="form-actions"><button class="primary-button">Save Auto Role</button></div></form><aside class="preview-panel autorole-preview"><span class="quiet-label">Assignment guardrails</span><div class="guardrail-list"><span>✓ Human account</span><span>✓ Security check passed</span><span>✓ Role below the bot</span><span>✓ No management permissions</span><span>✓ Not mapped as staff or Jailed</span></div></aside></section>`;
}

function renderAppearance() {
  const a = selectedGuild().appearance, e = state.embed;
  const templates = state.embedTemplates || [];
  const history = state.embedHistory || [];
  const editing = selectedEmbedRecord();
  return `${pageHeader("Visual system", "Every surface, one identity.", "Set global design defaults and build production-ready Discord embeds with a full live preview.")}
  ${cap("settings.appearance") ? `<form class="panel appearance-panel" id="appearance-form">${sectionTitle("Global appearance", "These values style the dashboard, logs and content embeds.")}<div class="field-grid">${field("Dashboard name", `<input name="dashboardName" maxlength="40" value="${attr(a.dashboardName)}" />`)}${field("Default embed author", `<input name="embedAuthor" maxlength="256" value="${attr(a.embedAuthor)}" />`)}</div>${field("Default author icon URL", `<input name="embedAuthorIconUrl" type="url" value="${attr(a.embedAuthorIconUrl)}" placeholder="https://…" />`)}<div class="field-grid">${field("Default footer", `<input name="embedFooter" maxlength="2048" value="${attr(a.embedFooter)}" />`)}${field("Footer icon URL", `<input name="embedFooterIconUrl" type="url" value="${attr(a.embedFooterIconUrl)}" placeholder="https://…" />`)}</div><div class="theme-color-grid">${[["primaryColor","Primary"],["successColor","Success"],["warningColor","Warning"],["dangerColor","Danger"],["neutralColor","Neutral"]].map(([key,label]) => field(`${label} color`, `<div class="color-control"><input type="color" data-color-sync="${key}" value="${attr(a[key])}" /><input name="${key}" data-color-text="${key}" value="${attr(a[key])}" pattern="#[0-9A-Fa-f]{6}" /></div>`)).join("")}</div><div class="form-actions"><button class="primary-button">Save appearance</button></div></form>` : ""}
  ${cap("embeds.manage") ? `<section class="embed-studio-layout"><form class="panel editor-panel embed-studio" id="embed-form">${sectionTitle("Embed Studio", "Compose, save, publish and manage complete Discord embeds. Mass mentions are blocked and external URLs must use HTTPS.")}<div class="embed-library-bar"><div class="template-controls"><select id="embed-template-select"><option value="">Select saved template</option>${templates.map((template) => `<option value="${attr(template.name)}" ${selected(state.selectedEmbedTemplate, template.name)}>${esc(template.name)}</option>`).join("")}</select><button type="button" class="secondary-button" id="load-embed-template" ${templates.length ? "" : "disabled"}>Load</button><input id="embed-template-name" maxlength="40" placeholder="Template name" value="${attr(state.selectedEmbedTemplate)}" /><button type="button" class="secondary-button" id="save-embed-template">Save template</button><button type="button" class="icon-button" id="delete-embed-template" title="Delete selected template" ${state.selectedEmbedTemplate ? "" : "disabled"}>×</button></div><div class="draft-status"><span>●</span> Draft autosaved in this browser</div></div>${editing ? `<div class="managed-message-banner"><div><strong>Editing a live Discord message</strong><span>#${esc(channelName(editing.channelId))} · ${esc(editing.messageId)}</span></div><button type="button" class="secondary-button" id="clear-embed-selection">Stop editing</button></div>` : ""}${field("Destination channel", `<select name="channelId" ${editing ? "disabled" : ""}>${channelOptions(e.channelId)}</select>`, editing ? "Stop editing before moving this message to another channel." : "Choose where the bot should publish this message.")}${editing ? `<input type="hidden" name="channelId" value="${attr(e.channelId)}">` : ""}${field("Message content", `<textarea name="content" rows="2" maxlength="2000">${esc(e.content)}</textarea>`)}<div class="field-grid">${field("Embed title", `<input name="title" maxlength="256" value="${attr(e.title)}" />`)}${field("Title URL", `<input name="url" type="url" value="${attr(e.url)}" placeholder="https://…" />`)}</div>${field("Description", `<textarea name="description" rows="6" maxlength="4096">${esc(e.description)}</textarea>`)}${field("Embed color", `<div class="color-control"><input type="color" id="embed-color-picker" value="${attr(e.color)}" /><input name="color" id="embed-color-text" value="${attr(e.color)}" pattern="#[0-9A-Fa-f]{6}" /></div>`)}<div class="editor-divider"><span>Author</span></div><div class="field-grid three">${field("Name", `<input name="authorName" value="${attr(e.authorName)}" />`)}${field("Author URL", `<input name="authorUrl" type="url" value="${attr(e.authorUrl)}" />`)}${field("Icon URL", `<input name="authorIconUrl" type="url" value="${attr(e.authorIconUrl)}" />`)}</div><div class="editor-divider"><span>Media</span></div><div class="field-grid">${field("Thumbnail URL", `<input name="thumbnailUrl" type="url" value="${attr(e.thumbnailUrl)}" />`)}${field("Large image URL", `<input name="imageUrl" type="url" value="${attr(e.imageUrl)}" />`)}</div><div class="editor-divider"><span>Fields · ${e.fields.length}/25</span></div><div class="repeatable-list" id="embed-fields">${e.fields.map((entry, index) => `<div class="repeatable-row field-row"><input data-field-name="${index}" value="${attr(entry.name)}" placeholder="Field name" /><textarea data-field-value="${index}" rows="2" placeholder="Field value">${esc(entry.value)}</textarea><button type="button" class="inline-toggle ${entry.inline ? "on" : ""}" data-field-inline="${index}">Inline</button><button type="button" class="icon-button" data-remove-field="${index}">×</button></div>`).join("")}</div><button type="button" class="secondary-button" id="add-embed-field" ${e.fields.length >= 25 ? "disabled" : ""}>Add field</button><div class="editor-divider"><span>Link buttons · ${e.buttons.length}/5</span></div><div class="repeatable-list">${e.buttons.map((button, index) => `<div class="repeatable-row button-row"><input data-button-label="${index}" value="${attr(button.label)}" placeholder="Button label" /><input data-button-url="${index}" type="url" value="${attr(button.url)}" placeholder="https://…" /><input data-button-emoji="${index}" value="${attr(button.emoji)}" placeholder="Emoji" /><button type="button" class="icon-button" data-remove-button="${index}">×</button></div>`).join("")}</div><button type="button" class="secondary-button" id="add-embed-button" ${e.buttons.length >= 5 ? "disabled" : ""}>Add link button</button><div class="editor-divider"><span>Footer</span></div><div class="field-grid">${field("Footer text", `<input name="footerText" value="${attr(e.footerText)}" />`)}${field("Footer icon URL", `<input name="footerIconUrl" type="url" value="${attr(e.footerIconUrl)}" />`)}</div><label class="check-setting"><input type="checkbox" name="timestamp" ${checked(e.timestamp)}> Include current timestamp</label><div class="form-actions"><button type="button" class="secondary-button" id="new-embed-draft">New draft</button><button type="button" class="secondary-button" id="publish-new-embed">Publish as new</button><button class="primary-button">${editing ? "Update selected message" : "Publish embed"}</button></div></form><aside class="preview-panel embed-preview-panel"><span class="quiet-label">Live Discord preview</span><div class="embed-live-output">${embedPreview(e, a.dashboardName)}</div><div class="preview-note">✓ Mention parsing is disabled; URLs are HTTPS-only.</div><div class="managed-embed-history"><div class="history-heading"><strong>Recent dashboard messages</strong><span>${history.length} stored locally</span></div>${history.length ? history.slice(0, 8).map((entry) => `<article class="managed-embed-row ${entry.messageId === state.selectedEmbedMessageId ? "is-active" : ""}"><div><strong>${esc(entry.payload.title || "Untitled embed")}</strong><span>#${esc(channelName(entry.channelId))} · ${esc(entry.messageId)}</span></div><button type="button" class="small-button" data-edit-embed="${attr(entry.messageId)}">Edit</button><button type="button" class="icon-button danger" data-delete-embed="${attr(entry.messageId)}" title="Delete from Discord">×</button></article>`).join("") : `<div class="empty-state compact">Published embeds from this browser appear here.</div>`}</div></aside></section>` : ""}`;
}

function renderWelcome() {
  const w = selectedGuild().welcome;
  return `${pageHeader("Member experience", "Welcome, then disappear.", "Send a compact greeting when someone joins. The greeting deletes itself after five seconds to keep the channel clean.")}<section class="editor-layout"><form class="panel editor-panel" id="welcome-form"><div class="setting-row"><div><strong>Welcome message</strong><span>Separate from the permanent welcome card managed under Server content.</span></div>${toggle("welcome-enabled", w.enabled, "Enable welcome message")}</div><input type="hidden" name="enabled" value="${w.enabled}">${field("Destination channel", `<select name="channelId">${channelOptions(w.channelId)}</select>`)}${field("Message style", `<select name="style"><option value="text" ${selected(w.style,"text")}>Minimal text</option><option value="embed" ${selected(w.style,"embed")}>Custom embed</option></select>`)}${field("Text message", `<input name="message" maxlength="160" value="${attr(w.message)}" />`, "Variables: {mention}, {user}, {server}, {memberCount}")}<div class="field-grid">${field("Embed title", `<input name="embedTitle" value="${attr(w.embedTitle)}" />`)}${field("Accent color", `<input name="embedColor" value="${attr(w.embedColor)}" pattern="#[0-9A-Fa-f]{6}" />`)}</div>${field("Embed description", `<textarea name="embedDescription" rows="4">${esc(w.embedDescription)}</textarea>`)}<div class="field-grid">${field("Thumbnail URL", `<input name="thumbnailUrl" type="url" value="${attr(w.thumbnailUrl)}" />`)}${field("Image URL", `<input name="imageUrl" type="url" value="${attr(w.imageUrl)}" />`)}</div>${field("Footer", `<input name="footerText" value="${attr(w.footerText)}" />`)}<div class="fixed-setting"><div class="fixed-icon">◷</div><div><strong>Delete after 5 seconds</strong><span>Fixed by design.</span></div><span class="locked-value">5 seconds</span></div><div class="form-actions"><button type="button" class="secondary-button" id="test-welcome">Send test</button><button class="primary-button">Save welcome</button></div></form><aside class="preview-panel welcome-preview"><span class="quiet-label">Discord preview</span><div class="welcome-live-output">${w.style === "embed" ? embedPreview({ title: w.embedTitle, description: w.embedDescription, color: w.embedColor, footerText: w.footerText }, "liy x system") : `<div class="discord-stage"><div class="discord-channel"><span>#</span> ${esc(channelName(w.channelId))}</div><div class="discord-message"><div class="bot-avatar small">L</div><div><strong>liy x system <em>APP</em></strong><p>${esc(w.message.replaceAll("{mention}", "@new-member"))}</p></div></div></div>`}</div><div class="preview-note">◷ This greeting removes itself after five seconds.</div></aside></section>`;
}

function renderContent() {
  const form = state.content;
  const message = form.messages.find((entry) => entry.key === state.selectedContent) || form.messages[0];
  const meta = CONTENT_META[message.key];
  return `${pageHeader("Channel experience", "Important messages, managed properly.", "Only channels that benefit from a permanent introduction are included. Publishing updates the same Discord messages instead of creating duplicates.")}<section class="panel content-command-bar"><div class="content-command-copy"><strong>Managed publishing</strong><span>Save drafts here, then publish selected or enabled messages explicitly. Existing Discord messages are updated in place.</span></div><div class="form-actions"><button class="secondary-button" id="save-content-all">Save all</button><button class="primary-button" id="publish-content-all">Publish all enabled</button></div></section><section class="content-studio-layout"><aside class="panel content-template-panel">${sectionTitle("Managed messages", "Chats, logs, testing, jail and private staff channels are intentionally excluded.")}<div class="content-template-list">${form.messages.map((entry) => `<button type="button" class="${entry.key === message.key ? "is-active" : ""}" data-content-key="${entry.key}"><span><strong>${esc(CONTENT_META[entry.key][0])}</strong><small>${esc(CONTENT_META[entry.key][1])}</small></span><i class="${entry.enabled ? "enabled" : ""}">${entry.messageId ? "Live" : entry.enabled ? "Ready" : "Off"}</i></button>`).join("")}</div></aside><form class="panel editor-panel content-editor" id="content-form">${sectionTitle(meta[0], meta[2])}<div class="setting-row"><div><strong>Managed message</strong><span>Disabling keeps the draft but excludes it from Publish all.</span></div>${toggle("content-enabled", message.enabled, "Enable message")}</div><input type="hidden" name="enabled" value="${message.enabled}">${field("Destination channel", `<select name="channelId">${channelOptions(message.channelId)}</select>`)}<div class="field-grid">${field("Embed title", `<input name="title" value="${attr(message.title)}" />`)}${field("Accent color", `<input name="color" value="${attr(message.color)}" pattern="#[0-9A-Fa-f]{6}" />`)}</div>${field("Description", `<textarea name="description" rows="10">${esc(message.description)}</textarea>`)}<div class="field-grid">${field("Thumbnail URL", `<input name="thumbnailUrl" type="url" value="${attr(message.thumbnailUrl)}" />`)}${field("Large image URL", `<input name="imageUrl" type="url" value="${attr(message.imageUrl)}" />`)}</div>${field("Footer", `<input name="footerText" value="${attr(message.footerText)}" />`)}<label class="check-setting"><input type="checkbox" name="timestamp" ${checked(message.timestamp)}> Include current timestamp</label><div class="form-actions"><button type="button" class="secondary-button" id="publish-content-one" ${message.enabled ? "" : "disabled"}>${message.messageId ? "Save & update message" : "Save & publish message"}</button><button class="primary-button">Save content</button></div></form><aside class="preview-panel content-preview"><span class="quiet-label">Live Discord preview</span><div class="content-live-output"><div class="discord-channel"><span>#</span> ${esc(channelName(message.channelId) || meta[1])}</div>${embedPreview(message)}</div><div class="preview-note">✓ The same Discord message is updated on every publish.</div></aside></section>`;
}

function renderTickets() {
  const t = selectedGuild().tickets;
  const categories = state.data.channels.filter((channel) => channel.type === "category");
  const categoryOptions = (value) => `<option value="">Select a category</option>${categories.map((channel) => `<option value="${attr(channel.id)}" ${selected(value, channel.id)}>▾ ${esc(channel.name)}</option>`).join("")}`;
  const canConfigure = cap("tickets.configure");
  return `${pageHeader("Private support", "Tickets are ready when you need them.", "The system stays disabled until you configure it. Nothing is removed, so you can enable support later without rebuilding the bot.")} ${canConfigure ? `<form class="panel ticket-settings" id="tickets-form"><div class="setting-row"><div><strong>Ticket system</strong><span>One active private ticket per member, with verified transcripts and dashboard controls.</span></div>${toggle("tickets-enabled", t.enabled, "Enable tickets")}</div><input type="hidden" name="enabled" value="${t.enabled}"><div class="field-grid">${field("Panel channel", `<select name="panelChannelId">${channelOptions(t.panelChannelId)}</select>`)}${field("Transcript channel", `<select name="logChannelId">${channelOptions(t.logChannelId)}</select>`)}</div><div class="field-grid three">${field("Support category", `<select name="categoryId">${categoryOptions(t.categoryId)}</select>`)}${field("Report category", `<select name="reportProfileCategoryId">${categoryOptions(t.reportProfileCategoryId)}</select>`)}${field("Archive category", `<select name="archiveCategoryId">${categoryOptions(t.archiveCategoryId)}</select>`)}</div><div class="field-grid">${field("Panel title", `<input name="panelTitle" value="${attr(t.panelTitle)}" />`)}${field("Panel accent", `<input name="panelAccent" value="${attr(t.panelAccent)}" pattern="#[0-9A-Fa-f]{6}" />`)}</div>${field("Panel description", `<textarea name="panelDescription" rows="3">${esc(t.panelDescription)}</textarea>`)}<div class="field-grid">${field("Panel author", `<input name="panelAuthor" value="${attr(t.panelAuthor)}" />`)}${field("Footer", `<input name="footerText" value="${attr(t.footerText)}" />`)}</div><div class="field-grid">${field("Privacy title", `<input name="privacyTitle" value="${attr(t.privacyTitle)}" />`)}${field("Privacy description", `<input name="privacyDescription" value="${attr(t.privacyDescription)}" />`)}</div><div class="field-grid three">${field("Menu label", `<input name="buttonLabel" value="${attr(t.buttonLabel)}" />`)}${field("Menu emoji", `<input name="buttonEmoji" value="${attr(t.buttonEmoji)}" />`)}${field("Button style", `<select name="buttonStyle"><option ${selected(t.buttonStyle,"primary")}>primary</option><option ${selected(t.buttonStyle,"secondary")}>secondary</option><option ${selected(t.buttonStyle,"success")}>success</option><option ${selected(t.buttonStyle,"danger")}>danger</option></select>`)}</div><div class="field-grid">${field("Opening title", `<input name="openingTitle" value="${attr(t.openingTitle)}" />`)}${field("Opening description", `<input name="openingDescription" value="${attr(t.openingDescription)}" />`)}</div><div class="route-editor-grid"><div>${field("Support label", `<input name="supportLabel" value="${attr(t.supportLabel)}" />`)}${field("Support description", `<input name="supportDescription" value="${attr(t.supportDescription)}" />`)}${field("Support emoji", `<input name="supportEmoji" value="${attr(t.supportEmoji)}" />`)}</div><div>${field("Report label", `<input name="reportLabel" value="${attr(t.reportLabel)}" />`)}${field("Report description", `<input name="reportDescription" value="${attr(t.reportDescription)}" />`)}${field("Report emoji", `<input name="reportEmoji" value="${attr(t.reportEmoji)}" />`)}</div></div><label class="check-setting"><input type="checkbox" name="pingStaff" ${checked(t.pingStaff)}> Ping mapped support roles when a ticket opens</label><div class="form-actions"><button type="button" class="secondary-button" id="deploy-ticket-panel" ${t.enabled ? "" : "disabled"}>${t.panelMessageId ? "Save & update panel" : "Save & deploy panel"}</button><button class="primary-button">Save ticket settings</button></div></form>` : ""}<section class="panel ticket-list-panel">${sectionTitle("Recent tickets", "Open and recently completed private requests.")}<div class="ticket-list">${state.data.tickets.length ? state.data.tickets.map((ticket) => `<article class="ticket-row"><span class="ticket-status ${ticket.status}">${esc(ticket.status)}</span><div><strong>${esc(ticket.creatorName)}</strong><small>${esc(ticket.id)}</small></div><time>${relativeTime(ticket.createdAt)}</time>${ticket.status === "open" && cap("tickets.close") ? `<button class="small-button" data-close-ticket="${attr(ticket.id)}">Close</button>` : ""}</article>`).join("") : `<div class="empty-state">No tickets recorded yet.</div>`}</div></section>`;
}

function renderRules() {
  const r = selectedGuild().rulesPanel;
  return `${pageHeader("Community standards", "Short rules. Clear expectations.", "The bot owns one official English rules embed and updates the existing Discord message whenever you publish again.")}<section class="editor-layout rules-layout"><form class="panel editor-panel" id="rules-form"><div class="setting-row"><div><strong>Official rules embed</strong><span>Saved as a draft until you publish it explicitly.</span></div>${toggle("rules-enabled", r.enabled, "Enable rules")}</div><input type="hidden" name="enabled" value="${r.enabled}">${field("Rules channel", `<select name="channelId">${channelOptions(r.channelId)}</select>`)}<div class="field-grid">${field("Rules title", `<input name="rulesTitle" value="${attr(r.rulesTitle)}" />`)}${field("Accent color", `<input name="rulesColor" value="${attr(r.rulesColor)}" pattern="#[0-9A-Fa-f]{6}" />`)}</div>${field("Rules text", `<textarea name="rulesDescription" rows="15">${esc(r.rulesDescription)}</textarea>`, "Keep it concise. Discord Terms and Community Guidelines still apply.")}<div class="field-grid">${field("Thumbnail URL", `<input name="rulesThumbnailUrl" type="url" value="${attr(r.rulesThumbnailUrl)}" />`)}${field("Large image URL", `<input name="rulesImageUrl" type="url" value="${attr(r.rulesImageUrl)}" />`)}</div>${field("Footer", `<input name="rulesFooter" value="${attr(r.rulesFooter)}" />`)}<details class="advanced-details"><summary>Legacy compatibility fields</summary><div class="field-grid">${field("Panel title", `<input name="panelTitle" value="${attr(r.panelTitle)}" />`)}${field("Panel color", `<input name="panelColor" value="${attr(r.panelColor)}" />`)}</div>${field("Panel description", `<textarea name="panelDescription" rows="3">${esc(r.panelDescription)}</textarea>`)}<input type="hidden" name="panelImageUrl" value="${attr(r.panelImageUrl)}"><input type="hidden" name="buttonLabel" value="${attr(r.buttonLabel)}"><input type="hidden" name="buttonEmoji" value="${attr(r.buttonEmoji)}"><input type="hidden" name="buttonStyle" value="${attr(r.buttonStyle)}"></details><div class="form-actions"><button type="button" class="secondary-button" id="deploy-rules" ${r.enabled ? "" : "disabled"}>${r.panelMessageId ? "Save & update rules" : "Save & publish rules"}</button><button class="primary-button">Save rules</button></div></form><aside class="preview-panel rules-preview"><span class="quiet-label">Live Discord preview</span><div class="rules-live-output"><div class="discord-channel"><span>#</span> ${esc(channelName(r.channelId))}</div>${embedPreview({ title:r.rulesTitle,description:r.rulesDescription,color:r.rulesColor,footerText:r.rulesFooter,imageUrl:r.rulesImageUrl })}</div><div class="preview-note">✓ Publishing edits the existing rules message.</div></aside></section>`;
}

function renderModeration() {
  const l = selectedGuild().logging;
  return `${pageHeader("Operations", "Moderation with a complete record.", "Route every important action to the right log channel and review recent moderation cases.")}<section class="moderation-layout">${cap("logs.configure") ? `<form class="panel editor-panel" id="logging-form">${sectionTitle("Log routing", "Use separate channels for moderation and protection while keeping general events together.")}<div class="field-grid">${field("General log", `<select name="channelId">${channelOptions(l.channelId)}</select>`)}${field("Moderation log", `<select name="moderationChannelId">${channelOptions(l.moderationChannelId)}</select>`)}</div><div class="field-grid">${field("Join log", `<select name="joinChannelId">${channelOptions(l.joinChannelId)}</select>`)}${field("Leave log", `<select name="leaveChannelId">${channelOptions(l.leaveChannelId)}</select>`)}</div><div class="field-grid">${field("Ticket log", `<select name="ticketChannelId">${channelOptions(l.ticketChannelId)}</select>`)}${field("Anti-nuke log", `<select name="antiNukeChannelId">${channelOptions(l.antiNukeChannelId)}</select>`)}</div><div class="field-grid">${field("Anti-raid log", `<select name="antiRaidChannelId">${channelOptions(l.antiRaidChannelId)}</select>`)}${field("Jail log", `<select name="jailChannelId">${channelOptions(l.jailChannelId)}</select>`)}</div><div class="safety-list"><label class="check-setting"><input type="checkbox" name="memberEvents" ${checked(l.memberEvents)}> Member events</label><label class="check-setting"><input type="checkbox" name="moderationEvents" ${checked(l.moderationEvents)}> Moderation events</label><label class="check-setting"><input type="checkbox" name="ticketEvents" ${checked(l.ticketEvents)}> Ticket events</label><label class="check-setting"><input type="checkbox" name="securityEvents" ${checked(l.securityEvents)}> Security events</label></div><div class="form-actions"><button class="primary-button">Save log routing</button></div></form>` : ""}<aside class="panel case-panel">${sectionTitle("Recent moderation cases", "Commands create numbered, auditable records.")}<div class="case-list">${state.data.moderationCases.length ? state.data.moderationCases.slice(0,20).map((entry) => `<article class="case-row"><span class="case-number">#${entry.caseNumber}</span><div><strong>${esc(human(entry.action))}${entry.targetName ? ` · ${esc(entry.targetName)}` : ""}</strong><small>${esc(entry.reason)}</small></div><span>${esc(entry.moderatorName)}</span><time>${relativeTime(entry.createdAt)}</time></article>`).join("") : `<div class="empty-state">No moderation cases yet.</div>`}</div></aside></section>`;
}

function renderSecurity() {
  const s = selectedGuild().security;
  return `${pageHeader("Protection", "Automatic, measured, reviewable.", "Anti-spam, anti-raid and dangerous-file protection act conservatively and leave an exact incident record.")}<section class="security-grid">${cap("settings.security") ? `<form class="panel editor-panel" id="security-form"><div class="setting-row"><div><strong>Security engine</strong><span>Disable only during controlled testing.</span></div>${toggle("security-enabled", s.enabled, "Enable security")}</div><input type="hidden" name="enabled" value="${s.enabled}">${field("Alert channel", `<select name="alertChannelId">${channelOptions(s.alertChannelId)}</select>`)}<div class="setting-row"><div><strong>Anti-spam</strong><span>Message bursts, repeated text and mass mentions.</span></div>${toggle("antispam-enabled", s.antiSpamEnabled, "Enable anti-spam")}</div><input type="hidden" name="antiSpamEnabled" value="${s.antiSpamEnabled}"><div class="field-grid three">${field("Messages", `<input type="number" name="spamMessageLimit" min="3" max="20" value="${s.spamMessageLimit}" />`)}${field("Window seconds", `<input type="number" name="spamWindowSeconds" min="3" max="60" value="${s.spamWindowSeconds}" />`)}${field("Repeated limit", `<input type="number" name="repeatedMessageLimit" min="2" max="10" value="${s.repeatedMessageLimit}" />`)}</div><div class="field-grid">${field("Mention limit", `<input type="number" name="mentionLimit" min="3" max="30" value="${s.mentionLimit}" />`)}${field("Timeout minutes", `<input type="number" name="timeoutMinutes" min="1" max="1440" value="${s.timeoutMinutes}" />`)}</div><div class="setting-row"><div><strong>Anti-raid</strong><span>Join bursts and very new accounts.</span></div>${toggle("antiraid-enabled", s.antiRaidEnabled, "Enable anti-raid")}</div><input type="hidden" name="antiRaidEnabled" value="${s.antiRaidEnabled}"><div class="field-grid three">${field("Join limit", `<input type="number" name="raidJoinLimit" min="3" max="50" value="${s.raidJoinLimit}" />`)}${field("Window seconds", `<input type="number" name="raidWindowSeconds" min="5" max="120" value="${s.raidWindowSeconds}" />`)}${field("Minimum age hours", `<input type="number" name="minimumAccountAgeHours" min="0" max="8760" value="${s.minimumAccountAgeHours}" />`)}</div>${field("Quarantine minutes", `<input type="number" name="quarantineMinutes" min="1" max="1440" value="${s.quarantineMinutes}" />`)}<label class="check-setting"><input type="checkbox" name="dangerousFiles" ${checked(s.dangerousFiles)}> Block dangerous file extensions</label><label class="check-setting"><input type="checkbox" name="blockServerInvites" ${checked(s.blockServerInvites)}> Block unsolicited Discord server invites</label><div class="form-actions"><button class="primary-button">Save security settings</button></div></form>` : ""}<aside class="panel incident-panel">${sectionTitle("Open incidents", "Automatic actions with an exact reason and result.")}<div class="incident-list">${state.data.incidents.filter((entry) => entry.status === "open").length ? state.data.incidents.filter((entry) => entry.status === "open").slice(0,20).map((entry) => `<article class="incident-card ${entry.severity}"><div><span class="severity-badge">${esc(entry.severity)}</span><time>${relativeTime(entry.createdAt)}</time></div><strong>${esc(human(entry.type))}</strong><p>${esc(entry.detail)}</p><small>${esc(entry.actionTaken)}</small>${cap("incidents.resolve") ? `<button class="small-button" data-resolve-incident="${attr(entry.id)}">Mark resolved</button>` : ""}</article>`).join("") : `<div class="empty-state">Everything is quiet.</div>`}</div></aside></section>`;
}

function renderActivity() {
  const p = state.presence;
  const current = p.activities[state.previewActivity % p.activities.length] || p.activities[0];
  return `${pageHeader("Bot identity", "A polished presence, controlled here.", "Manage Discord status and a rotating list of activities. Changes apply immediately and survive every restart.")}<section class="activity-studio-layout"><form class="panel editor-panel activity-editor" id="presence-form"><div class="field-grid">${field("Discord status", `<select name="status"><option value="online" ${selected(p.status,"online")}>Online</option><option value="idle" ${selected(p.status,"idle")}>Idle</option><option value="dnd" ${selected(p.status,"dnd")}>Do not disturb</option><option value="invisible" ${selected(p.status,"invisible")}>Invisible</option></select>`)}${field("Rotation interval (seconds)", `<input type="number" name="intervalSeconds" min="15" max="86400" value="${p.intervalSeconds}" />`)}</div><div class="setting-row"><div><strong>Rotate activities</strong><span>When disabled, the first activity remains active.</span></div>${toggle("presence-rotation", p.rotationEnabled, "Enable activity rotation")}</div><input type="hidden" name="rotationEnabled" value="${p.rotationEnabled}"><div class="editor-divider"><span>Activities · ${p.activities.length}/12</span></div><div class="activity-list-editor">${p.activities.map((activity,index) => `<div class="activity-edit-row ${activity.type === "Streaming" ? "streaming" : ""}"><span class="activity-number">${String(index+1).padStart(2,"0")}</span><select data-activity-type="${index}"><option ${selected(activity.type,"Playing")}>Playing</option><option ${selected(activity.type,"Watching")}>Watching</option><option ${selected(activity.type,"Listening")}>Listening</option><option ${selected(activity.type,"Competing")}>Competing</option><option ${selected(activity.type,"Streaming")}>Streaming</option></select><input data-activity-text="${index}" maxlength="80" value="${attr(activity.text)}" placeholder="Activity text" />${activity.type === "Streaming" ? `<input data-activity-url="${index}" type="url" value="${attr(activity.streamUrl)}" placeholder="https://twitch.tv/…" />` : ""}<button type="button" class="icon-button" data-remove-activity="${index}" ${p.activities.length === 1 ? "disabled" : ""}>×</button></div>`).join("")}</div><button type="button" class="secondary-button" id="add-activity" ${p.activities.length >= 12 ? "disabled" : ""}>Add activity</button><div class="form-actions"><button class="primary-button">Save & apply activity</button></div></form><aside class="preview-panel presence-preview activity-preview"><span class="quiet-label">Live Discord profile preview</span><div class="activity-live-output"><div class="profile-preview large"><div class="bot-avatar">L<i class="${esc(p.status)}"></i></div><div><strong>liy x system <em>APP</em></strong><p>${esc(current.type)} ${esc(current.text)}</p></div></div><div class="rotation-preview-list">${p.activities.map((activity,index) => `<button type="button" class="${index === state.previewActivity ? "is-active" : ""}" data-preview-activity="${index}"><span>${esc(activity.type)}</span><strong>${esc(activity.text)}</strong></button>`).join("")}</div></div><div class="preview-note">◉ ${p.rotationEnabled && p.activities.length > 1 ? `Changes every ${p.intervalSeconds} seconds.` : "The first activity stays active."}</div></aside></section>`;
}

function renderAudit() {
  return `${pageHeader("Accountability", "Every important change.", "A human-readable trail of dashboard, ticket, moderation and protection activity.")}<section class="panel audit-panel">${sectionTitle("Audit trail", `${state.data.audit.length} recent events`)}<div class="audit-table"><div class="audit-head"><span>Action</span><span>Actor</span><span>When</span><span>Result</span></div>${state.data.audit.length ? state.data.audit.map((entry) => `<div class="audit-row"><div><strong>${esc(human(entry.action))}</strong><span>${esc(entry.detail || "Configuration event")}</span></div><span>${esc(entry.actorName)}</span><time title="${attr(new Date(entry.at).toLocaleString())}">${relativeTime(entry.at)}</time><span class="result-badge ${entry.result}">${esc(entry.result)}</span></div>`).join("") : `<div class="empty-state">No activity recorded yet.</div>`}</div></section>`;
}

function bindGlobal() {
  document.querySelectorAll("[data-page]").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.page)));
  document.querySelectorAll("[data-action='open-nav']").forEach((button) => button.addEventListener("click", () => { state.mobileNav = true; render(); }));
  document.querySelectorAll("[data-action='close-nav']").forEach((button) => button.addEventListener("click", () => { state.mobileNav = false; render(); }));
  document.querySelectorAll("[data-action='open-palette']").forEach((button) => button.addEventListener("click", () => { state.commandPalette = true; state.paletteIndex = 0; render(); requestAnimationFrame(() => document.getElementById("palette-search")?.focus()); }));
  document.querySelectorAll("[data-action='close-palette']").forEach((backdrop) => backdrop.addEventListener("click", (event) => { if (event.target !== backdrop) return; state.commandPalette = false; render(); }));
  document.querySelector("[data-palette-panel]")?.addEventListener("click", (event) => event.stopPropagation());
  const paletteSearch = document.getElementById("palette-search");
  const visiblePaletteItems = () => [...document.querySelectorAll("[data-palette-item]")].filter((item) => !item.hidden);
  const updatePaletteSelection = () => {
    const items = visiblePaletteItems();
    if (!items.length) return;
    state.paletteIndex = Math.min(Math.max(state.paletteIndex, 0), items.length - 1);
    items.forEach((item, index) => item.classList.toggle("is-selected", index === state.paletteIndex));
    items[state.paletteIndex]?.scrollIntoView({ block: "nearest" });
  };
  paletteSearch?.addEventListener("input", () => {
    const query = paletteSearch.value.trim().toLowerCase();
    const items = [...document.querySelectorAll("[data-palette-item]")];
    let shown = 0;
    items.forEach((item) => { const match = !query || item.dataset.search.includes(query); item.hidden = !match; if (match) shown += 1; });
    state.paletteIndex = 0;
    updatePaletteSelection();
    const empty = document.getElementById("palette-empty");
    if (empty) empty.hidden = shown > 0;
  });
  paletteSearch?.addEventListener("keydown", (event) => {
    const items = visiblePaletteItems();
    if (!items.length) return;
    if (event.key === "ArrowDown") { event.preventDefault(); state.paletteIndex = (state.paletteIndex + 1) % items.length; updatePaletteSelection(); }
    if (event.key === "ArrowUp") { event.preventDefault(); state.paletteIndex = (state.paletteIndex - 1 + items.length) % items.length; updatePaletteSelection(); }
    if (event.key === "Enter") { event.preventDefault(); items[state.paletteIndex]?.click(); }
  });
  updatePaletteSelection();
  document.querySelector("[data-action='refresh']")?.addEventListener("click", (event) => { event.currentTarget.classList.add("is-spinning"); load(); });
  document.getElementById("guild-switcher")?.addEventListener("change", async (event) => {
    if (state.commandDirty && !confirm("Discard unsaved command changes and switch servers?")) { event.target.value = selectedGuild().id; return; }
    state.selectedCommandId = ""; state.commandDraft = null; state.embed = null; state.archived = null; state.setupPreview = null; state.setupConfirmation = ""; state.requestedGuildId = event.target.value;
    await load(true, state.requestedGuildId);
  });
  document.querySelector("[data-action='logout']")?.addEventListener("click", async () => { try { await api("/auth/logout", { method: "POST" }); location.reload(); } catch (error) { toast("error", error.message); } });
}

function formObject(form) {
  const values = Object.fromEntries(new FormData(form).entries());
  form.querySelectorAll('input[type="checkbox"][name]').forEach((input) => { values[input.name] = input.checked; });
  return values;
}
function numberKeys(object, keys) { keys.forEach((key) => { object[key] = Number(object[key]); }); return object; }
async function patch(path, body, success) { await api(path, { method: "PATCH", body: JSON.stringify(body) }); toast("success", success); await load(); }
function bindToggle(name, onChange) {
  document.querySelector(`[data-toggle="${name}"]`)?.addEventListener("click", (event) => { const next = !event.currentTarget.classList.contains("on"); onChange(next); render(); });
}
function syncEmbedFromForm() {
  const form = document.getElementById("embed-form");
  if (!form) return;
  const raw = formObject(form);
  Object.assign(state.embed, raw, { timestamp: Boolean(raw.timestamp) });
  saveEmbedDraft();
}
function syncContentFromForm() {
  const form = document.getElementById("content-form");
  if (!form) return;
  const raw = formObject(form);
  const message = state.content.messages.find((entry) => entry.key === state.selectedContent);
  Object.assign(message, raw, { enabled: raw.enabled === true || raw.enabled === "true", timestamp: Boolean(raw.timestamp) });
}
function contentPayload() { return { messages: state.content.messages.map(({messageId, messageChannelId, ...message}) => message) }; }
function refreshEmbedPreview() {
  const node = document.querySelector(".embed-live-output");
  if (node) node.innerHTML = embedPreview(state.embed, selectedGuild().appearance.dashboardName);
}
function refreshContentPreview() {
  const message = state.content.messages.find((entry) => entry.key === state.selectedContent) || state.content.messages[0];
  const node = document.querySelector(".content-live-output");
  if (node) node.innerHTML = `<div class="discord-channel"><span>#</span> ${esc(channelName(message.channelId) || CONTENT_META[message.key][1])}</div>${embedPreview(message)}`;
}
function syncWelcomeFromForm() {
  const form = document.getElementById("welcome-form"); if (!form) return;
  const raw = formObject(form); delete raw.enabled; Object.assign(selectedGuild().welcome, raw);
}
function refreshWelcomePreview() {
  const w = selectedGuild().welcome, node = document.querySelector(".welcome-live-output"); if (!node) return;
  node.innerHTML = w.style === "embed" ? embedPreview({ title:w.embedTitle, description:w.embedDescription, color:w.embedColor, footerText:w.footerText, imageUrl:w.imageUrl }, "liy x system") : `<div class="discord-stage"><div class="discord-channel"><span>#</span> ${esc(channelName(w.channelId))}</div><div class="discord-message"><div class="bot-avatar small">L</div><div><strong>liy x system <em>APP</em></strong><p>${esc(w.message.replaceAll("{mention}", "@new-member"))}</p></div></div></div>`;
}
function syncRulesFromForm() {
  const form = document.getElementById("rules-form"); if (!form) return;
  const raw = formObject(form); delete raw.enabled; Object.assign(selectedGuild().rulesPanel, raw);
}
function refreshRulesPreview() {
  const r = selectedGuild().rulesPanel, node = document.querySelector(".rules-live-output"); if (!node) return;
  node.innerHTML = `<div class="discord-channel"><span>#</span> ${esc(channelName(r.channelId))}</div>${embedPreview({ title:r.rulesTitle, description:r.rulesDescription, color:r.rulesColor, footerText:r.rulesFooter, imageUrl:r.rulesImageUrl })}`;
}
function refreshActivityPreview() {
  const p=state.presence, current=p.activities[state.previewActivity % p.activities.length] || p.activities[0], node=document.querySelector(".activity-live-output"); if(!node||!current)return;
  node.innerHTML=`<div class="profile-preview large"><div class="bot-avatar">L<i class="${esc(p.status)}"></i></div><div><strong>liy x system <em>APP</em></strong><p>${esc(current.type)} ${esc(current.text)}</p></div></div><div class="rotation-preview-list">${p.activities.map((activity,index)=>`<button type="button" class="${index===state.previewActivity?"is-active":""}" data-preview-activity="${index}"><span>${esc(activity.type)}</span><strong>${esc(activity.text)}</strong></button>`).join("")}</div>`;
  document.querySelectorAll("[data-preview-activity]").forEach((button)=>button.addEventListener("click",()=>{state.previewActivity=Number(button.dataset.previewActivity);refreshActivityPreview();}));
  const note=document.querySelector(".activity-preview .preview-note"); if(note) note.textContent=`◉ ${p.rotationEnabled && p.activities.length > 1 ? `Changes every ${p.intervalSeconds} seconds.` : "The first activity stays active."}`;
}
function rememberEmbedMessage(result) {
  const record={messageId:result.messageId,channelId:result.channelId,payload:clone(state.embed),updatedAt:new Date().toISOString()};
  state.embedHistory=[record,...state.embedHistory.filter((entry)=>entry.messageId!==record.messageId)].slice(0,30);
  state.selectedEmbedMessageId=record.messageId; saveEmbedLibrary();
}
async function publishEmbedAsNew() {
  syncEmbedFromForm();
  const result=await api(`/api/guilds/${selectedGuild().id}/embeds/send`,{method:"POST",body:JSON.stringify(state.embed)});
  rememberEmbedMessage(result); toast("success","Embed published to Discord."); render();
}

function bindPage() {
  if (state.page === "commands") bindCommands();
  if (state.page === "maintenance") bindMaintenance();
  if (state.page === "roles") bindRoles();
  if (state.page === "setup") bindSetup();
  if (state.page === "autorole") bindAutoRole();
  if (state.page === "appearance") bindAppearance();
  if (state.page === "welcome") bindWelcome();
  if (state.page === "content") bindContent();
  if (state.page === "tickets") bindTickets();
  if (state.page === "rules") bindRules();
  if (state.page === "moderation") bindModeration();
  if (state.page === "security") bindSecurity();
  if (state.page === "activity") bindActivity();
}

function markCommandDirty() {
  state.commandDirty = true;
  state.commandIssues = [];
  document.querySelector(".command-editor-title p")?.replaceChildren(document.createTextNode("Unsaved changes"));
}
function updateCommandRecord(command) {
  state.commands = [command, ...state.commands.filter((entry) => entry.id !== command.id)].sort((a,b)=>a.name.localeCompare(b.name));
  state.selectedCommandId = command.id;
  state.commandDraft = clone(command);
  state.commandDirty = false;
  state.commandIssues = [];
}
function setCommandBusy(value) {
  state.commandBusy = value;
  ["#command-form button", "#reconcile-commands", "#new-command"].forEach((selector) => {
    document.querySelectorAll(selector).forEach((button) => { button.disabled = value; });
  });
}
function validateCommandForm() {
  const form = document.getElementById("command-form");
  if (!form || form.checkValidity()) return;
  form.reportValidity();
  throw new Error("Check the highlighted fields before saving.");
}
async function persistCommandDraft(showMessage = true) {
  validateCommandForm();
  const draft = state.commandDraft;
  const payload = commandPayload();
  const command = draft.id
    ? await api(`/api/guilds/${selectedGuild().id}/commands/${draft.id}`, { method:"PATCH", body:JSON.stringify({...payload,revision:draft.revision}) })
    : await api(`/api/guilds/${selectedGuild().id}/commands`, { method:"POST", body:JSON.stringify(payload) });
  updateCommandRecord(command);
  if (showMessage) toast("success","Draft saved.");
  return command;
}
function setReplyField(key, path, value) {
  const reply = commandReplyForKey(key);
  if (!reply) return;
  if (path.startsWith("embed.")) {
    if (!reply.embed) reply.embed = blankCommandEmbed();
    reply.embed[path.slice(6)] = value;
  } else reply[path] = value;
  markCommandDirty();
  const preview = document.getElementById("command-preview");
  if (preview) {
    const active = state.commandDraft.responseMode === "static" ? state.commandDraft.response : state.commandDraft.responseMode === "random" ? state.commandDraft.variants[0] : state.commandDraft.fallback;
    preview.innerHTML = commandPreview(active,state.commandDraft);
  }
}
async function saveCommandDraft(showMessage = true) {
  if (state.commandBusy) throw new Error("A command action is already running.");
  setCommandBusy(true);
  try {
    return await persistCommandDraft(showMessage);
  } catch (error) {
    state.commandIssues = error.issues || [];
    throw error;
  } finally { setCommandBusy(false); }
}
function bindCommands() {
  const draft = state.commandDraft;
  if (!draft) return;
  document.getElementById("command-search")?.addEventListener("input",(event)=>{
    state.commandSearch=event.target.value;
    const query=state.commandSearch.trim().toLowerCase();
    document.querySelectorAll("[data-select-command]").forEach((button)=>{
      const command=state.commands.find((entry)=>entry.id===button.dataset.selectCommand);
      button.hidden=Boolean(query && command && !command.name.includes(query) && !command.description.toLowerCase().includes(query));
    });
  });
  document.querySelectorAll("[data-select-command]").forEach((button)=>button.addEventListener("click",()=>{
    if(state.commandDirty&&!confirm("Discard the unsaved changes to this command?"))return;
    const command=state.commands.find((entry)=>entry.id===button.dataset.selectCommand);if(!command)return;
    state.selectedCommandId=command.id;state.commandDraft=clone(command);state.commandDirty=false;render();
  }));
  document.getElementById("new-command")?.addEventListener("click",()=>{
    if(state.commandDirty&&!confirm("Discard the unsaved changes to this command?"))return;
    state.selectedCommandId="";state.commandDraft=blankCommand();state.commandDirty=false;render();
  });
  document.getElementById("reconcile-commands")?.addEventListener("click",async()=>{
    if (state.commandBusy) return;
    setCommandBusy(true);
    try {
      state.commands=await api(`/api/guilds/${selectedGuild().id}/commands/reconcile`,{method:"POST"});
      const current=state.commands.find((entry)=>entry.id===state.selectedCommandId);if(current)state.commandDraft=clone(current);
      toast("success","Commands checked against Discord.");render();
    } catch(error) { toast("error",error.message); }
    finally { setCommandBusy(false); }
  });
  document.getElementById("command-name")?.addEventListener("input",(event)=>{const clean=event.target.value.toLowerCase().replace(/[^a-z0-9_-]/g,"");event.target.value=clean;draft.name=clean;markCommandDirty();});
  document.getElementById("command-description")?.addEventListener("input",(event)=>{draft.description=event.target.value;markCommandDirty();});
  document.getElementById("command-enabled")?.addEventListener("click",()=>{draft.enabled=!draft.enabled;markCommandDirty();render();});
  document.getElementById("command-response-mode")?.addEventListener("change",(event)=>{draft.responseMode=event.target.value;markCommandDirty();render();});
  document.getElementById("command-access-everyone")?.addEventListener("click",()=>{draft.access.everyone=!draft.access.everyone;markCommandDirty();render();});
  document.querySelectorAll("[data-command-access-role]").forEach((input)=>input.addEventListener("change",()=>{draft.access.roleKeys=[...document.querySelectorAll("[data-command-access-role]:checked")].map((entry)=>entry.value);markCommandDirty();}));
  document.querySelector("[data-command-access-channels]")?.addEventListener("change",(event)=>{draft.access.channelIds=[...event.target.selectedOptions].map((entry)=>entry.value);markCommandDirty();});
  document.querySelectorAll("[data-reply-field]").forEach((input)=>input.addEventListener("input",()=>{const value=input.type==="checkbox"?input.checked:input.value;setReplyField(input.dataset.replyKey,input.dataset.replyField,value);}));
  document.querySelectorAll("[data-reply-ephemeral]").forEach((button)=>button.addEventListener("click",()=>{const reply=commandReplyForKey(button.dataset.replyEphemeral);reply.ephemeral=!reply.ephemeral;markCommandDirty();render();}));
  document.querySelectorAll("[data-reply-embed]").forEach((button)=>button.addEventListener("click",()=>{const reply=commandReplyForKey(button.dataset.replyEmbed);reply.embed=reply.embed?null:blankCommandEmbed();markCommandDirty();render();}));
  document.getElementById("add-command-variant")?.addEventListener("click",()=>{draft.variants.push(blankCommandReply(`Response ${draft.variants.length+1}`));markCommandDirty();render();});
  document.querySelectorAll("[data-remove-variant]").forEach((button)=>button.addEventListener("click",()=>{draft.variants.splice(Number(button.dataset.removeVariant),1);markCommandDirty();render();}));
  document.getElementById("add-command-rule")?.addEventListener("click",()=>{draft.rules.push({roleKeys:["owner"],channelIds:[],reply:blankCommandReply("This response is limited by the rule above.")});markCommandDirty();render();});
  document.querySelectorAll("[data-remove-rule]").forEach((button)=>button.addEventListener("click",()=>{draft.rules.splice(Number(button.dataset.removeRule),1);markCommandDirty();render();}));
  document.querySelectorAll("[data-rule-role]").forEach((input)=>input.addEventListener("change",()=>{const index=Number(input.dataset.ruleRole);draft.rules[index].roleKeys=[...document.querySelectorAll(`[data-rule-role='${index}']:checked`)].map((entry)=>entry.value);markCommandDirty();}));
  document.querySelectorAll("[data-rule-channels]").forEach((select)=>select.addEventListener("change",()=>{draft.rules[Number(select.dataset.ruleChannels)].channelIds=[...select.selectedOptions].map((entry)=>entry.value);markCommandDirty();}));
  document.querySelectorAll("[data-add-command-field]").forEach((button)=>button.addEventListener("click",()=>{const reply=commandReplyForKey(button.dataset.addCommandField);reply.embed.fields.push({name:"Field",value:"Value",inline:false});markCommandDirty();render();}));
  document.querySelectorAll("[data-command-field-name]").forEach((input)=>input.addEventListener("input",()=>{commandReplyForKey(input.dataset.replyKey).embed.fields[Number(input.dataset.commandFieldName)].name=input.value;markCommandDirty();}));
  document.querySelectorAll("[data-command-field-value]").forEach((input)=>input.addEventListener("input",()=>{commandReplyForKey(input.dataset.replyKey).embed.fields[Number(input.dataset.commandFieldValue)].value=input.value;markCommandDirty();}));
  document.querySelectorAll("[data-command-field-inline]").forEach((input)=>input.addEventListener("change",()=>{commandReplyForKey(input.dataset.replyKey).embed.fields[Number(input.dataset.commandFieldInline)].inline=input.checked;markCommandDirty();}));
  document.querySelectorAll("[data-remove-command-field]").forEach((button)=>button.addEventListener("click",()=>{commandReplyForKey(button.dataset.replyKey).embed.fields.splice(Number(button.dataset.removeCommandField),1);markCommandDirty();render();}));
  document.getElementById("command-form")?.addEventListener("submit",async(event)=>{
    event.preventDefault();
    try { await saveCommandDraft(); render(); }
    catch(error) { state.commandIssues=error.issues||[]; toast("error",error.message); render(); }
  });
  document.getElementById("publish-command")?.addEventListener("click",async()=>{
    if (state.commandBusy) return;
    setCommandBusy(true);
    try {
      const saved=await persistCommandDraft(false);
      const published=await api(`/api/guilds/${selectedGuild().id}/commands/${saved.id}/publish`,{method:"POST"});
      updateCommandRecord(published);
      toast("success",published.enabled?"Command published to Discord.":"Command disabled in Discord.");
      render();
    } catch(error) { state.commandIssues=error.issues||[]; toast("error",error.message); render(); }
    finally { setCommandBusy(false); }
  });
  document.getElementById("delete-command")?.addEventListener("click",async()=>{if(!confirm(`Delete /${draft.name}? This also removes it from Discord.`))return;try{await api(`/api/guilds/${selectedGuild().id}/commands/${draft.id}`,{method:"DELETE"});state.commands=state.commands.filter((entry)=>entry.id!==draft.id);state.selectedCommandId=state.commands[0]?.id||"";state.commandDraft=state.commands[0]?clone(state.commands[0]):blankCommand();state.commandDirty=false;toast("success","Command deleted.");render();}catch(error){toast("error",error.message);}});
}

function bindMaintenance() {
  document.getElementById("scan-archived")?.addEventListener("click", async () => { try { state.archived = await api(`/api/guilds/${selectedGuild().id}/maintenance/archived`); state.cleanupConfirmation = ""; render(); } catch(error) { toast("error", error.message); } });
  document.getElementById("cleanup-confirm")?.addEventListener("input", (event) => { state.cleanupConfirmation = event.target.value; document.getElementById("run-cleanup").disabled = state.cleanupConfirmation !== "DELETE ARCHIVED"; });
  document.getElementById("run-cleanup")?.addEventListener("click", async () => { try { await api(`/api/guilds/${selectedGuild().id}/maintenance/archived`, { method:"POST", body:JSON.stringify({confirmation:"DELETE ARCHIVED",fingerprint:state.archived.fingerprint}) }); toast("success", "The reviewed archived set was removed."); state.archived = null; await load(); } catch(error) { toast("error", error.message); } });
}
function bindRoles() {
  document.getElementById("roles-form")?.addEventListener("submit", async (event) => { event.preventDefault(); try { await patch(`/api/guilds/${selectedGuild().id}/roles`, formObject(event.currentTarget), "Role access saved and verified against Discord."); } catch(error) { toast("error", error.message); } });
}
function bindSetup() {
  document.getElementById("scan-setup")?.addEventListener("click", async () => {
    if (state.setupBusy) return;
    state.setupBusy = true; render();
    try {
      state.setupPreview = await api(`/api/guilds/${selectedGuild().id}/setup/permissions`);
      state.setupConfirmation = "";
      toast("success", "Server roles and channels scanned.");
    } catch (error) { toast("error", error.message); }
    finally { state.setupBusy = false; render(); }
  });
  document.getElementById("setup-confirm")?.addEventListener("input", (event) => {
    state.setupConfirmation = event.target.value;
    const button = document.getElementById("apply-setup");
    if (button) button.disabled = !state.setupPreview?.canApply || state.setupConfirmation !== "APPLY PERMISSIONS";
  });
  document.getElementById("apply-setup")?.addEventListener("click", async () => {
    if (state.setupBusy || !state.setupPreview) return;
    state.setupBusy = true; render();
    try {
      const result = await api(`/api/guilds/${selectedGuild().id}/setup/permissions`, {
        method: "POST",
        body: JSON.stringify({ confirmation: "APPLY PERMISSIONS", fingerprint: state.setupPreview.fingerprint }),
        timeoutMs: 120_000,
      });
      toast(result.failed.length ? "error" : "success", result.failed.length ? `${result.updated.length} resources updated; ${result.failed.length} failed.` : `${result.updated.length} resources updated and ${result.configured?.length || 0} settings linked.`);
      state.setupConfirmation = "";
      await load(false, selectedGuild().id);
      state.setupPreview = await api(`/api/guilds/${selectedGuild().id}/setup/permissions`);
    } catch (error) { toast("error", error.message); }
    finally { state.setupBusy = false; render(); }
  });
}

function bindAutoRole() {
  const settings = selectedGuild().autoRole;
  bindToggle("autorole-enabled", (value) => { settings.enabled = value; });
  document.getElementById("autorole-form")?.addEventListener("submit", async (event) => { event.preventDefault(); const body = formObject(event.currentTarget); body.enabled = settings.enabled; body.delaySeconds = Number(body.delaySeconds); try { await patch(`/api/guilds/${selectedGuild().id}/autorole`, body, "Auto Role saved."); } catch(error) { toast("error", error.message); } });
}
function bindAppearance() {
  document.querySelectorAll("[data-color-sync]").forEach((picker) => picker.addEventListener("input", () => { document.querySelector(`[data-color-text='${picker.dataset.colorSync}']`).value = picker.value.toUpperCase(); }));
  document.getElementById("appearance-form")?.addEventListener("submit", async (event) => { event.preventDefault(); try { await patch(`/api/guilds/${selectedGuild().id}/appearance`, formObject(event.currentTarget), "Appearance defaults saved."); } catch(error) { toast("error", error.message); } });
  const form = document.getElementById("embed-form");
  form?.addEventListener("input", () => { syncEmbedFromForm(); refreshEmbedPreview(); });
  form?.addEventListener("submit", async (event) => {
    event.preventDefault(); syncEmbedFromForm();
    try {
      const editing=selectedEmbedRecord();
      if (!editing) return await publishEmbedAsNew();
      const result=await api(`/api/guilds/${selectedGuild().id}/embeds/${editing.messageId}`,{method:"PATCH",body:JSON.stringify(state.embed)});
      editing.channelId=result.channelId; editing.payload=clone(state.embed); editing.updatedAt=new Date().toISOString(); saveEmbedLibrary();
      toast("success","Discord message updated."); render();
    } catch(error) { toast("error", error.message); }
  });
  document.getElementById("embed-color-picker")?.addEventListener("input", (event) => { state.embed.color = event.target.value.toUpperCase(); document.getElementById("embed-color-text").value = state.embed.color; saveEmbedDraft(); refreshEmbedPreview(); });
  document.getElementById("add-embed-field")?.addEventListener("click", () => { syncEmbedFromForm(); state.embed.fields.push({name:"",value:"",inline:false}); saveEmbedDraft(); render(); });
  document.getElementById("add-embed-button")?.addEventListener("click", () => { syncEmbedFromForm(); state.embed.buttons.push({label:"",url:"",emoji:""}); saveEmbedDraft(); render(); });
  document.querySelectorAll("[data-remove-field]").forEach((button) => button.addEventListener("click", () => { syncEmbedFromForm(); state.embed.fields.splice(Number(button.dataset.removeField),1); saveEmbedDraft(); render(); }));
  document.querySelectorAll("[data-field-inline]").forEach((button) => button.addEventListener("click", () => { syncEmbedFromForm(); const index=Number(button.dataset.fieldInline); state.embed.fields[index].inline=!state.embed.fields[index].inline; saveEmbedDraft(); render(); }));
  document.querySelectorAll("[data-field-name]").forEach((input) => input.addEventListener("input", () => { state.embed.fields[Number(input.dataset.fieldName)].name=input.value; saveEmbedDraft(); }));
  document.querySelectorAll("[data-field-value]").forEach((input) => input.addEventListener("input", () => { state.embed.fields[Number(input.dataset.fieldValue)].value=input.value; saveEmbedDraft(); }));
  document.querySelectorAll("[data-remove-button]").forEach((button) => button.addEventListener("click", () => { syncEmbedFromForm(); state.embed.buttons.splice(Number(button.dataset.removeButton),1); saveEmbedDraft(); render(); }));
  document.querySelectorAll("[data-button-label]").forEach((input) => input.addEventListener("input", () => { state.embed.buttons[Number(input.dataset.buttonLabel)].label=input.value; saveEmbedDraft(); }));
  document.querySelectorAll("[data-button-url]").forEach((input) => input.addEventListener("input", () => { state.embed.buttons[Number(input.dataset.buttonUrl)].url=input.value; saveEmbedDraft(); }));
  document.querySelectorAll("[data-button-emoji]").forEach((input) => input.addEventListener("input", () => { state.embed.buttons[Number(input.dataset.buttonEmoji)].emoji=input.value; saveEmbedDraft(); }));
  document.getElementById("embed-template-select")?.addEventListener("change",(event)=>{state.selectedEmbedTemplate=event.target.value;const name=document.getElementById("embed-template-name");if(name)name.value=event.target.value;});
  document.getElementById("load-embed-template")?.addEventListener("click",()=>{const name=document.getElementById("embed-template-select")?.value||state.selectedEmbedTemplate;const template=state.embedTemplates.find((entry)=>entry.name===name);if(!template)return toast("error","Select a saved template first.");state.embed=clone(template.payload);state.selectedEmbedTemplate=template.name;state.selectedEmbedMessageId="";saveEmbedDraft();render();});
  document.getElementById("save-embed-template")?.addEventListener("click",()=>{syncEmbedFromForm();const name=(document.getElementById("embed-template-name")?.value||"").trim();if(!name)return toast("error","Enter a template name.");const template={name,payload:clone(state.embed),updatedAt:new Date().toISOString()};state.embedTemplates=[template,...state.embedTemplates.filter((entry)=>entry.name.toLowerCase()!==name.toLowerCase())].slice(0,30);state.selectedEmbedTemplate=name;saveEmbedLibrary();toast("success","Embed template saved in this browser.");render();});
  document.getElementById("delete-embed-template")?.addEventListener("click",()=>{const name=state.selectedEmbedTemplate||document.getElementById("embed-template-select")?.value;if(!name)return;state.embedTemplates=state.embedTemplates.filter((entry)=>entry.name!==name);state.selectedEmbedTemplate="";saveEmbedLibrary();toast("success","Template removed.");render();});
  document.getElementById("new-embed-draft")?.addEventListener("click",()=>{state.embed=blankEmbed();state.selectedEmbedMessageId="";state.selectedEmbedTemplate="";saveEmbedDraft();render();});
  document.getElementById("publish-new-embed")?.addEventListener("click",async()=>{try{await publishEmbedAsNew();}catch(error){toast("error",error.message);}});
  document.getElementById("clear-embed-selection")?.addEventListener("click",()=>{state.selectedEmbedMessageId="";render();});
  document.querySelectorAll("[data-edit-embed]").forEach((button)=>button.addEventListener("click",()=>{const record=state.embedHistory.find((entry)=>entry.messageId===button.dataset.editEmbed);if(!record)return;state.embed=clone(record.payload);state.selectedEmbedMessageId=record.messageId;saveEmbedDraft();render();}));
  document.querySelectorAll("[data-delete-embed]").forEach((button)=>button.addEventListener("click",async()=>{const record=state.embedHistory.find((entry)=>entry.messageId===button.dataset.deleteEmbed);if(!record)return;try{await api(`/api/guilds/${selectedGuild().id}/embeds/${record.channelId}/${record.messageId}`,{method:"DELETE"});state.embedHistory=state.embedHistory.filter((entry)=>entry.messageId!==record.messageId);if(state.selectedEmbedMessageId===record.messageId)state.selectedEmbedMessageId="";saveEmbedLibrary();toast("success","Discord message deleted.");render();}catch(error){toast("error",error.message);}}));
}
function bindWelcome() {
  const w=selectedGuild().welcome;
  bindToggle("welcome-enabled", (value) => { w.enabled=value; });
  const form=document.getElementById("welcome-form");
  form?.addEventListener("input",()=>{syncWelcomeFromForm();refreshWelcomePreview();});
  form?.addEventListener("submit", async (event) => { event.preventDefault(); syncWelcomeFromForm(); const body=formObject(event.currentTarget); body.enabled=w.enabled; try { await patch(`/api/guilds/${selectedGuild().id}/welcome`, body, "Welcome settings saved."); } catch(error) { toast("error", error.message); } });
  document.getElementById("test-welcome")?.addEventListener("click", async () => { try { syncWelcomeFromForm(); await api(`/api/guilds/${selectedGuild().id}/welcome`,{method:"PATCH",body:JSON.stringify({...formObject(form),enabled:w.enabled})}); await api(`/api/guilds/${selectedGuild().id}/welcome/test`, {method:"POST"}); toast("success", "Test greeting sent for five seconds."); } catch(error) { toast("error", error.message); } });
}
function bindContent() {
  bindToggle("content-enabled", (value) => { state.content.messages.find((entry)=>entry.key===state.selectedContent).enabled=value; });
  document.getElementById("content-form")?.addEventListener("input",()=>{syncContentFromForm();refreshContentPreview();});
  document.querySelectorAll("[data-content-key]").forEach((button) => button.addEventListener("click", () => { syncContentFromForm(); state.selectedContent=button.dataset.contentKey; render(); }));
  document.getElementById("content-form")?.addEventListener("submit", async (event) => { event.preventDefault(); syncContentFromForm(); try { await patch(`/api/guilds/${selectedGuild().id}/content`, contentPayload(), "Server content saved."); } catch(error) { toast("error", error.message); } });
  document.getElementById("save-content-all")?.addEventListener("click", async () => { syncContentFromForm(); try { await patch(`/api/guilds/${selectedGuild().id}/content`, contentPayload(), "All server content saved."); } catch(error) { toast("error", error.message); } });
  document.getElementById("publish-content-one")?.addEventListener("click", async () => { syncContentFromForm(); try { await api(`/api/guilds/${selectedGuild().id}/content`, {method:"PATCH",body:JSON.stringify(contentPayload())}); await api(`/api/guilds/${selectedGuild().id}/content/${state.selectedContent}/deploy`, {method:"POST"}); toast("success", "Message published or updated."); await load(); } catch(error) { toast("error", error.message); } });
  document.getElementById("publish-content-all")?.addEventListener("click", async () => { syncContentFromForm(); try { await api(`/api/guilds/${selectedGuild().id}/content`, {method:"PATCH",body:JSON.stringify(contentPayload())}); await api(`/api/guilds/${selectedGuild().id}/content/deploy`, {method:"POST"}); toast("success", "All enabled messages published or updated."); await load(); } catch(error) { toast("error", error.message); } });
}
function ticketBody(form) {
  const body=formObject(form); body.enabled=selectedGuild().tickets.enabled; body.pingStaff=Boolean(body.pingStaff); return body;
}
function bindTickets() {
  const t=selectedGuild().tickets;
  bindToggle("tickets-enabled", (value) => { t.enabled=value; });
  document.getElementById("tickets-form")?.addEventListener("submit", async (event) => { event.preventDefault(); try { await patch(`/api/guilds/${selectedGuild().id}/tickets`, ticketBody(event.currentTarget), "Ticket settings saved."); } catch(error) { toast("error", error.message); } });
  document.getElementById("deploy-ticket-panel")?.addEventListener("click", async () => { const form=document.getElementById("tickets-form"); try { await api(`/api/guilds/${selectedGuild().id}/tickets`, {method:"PATCH",body:JSON.stringify(ticketBody(form))}); await api(`/api/guilds/${selectedGuild().id}/tickets/deploy`, {method:"POST"}); toast("success", "Ticket panel published or updated."); await load(); } catch(error) { toast("error", error.message); } });
  document.querySelectorAll("[data-close-ticket]").forEach((button) => button.addEventListener("click", async () => { try { await api(`/api/guilds/${selectedGuild().id}/tickets/${button.dataset.closeTicket}/close`, {method:"POST"}); toast("success", "Ticket closed and transcript stored."); await load(); } catch(error) { toast("error", error.message); } }));
}
function rulesBody(form) { const body=formObject(form); body.enabled=selectedGuild().rulesPanel.enabled; return body; }
function bindRules() {
  const r=selectedGuild().rulesPanel;
  bindToggle("rules-enabled", (value) => { r.enabled=value; });
  const form=document.getElementById("rules-form");
  form?.addEventListener("input",()=>{syncRulesFromForm();refreshRulesPreview();});
  form?.addEventListener("submit", async (event) => { event.preventDefault(); syncRulesFromForm(); try { await patch(`/api/guilds/${selectedGuild().id}/rules`, rulesBody(event.currentTarget), "Rules settings saved."); } catch(error) { toast("error", error.message); } });
  document.getElementById("deploy-rules")?.addEventListener("click", async () => { try { syncRulesFromForm(); await api(`/api/guilds/${selectedGuild().id}/rules`, {method:"PATCH",body:JSON.stringify(rulesBody(form))}); await api(`/api/guilds/${selectedGuild().id}/rules/deploy`, {method:"POST"}); toast("success", "Rules embed published or updated."); await load(); } catch(error) { toast("error", error.message); } });
}
function bindModeration() {
  document.getElementById("logging-form")?.addEventListener("submit", async (event) => { event.preventDefault(); const body=formObject(event.currentTarget); ["memberEvents","moderationEvents","ticketEvents","securityEvents"].forEach((key)=>body[key]=Boolean(body[key])); try { await patch(`/api/guilds/${selectedGuild().id}/logging`, body, "Log routing saved."); } catch(error) { toast("error", error.message); } });
}
function bindSecurity() {
  const s=selectedGuild().security;
  bindToggle("security-enabled", (value)=>{s.enabled=value;});
  bindToggle("antispam-enabled", (value)=>{s.antiSpamEnabled=value;});
  bindToggle("antiraid-enabled", (value)=>{s.antiRaidEnabled=value;});
  document.getElementById("security-form")?.addEventListener("submit", async (event) => { event.preventDefault(); const body=formObject(event.currentTarget); Object.assign(body,{enabled:s.enabled,antiSpamEnabled:s.antiSpamEnabled,antiRaidEnabled:s.antiRaidEnabled,dangerousFiles:Boolean(body.dangerousFiles),blockServerInvites:Boolean(body.blockServerInvites)}); numberKeys(body,["spamMessageLimit","spamWindowSeconds","repeatedMessageLimit","mentionLimit","timeoutMinutes","raidJoinLimit","raidWindowSeconds","minimumAccountAgeHours","quarantineMinutes"]); try { await patch(`/api/guilds/${selectedGuild().id}/security`, body, "Security settings saved."); } catch(error) { toast("error", error.message); } });
  document.querySelectorAll("[data-resolve-incident]").forEach((button)=>button.addEventListener("click", async()=>{try{await api(`/api/guilds/${selectedGuild().id}/incidents/${button.dataset.resolveIncident}/resolve`,{method:"POST"});toast("success","Incident marked resolved.");await load();}catch(error){toast("error",error.message);}}));
}
function bindActivity() {
  bindToggle("presence-rotation", (value)=>{state.presence.rotationEnabled=value;});
  const form=document.getElementById("presence-form");
  form?.addEventListener("input",()=>{const raw=formObject(form);state.presence.status=raw.status;state.presence.intervalSeconds=Number(raw.intervalSeconds);refreshActivityPreview();});
  document.querySelectorAll("[data-activity-type]").forEach((input)=>input.addEventListener("change",()=>{state.presence.activities[Number(input.dataset.activityType)].type=input.value;render();}));
  document.querySelectorAll("[data-activity-text]").forEach((input)=>input.addEventListener("input",()=>{state.presence.activities[Number(input.dataset.activityText)].text=input.value;refreshActivityPreview();}));
  document.querySelectorAll("[data-activity-url]").forEach((input)=>input.addEventListener("input",()=>{state.presence.activities[Number(input.dataset.activityUrl)].streamUrl=input.value;}));
  document.querySelectorAll("[data-remove-activity]").forEach((button)=>button.addEventListener("click",()=>{state.presence.activities.splice(Number(button.dataset.removeActivity),1);state.previewActivity=0;render();}));
  document.querySelectorAll("[data-preview-activity]").forEach((button)=>button.addEventListener("click",()=>{state.previewActivity=Number(button.dataset.previewActivity);refreshActivityPreview();}));
  document.getElementById("add-activity")?.addEventListener("click",()=>{state.presence.activities.push({type:"Playing",text:"/help",streamUrl:""});render();});
  form?.addEventListener("submit",async(event)=>{event.preventDefault();const raw=formObject(event.currentTarget);state.presence.status=raw.status;state.presence.intervalSeconds=Number(raw.intervalSeconds);try{await patch("/api/presence",state.presence,"Bot activity rotation saved and applied.");}catch(error){toast("error",error.message);}});
}

window.addEventListener("beforeunload", (event) => { if (!state.commandDirty) return; event.preventDefault(); event.returnValue = ""; });
window.addEventListener("hashchange", () => {
  const page = routePage();
  if (page === state.page) return;
  if (state.page === "commands" && state.commandDirty && !confirm("Discard unsaved command changes?")) {
    history.replaceState(null, "", `#/${state.page}`);
    return;
  }
  state.page = page;
  state.commandPalette = false;
  render();
});
window.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    if (!state.data) return;
    state.commandPalette = !state.commandPalette;
    state.paletteIndex = 0;
    render();
    if (state.commandPalette) requestAnimationFrame(() => document.getElementById("palette-search")?.focus());
    return;
  }
  if (event.key === "Escape" && state.commandPalette) {
    state.commandPalette = false;
    render();
  }
});

state.requestedGuildId = readPreference("liy.selectedGuild");
state.page = routePage();
if (!location.hash) history.replaceState(null, "", `#/${state.page}`);
load(true);
