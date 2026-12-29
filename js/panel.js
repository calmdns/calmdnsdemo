// ---------- Panel ----------
// Goes to the sign-in page if not signed in.

const timeFormat = new Intl.DateTimeFormat(locale(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

// blocked: services the user chose. locked: services locked by focus mode (id → end time in ms).
// scheduled: services blocked by a schedule right now
const state = { services: [], blocked: new Set(), locked: {}, scheduled: new Set(), stoppable: new Set(), group: "all", search: "", loggingDisabled: false };

function showError(message) {
  const box = document.getElementById("panel-error");
  box.textContent = message;
  box.hidden = false;
}

// Selected profile (from profiles.html). 0: the main profile. All settings requests use this profile.
const PROFILE = Number(new URLSearchParams(location.search).get("profile")) || 0;

function withProfile(path) {
  return PROFILE ? `${path}${path.includes("?") ? "&" : "?"}profile=${PROFILE}` : path;
}

async function api(path, options) {
  const response = await fetch(withProfile(path), options);
  const body = await response.json().catch(() => ({}));
  if (response.status === 401) {
    location.replace("login.html");
    throw new Error(tError(body.detail));
  }
  // If the profile doesn't exist (e.g. deleted), go back to profile selection
  if (body.detail === "profile_not_found" || body.detail === "profile_locked") {
    location.href = "profiles.html";
    throw new Error(body.detail);
  }
  if (!response.ok) {
    throw new Error(tError(body.detail));
  }
  return body;
}

// ---------- Malware protection info box ----------
// Not shown again in this browser after closing

const NOTICE_KEY = "notice.malware.closed";
const notice = document.getElementById("malware-notice");

try {
  notice.hidden = localStorage.getItem(NOTICE_KEY) === "1";
} catch {
  notice.hidden = false;
}

document.getElementById("malware-notice-close").addEventListener("click", () => {
  notice.hidden = true;
  try {
    localStorage.setItem(NOTICE_KEY, "1");
  } catch {
    // In a private tab it stays closed only until the page is reloaded
  }
});

// ---------- Tabs ----------

// Hint above the settings tabs of the main profile: "create a profile for your child / for work"
if (!PROFILE) document.querySelectorAll("[data-main-hint]").forEach((hint) => (hint.hidden = false));

// When there already are profiles: "open that profile", with a button for each one
function renderHints(profiles) {
  const others = profiles.filter((profile) => profile.kind !== "main" && !profile.private);
  if (PROFILE || !others.length) return;
  document.querySelectorAll("[data-main-hint]").forEach((hint) => {
    hint.querySelector("p").textContent = t("hint.profiles.open");
    const links = document.createElement("div");
    links.className = "hint-links";
    links.append(...others.map((profile) => {
      const link = document.createElement("a");
      link.className = "btn btn-ghost btn-sm";
      link.href = `panel.html?profile=${profile.id}`;
      link.textContent = `${profile.name} ${isRtl() ? "←" : "→"}`;
      return link;
    }));
    hint.replaceChildren(hint.querySelector("p"), links);
  });
}

const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const tabBar = document.querySelector(".tabs");

// The highlight slides to the selected tab, and the sea behind the page stands a little higher with each one
function markTab() {
  const tabs = [...tabBar.querySelectorAll(".tab")];
  const tab = tabs.find((el) => el.getAttribute("aria-selected") === "true");
  tabBar.style.setProperty("--tab-x", `${tab.offsetLeft}px`);
  tabBar.style.setProperty("--tab-w", `${tab.offsetWidth}px`);
  document.documentElement.style.setProperty("--level", `${16 + tabs.indexOf(tab) * 4}%`);
  document.getElementById("panel").dataset.tab = tab.dataset.tab;
  tabBar.scrollTo({ left: tab.offsetLeft - (tabBar.clientWidth - tab.offsetWidth) / 2, behavior: REDUCED ? "auto" : "smooth" });
}

// Also when a tab changes size, e.g. in another language
const tabSize = new ResizeObserver(markTab);
[tabBar, ...tabBar.children].forEach((el) => tabSize.observe(el));

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((other) => other.setAttribute("aria-selected", other === tab));
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.hidden = panel.id !== `tab-${tab.dataset.tab}`;
    });
    markTab();
  });
});

// Activity: "All sites" / "Blocked only"
document.querySelectorAll("#activity-filter .chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    document.querySelectorAll("#activity-filter .chip").forEach((other) => other.setAttribute("aria-pressed", other === chip));
    document.getElementById("recent-list").hidden = chip.dataset.list !== "recent";
    document.getElementById("blocked-list").hidden = chip.dataset.list !== "blocked";
  });
});

// ---------- Help: questions and answers ----------
// [question, tab or page that helps, who sees it: "admin" (in the main profile), "edit" (can change this profile) or everyone]. Texts: faq.<question> and faq.<question>.a

const FAQ = [
  ["what"], ["connect", "setup"], ["link", "setup", "admin"], ["rules", "setup", "admin"], ["open", "activity", "edit"], ["ads"], ["child", "profiles.html", "admin"],
  ["internet", "family", "admin"], ["focus", "focus"], ["off"], ["password", "", "admin"], ["history", "activity"],
];

function renderFaq(ip, rights) {
  document.getElementById("faq").replaceChildren(...FAQ.filter(([, , need]) => !need || rights[need]).map(([id, target]) => {
    const box = document.createElement("details");
    const question = document.createElement("summary");
    question.textContent = t(`faq.${id}`);
    const answer = document.createElement("p");
    answer.innerHTML = t(`faq.${id}.a`); // fixed text from i18n.js
    answer.querySelectorAll('[data-dns="ip"]').forEach((el) => (el.textContent = ip || "–"));
    box.append(question, answer);
    const page = target?.endsWith(".html");
    if (target) {
      const link = document.createElement(page ? "a" : "button");
      link.className = "btn btn-ghost btn-sm allow-view";
      if (page) {
        link.href = target;
        link.textContent = t("hint.profiles.link");
      } else {
        const tab = document.querySelector(`.tab[data-tab="${target}"]`);
        link.type = "button";
        link.textContent = t("faq.goto", { tab: tab.textContent.trim() });
        link.addEventListener("click", () => {
          tab.click();
          if (id === "link" || id === "rules") document.getElementById("fold-devices").open = true;
          tab.scrollIntoView({ block: "center" });
          tab.focus({ preventScroll: true });
        });
      }
      box.append(link);
    }
    return box;
  }));
}

// ---------- Statistics ----------
// Hourly chart of the last 24 hours and the most blocked / visited sites. Loaded when the tab is opened.

const STATS_MINUTES = 5;

// While the tab is open and visible. Not while a list is unfolded: it would close under the reader.
setInterval(() => {
  const unfolded = [...document.querySelectorAll("#tab-stats button")].some((button) => button.textContent === t("stats.less"));
  if (document.hidden || document.getElementById("tab-stats").hidden || unfolded) return;
  Promise.all([loadStats(), loadActivity()]).catch(() => {}); // the shown numbers and their time stay
}, STATS_MINUTES * 60_000);

async function loadStats() {
  const data = await api("/api/stats");
  const note = document.getElementById("stats-note");
  note.textContent = data.logging_disabled ? t("panel.logging.off") : t("stats.note", { total: formatNumber(data.total), blocked: formatNumber(data.blocked) });

  const chart = document.getElementById("stats-chart");
  chart.classList.toggle("still", chart.childElementCount > 0); // the bars only grow the first time
  chart.replaceChildren();
  document.getElementById("stats-updated").textContent = data.logging_disabled ? "" : t("stats.updated", { time: formatUntil(new Date()), minutes: STATS_MINUTES });
  const max = Math.max(1, ...data.hours.map((h) => h.allowed + h.blocked));
  for (const hour of data.hours) {
    const bar = document.createElement("div");
    bar.className = "stats-bar";
    bar.style.setProperty("--i", chart.childElementCount);
    const label = new Intl.DateTimeFormat(locale(), { hour: "2-digit", minute: "2-digit" }).format(new Date(hour.start));
    bar.title = `${label} · ${t("stats.allowed")}: ${formatNumber(hour.allowed)} · ${t("stats.blockedlabel")}: ${formatNumber(hour.blocked)}`;
    const allowed = document.createElement("span");
    allowed.className = "bar-allowed";
    allowed.style.height = `${(hour.allowed / max) * 100}%`;
    const blocked = document.createElement("span");
    blocked.className = "bar-blocked";
    blocked.style.height = `${(hour.blocked / max) * 100}%`;
    bar.append(blocked, allowed);
    chart.append(bar);
  }

  if (!data.logging_disabled && data.hours_kept < 24) note.textContent += ` ${t("stats.kept", { hours: data.hours_kept })}`;
  const reason = (name) => data.reasons.find((r) => r.reason === name)?.count || 0;
  document.getElementById("stats-cards").replaceChildren(...[
    [formatNumber(data.total), "stats.card.total"],
    [`${formatNumber(data.blocked)} (${formatShare(data.blocked, data.total)})`, "stats.card.blocked"],
    [formatNumber(reason("threats")), "stats.card.threats"],
    [formatNumber(reason("adult")), "stats.card.adult"],
    [formatNumber(data.safe_search), "stats.card.safe"],
    [data.average_ms === null ? "–" : `${formatNumber(data.average_ms)} ms`, "stats.card.speed"],
  ].map(([value, label]) => {
    const card = document.createElement("div");
    card.className = "stats-card";
    const number = document.createElement("b");
    number.textContent = value;
    const text = document.createElement("span");
    text.textContent = t(label);
    card.append(number, text);
    return card;
  }));

  const sites = (items) => items.map((item) => ({ name: item.domain, count: item.count }));
  renderTop("stats-top-blocked", sites(data.top_blocked), data.blocked, true);
  renderTop("stats-top-queried", sites(data.top_queried), data.total);
  renderTop("stats-reasons", data.reasons.map((r) => ({ name: t(`stats.reason.${r.reason}`), count: r.count })), data.blocked, true);
  renderTop("stats-devices", data.devices.map((device) => ({
    name: device.this ? t("devices.this") : device.name || device.ip,
    note: [device.name && !device.this ? device.ip : "", t("stats.device.blocked", { count: formatNumber(device.blocked) })].filter(Boolean).join(" · "),
    count: device.count,
  })), data.total);
  document.getElementById("stats-servers-box").hidden = !data.servers.length;
  renderTop("stats-servers", data.servers.map((s) => ({ name: s.server, note: t("stats.server.speed", { ms: formatNumber(s.average_ms) }), count: s.count })),
    data.servers.reduce((sum, s) => sum + s.count, 0));
}

const formatShare = (part, whole) => new Intl.NumberFormat(locale(), { style: "percent", maximumFractionDigits: 1 }).format(whole ? part / whole : 0);
const TOP_SHOWN = 5;

// total: what the percentage and bar are a share of. The first 5 rows are visible, "Show more" opens the rest.
function renderTop(id, items, total, blocked = false, all = false) {
  const list = document.getElementById(id);
  list.replaceChildren();
  if (!items.length) {
    const li = document.createElement("li");
    li.className = "muted";
    li.textContent = t("stats.empty");
    list.append(li);
    return;
  }
  for (const item of all ? items : items.slice(0, TOP_SHOWN)) {
    const li = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = item.name;
    if (item.note) {
      const note = document.createElement("small");
      note.textContent = item.note;
      name.append(note);
    }
    const count = document.createElement("span");
    count.className = "stats-count";
    count.textContent = `${formatNumber(item.count)} (${formatShare(item.count, total)})`;
    const share = document.createElement("span");
    share.className = `stats-share${blocked ? " blocked" : ""}`;
    share.append(document.createElement("i"));
    share.firstChild.style.width = `${total ? (item.count / total) * 100 : 0}%`;
    li.append(name, count, share);
    list.append(li);
  }
  if (items.length > TOP_SHOWN) {
    const li = document.createElement("li");
    const more = document.createElement("button");
    more.type = "button";
    more.className = "btn btn-ghost btn-sm allow-view";
    more.textContent = t(all ? "stats.less" : "stats.more");
    more.addEventListener("click", () => renderTop(id, items, total, blocked, !all));
    li.append(more);
    list.append(li);
  }
}

document.querySelector('.tab[data-tab="stats"]').addEventListener("click", () => {
  loadStats().catch((error) => (document.getElementById("stats-note").textContent = error.message));
});

document.getElementById("stats-refresh").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  await loadStats().catch((error) => (document.getElementById("stats-note").textContent = error.message));
  button.disabled = false;
});

// all: all profiles and AdGuard Home's own statistics (admin only)
function bindStatsReset(id, path, question, done) {
  document.getElementById(id).addEventListener("click", async (event) => {
    if (!confirm(t(question))) return;
    const button = event.currentTarget;
    const statsState = document.getElementById("stats-state");
    button.disabled = true;
    try {
      await api(path, { method: "POST" });
      await Promise.all([loadStats(), loadActivity()]);
      statsState.textContent = t(done);
    } catch (error) {
      statsState.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}

bindStatsReset("stats-reset", "/api/stats/reset", "stats.reset.confirm", "stats.reset.done");
bindStatsReset("stats-reset-all", "/api/stats/reset-all", "stats.resetall.confirm", "stats.resetall.done");

// ---------- Is it working? ----------
// The latest DNS request from the profile's devices: within the last 15 minutes means the protection works

const STATUS_RECENT_MS = 15 * 60 * 1000;

async function loadStatus() {
  const box = document.getElementById("setup-status");
  const data = await api("/api/status");
  if (data.logging_disabled) {
    box.textContent = t("status.logging_off");
    box.dataset.state = "unknown";
    return;
  }
  if (!data.last_seen) {
    box.textContent = t("status.none");
    box.dataset.state = "off";
    return;
  }
  const ago = Date.now() - Date.parse(data.last_seen);
  box.textContent = ago < STATUS_RECENT_MS ? t("status.on", { time: formatLeft(Math.max(ago, 60000)) }) : t("status.idle", { time: formatUntil(new Date(data.last_seen)) });
  box.dataset.state = ago < STATUS_RECENT_MS ? "on" : "idle";
}

// ---------- Devices at home (admin only) ----------
// Devices seen by AdGuard are assigned to a profile by IP; the others use the main profile

const homeProfiles = [];

function profileSelect(select, selected) {
  select.replaceChildren(...homeProfiles.map((p) => new Option(p.id ? p.name : t("profiles.me"), p.id)));
  select.value = selected;
}

async function loadDevices() {
  const { devices } = await api("/api/devices");
  document.getElementById("device-list").replaceChildren(...devices.map((device) => {
    const li = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = device.name || (device.this ? t("devices.this") : device.ip);
    const small = document.createElement("small");
    small.textContent = label.textContent === device.ip ? "" : device.ip;
    label.append(small);
    const select = document.createElement("select");
    select.className = "service-search";
    select.setAttribute("aria-label", device.ip);
    profileSelect(select, device.profile);
    select.addEventListener("change", () => assignDevice(device.ip, Number(select.value)));
    li.append(label, select);
    return li;
  }));
}

async function assignDevice(ip, profile) {
  const note = document.getElementById("device-state");
  note.textContent = t("panel.saving");
  try {
    await api("/api/devices", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ip, profile }) });
    note.textContent = t("panel.saved");
    document.getElementById("device-ip").value = "";
  } catch (error) {
    note.textContent = error.message;
  }
  await loadDevices().catch((error) => (note.textContent = error.message));
}

document.getElementById("device-form").addEventListener("submit", (event) => {
  event.preventDefault();
  assignDevice(document.getElementById("device-ip").value, Number(document.getElementById("device-profile").value));
});

// ---------- Shared blocklists (end of the panel) ----------

let sharedTimer = 0;

async function loadSharedLists() {
  clearTimeout(sharedTimer);
  const lists = await api("/api/blocklists");
  // Lists are still being downloaded: look again
  if (lists.some((list) => list.pending)) sharedTimer = setTimeout(() => loadSharedLists().catch(() => {}), 10_000);
  const box = document.getElementById("shared-list");
  if (!lists.length) {
    const empty = document.createElement("li");
    empty.textContent = t("lists.panel.empty");
    box.replaceChildren(empty);
    return;
  }
  // Lists that are on come first
  lists.sort((a, b) => b.enabled - a.enabled);
  box.replaceChildren(...lists.map((list) => {
    const li = document.createElement("li");
    const label = document.createElement("span");
    label.className = "shared-name";
    label.textContent = list.name;
    const small = document.createElement("small");
    small.textContent = list.pending ? t("lists.panel.pending") : !list.enabled ? t("lists.panel.off") : [
      list.rules && t("lists.panel.rules", { count: list.rules.toLocaleString(locale()) }),
      list.updated && t("lists.panel.updated", { time: formatUntil(new Date(list.updated)) }),
    ].filter(Boolean).join(" · ");
    label.append(small);
    const actions = document.createElement("span");
    actions.className = "shared-actions";
    if (list.mine) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn btn-ghost btn-sm";
      remove.textContent = t("lists.panel.delete");
      remove.setAttribute("aria-label", `${t("lists.panel.delete")}: ${list.name}`);
      remove.addEventListener("click", () => {
        if (confirm(t("lists.panel.confirm", { name: list.name }))) changeSharedList(`?url=${encodeURIComponent(list.url)}`, "DELETE");
      });
      actions.append(remove);
    }
    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.className = "switch";
    toggle.setAttribute("role", "switch");
    toggle.setAttribute("aria-label", list.name);
    toggle.checked = list.enabled;
    toggle.disabled = list.pending;
    toggle.addEventListener("change", () => changeSharedList("", "PUT", { url: list.url, enabled: toggle.checked }));
    actions.append(toggle);
    li.append(label, actions);
    return li;
  }));
}

async function changeSharedList(query, method, body) {
  const section = document.getElementById("shared-lists");
  const note = document.getElementById("shared-state");
  // No second change while AdGuard is downloading the list
  section.inert = true;
  note.textContent = t("panel.saving");
  let ok = false;
  try {
    await api(method === "POST" ? "/api/setup/blocklists" : `/api/blocklists${query}`, {
      method, ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
    note.textContent = t("panel.saved");
    ok = true;
  } catch (error) {
    note.textContent = error.message;
  }
  await loadSharedLists().catch((error) => (note.textContent = error.message));
  section.inert = false;
  return ok;
}

document.getElementById("shared-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = document.getElementById("shared-url");
  const url = input.value.trim();
  if (url && (await changeSharedList("", "POST", { url }))) input.value = "";
});

// ---------- One-click update ----------
// The lists and AdGuard Home are updated in the background, the page can be closed

let updateTimer = 0;
let listsClicked = false;

async function loadUpdate() {
  clearTimeout(updateTimer);
  const el = (id) => document.getElementById(id);
  const info = await api("/api/update");
  const adguard = info.adguard;
  const updating = adguard?.state === "updating";
  const running = info.lists_running || updating;

  el("update-lists").textContent = t("update.lists", { time: info.lists_at ? formatUntil(new Date(info.lists_at)) : "–" });
  el("update-now").disabled = running;
  el("update-now").textContent = t(info.lists_running ? "update.running" : "update.now");
  if (info.lists_running) el("update-state").textContent = t("update.lists.wait");
  else if (listsClicked) {
    el("update-state").textContent = t(info.lists_failed ? "update.lists.failed" : "update.lists.done");
    listsClicked = false;
  }

  el("update-adguard").textContent = adguard
    ? t(`update.adguard.${adguard.state}`, { version: adguard.version || "–", latest: adguard.latest || "–" })
    : t("update.adguard.missing");
  el("update-command").hidden = Boolean(adguard);
  el("update-bar").hidden = !updating;
  el("update-adguard-now").hidden = !adguard;
  el("update-adguard-now").disabled = running;
  el("update-adguard-now").textContent = t(updating ? "update.running" : "update.adguard.now");
  el("update-adguard-state").textContent = updating ? t("update.wait") : "";

  // Requests can fail while AdGuard restarts, try again
  if (running) updateTimer = setTimeout(retryUpdate, 3000);
}

function retryUpdate() {
  loadUpdate().catch(() => (updateTimer = setTimeout(retryUpdate, 3000)));
}

// The blocklists and AdGuard Home each have their own button
for (const [buttonId, noteId, what] of [["update-now", "update-state", "lists"], ["update-adguard-now", "update-adguard-state", "adguard"]]) {
  document.getElementById(buttonId).addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await api(`/api/update/${what}`, { method: "POST" });
      listsClicked = what === "lists";
      await loadUpdate();
    } catch (error) {
      document.getElementById(noteId).textContent = error.message;
      button.disabled = false;
    }
  });
}

// ---------- Certificate ----------
// Renews by itself with a Cloudflare token. Without one, "Renew now" opens the domain page, where the records are added by hand

let certTimer = 0;
let certClicked = false;

async function loadCertificate() {
  clearTimeout(certTimer);
  const el = (id) => document.getElementById(id);
  const info = await api("/api/certificate");
  const running = Boolean(info.job) && !["done", "error"].includes(info.job.state);
  el("cert-info").textContent = info.domain ? t("cert.days", { domain: info.domain, days: info.days_left ?? "–" }) : t("cert.none");
  el("cert-form").hidden = !info.domain;
  el("cert-auto").checked = info.auto;
  el("cert-token").placeholder = info.has_token ? t("cert.token.saved") : "";
  el("cert-now").disabled = running;
  el("cert-now").dataset.manual = info.has_token ? "" : "1";
  if (running) el("cert-state").textContent = t("cert.running");
  else if (info.job?.state === "error") el("cert-state").textContent = t(`error.${info.job.error}`);
  else if (certClicked) el("cert-state").textContent = t("cert.done");
  if (running) certTimer = setTimeout(() => loadCertificate().catch(() => {}), 4000);
  else certClicked = false;
  if (!running && info.problem) showCertProblem(info);
}

const CERT_SNOOZE = "cert-later-until";

function showCertProblem(info) {
  const dialog = document.getElementById("cert-dialog");
  if (dialog.open || Number(localStorage.getItem(CERT_SNOOZE)) > Date.now()) return;
  const parts = [t(`cert.problem.${info.problem}`, { domain: info.domain, days: info.days_left ?? "–" })];
  if (info.problem === "failed") parts.push(t(`error.${info.problem_code}`), t("cert.days", { domain: info.domain, days: info.days_left ?? "–" }));
  document.getElementById("cert-dialog-text").textContent = parts.join(" ");
  dialog.showModal();
}

document.getElementById("cert-later").addEventListener("click", () => {
  localStorage.setItem(CERT_SNOOZE, Date.now() + 24 * 60 * 60 * 1000);
  document.getElementById("cert-dialog").close();
});

document.getElementById("cert-renew").addEventListener("click", () => {
  document.getElementById("cert-dialog").close();
  document.querySelector('[data-tab="setup"]').click();
  document.getElementById("maintenance").open = true;
  document.getElementById("cert").scrollIntoView({ block: "center" });
  document.getElementById("cert-now").click();
});

async function saveCertificate() {
  const token = document.getElementById("cert-token");
  const state = document.getElementById("cert-state");
  state.textContent = t("panel.saving");
  try {
    await api("/api/certificate", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ auto: document.getElementById("cert-auto").checked, token: token.value.trim() || null }) });
    token.value = "";
    await loadCertificate();
    state.textContent = t("panel.saved");
  } catch (error) {
    state.textContent = error.message;
  }
}

document.getElementById("cert-form").addEventListener("submit", (event) => {
  event.preventDefault();
  saveCertificate();
});

document.getElementById("cert-now").addEventListener("click", async ({ currentTarget: button }) => {
  if (button.dataset.manual) return location.assign("index.html#domain");
  button.disabled = true;
  try {
    await api("/api/certificate/renew", { method: "POST" });
    certClicked = true;
    await loadCertificate();
  } catch (error) {
    document.getElementById("cert-state").textContent = error.message;
    button.disabled = false;
  }
});

document.getElementById("logout").addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST" }).catch(() => {});
  location.replace("login.html");
});

// ---------- Setup ----------
// The profile's DNS addresses and setup steps for each device

const dnsAddresses = {};

function renderDns(dns) {
  Object.assign(dnsAddresses, dns);
  document.getElementById("setup-plain").hidden = Boolean(dns.doh);
  document.querySelectorAll("[data-encrypted]").forEach((el) => (el.hidden = !dns.doh));
  document.querySelectorAll("[data-dns]").forEach((el) => {
    // Not empty when the server's IP isn't known yet
    el.textContent = dns[el.dataset.dns] || "–";
  });
  showGuide(guideDevice);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Without clipboard permission, use the old method
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

document.querySelectorAll(".copy-btn").forEach((button) => {
  button.addEventListener("click", async () => {
    const value = dnsAddresses[button.dataset.copy];
    if (!value || !(await copyText(value))) return;
    button.textContent = t("setup.copied");
    clearTimeout(button.resetTimer);
    button.resetTimer = setTimeout(() => (button.textContent = t("setup.copy")), 1600);
  });
});

let guideDevice = detectDevice();

function showGuide(device) {
  guideDevice = device;
  renderGuide(document.getElementById("device-guide"), device, dnsAddresses);
}

// The user's own device is preselected when the panel opens
function detectDevice() {
  const ua = navigator.userAgent;
  // iPads identify as a Mac, the touch screen tells them apart
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  if (/Macintosh/.test(ua)) return "mac";
  if (/Windows/.test(ua)) return "windows";
  if (/Linux/.test(ua)) return "linux";
  return "ios";
}

document.querySelectorAll("[data-device]").forEach((chip) => {
  chip.addEventListener("click", () => showGuide(chip.dataset.device));
});
showGuide(guideDevice);

// ---------- Statistics and site lists ----------

function renderSites(listId, items, emptyText) {
  const list = document.getElementById(listId);
  list.replaceChildren();

  if (!items.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = emptyText;
    list.append(empty);
    return;
  }

  for (const item of items) {
    const li = document.createElement("li");
    li.className = item.blocked ? "blocked" : "allowed";

    const time = document.createElement("span");
    time.className = "site-time";
    time.textContent = timeFormat.format(new Date(item.time));

    const domain = document.createElement("span");
    domain.className = "site-domain";
    domain.textContent = item.domain;

    const tag = document.createElement("span");
    tag.className = "site-tag";
    tag.textContent = t(item.blocked ? "panel.site.blocked" : "panel.site.allowed");

    li.append(time, domain, tag);
    list.append(li);
  }
}

function showLoggingOff() {
  for (const id of ["stat-total", "stat-blocked"]) {
    document.getElementById(id).textContent = "–";
    delete document.getElementById(id).dataset.value;
  }
  document.getElementById("stat-tank").style.setProperty("--fill", 0);
  document.getElementById("stat-rate").textContent = "";
  renderSites("recent-list", [], t("panel.logging.off"));
  renderSites("blocked-list", [], t("panel.logging.off"));
}

// Numbers count up to their value
function countTo(id, value) {
  const el = document.getElementById(id);
  const from = Number(el.dataset.value) || 0;
  el.dataset.value = value;
  if (REDUCED || from === value || document.hidden) {
    el.textContent = formatNumber(value);
    return;
  }
  const start = performance.now();
  const tick = (now) => {
    if (Number(el.dataset.value) !== value) return; // a newer value or the history was turned off
    const part = Math.min(1, Math.max(0, (now - start) / 900));
    el.textContent = formatNumber(Math.round(from + (value - from) * (1 - (1 - part) ** 3)));
    if (part < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

async function loadActivity() {
  if (state.loggingDisabled) {
    showLoggingOff();
    return;
  }
  const data = await api("/api/activity");
  countTo("stat-total", data.total);
  countTo("stat-blocked", data.blocked);
  document.getElementById("stat-tank").style.setProperty("--fill", data.total ? data.blocked / data.total : 0);
  document.getElementById("stat-rate").textContent = data.total ? `· ${formatPercent(data.blocked / data.total)}` : "";
  renderSites("recent-list", data.recent, t("panel.recent.empty"));
  renderSites("blocked-list", data.recent_blocked, t("panel.blocked.empty"));
}

// ---------- Blocking services ----------
// The list is drawn once. The filter and search only hide and show rows.

function renderGroups(groups) {
  const box = document.getElementById("service-groups");
  for (const group of [{ id: "all" }, ...groups]) {
    const chip = document.createElement("button");
    chip.className = "chip";
    chip.textContent = group.id === "all" ? t("panel.services.all") : t(`group.${group.id}`);
    chip.setAttribute("aria-pressed", group.id === state.group);
    chip.addEventListener("click", () => {
      state.group = group.id;
      box.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", c === chip));
      filterServices();
      updateGroupButton();
    });
    box.append(chip);
  }
}

function renderServices() {
  const list = document.getElementById("service-list");
  const fragment = document.createDocumentFragment();

  for (const service of state.services) {
    const li = document.createElement("li");
    li.dataset.group = service.group;
    li.dataset.name = service.name.toLocaleLowerCase(currentLang());

    const label = document.createElement("label");
    label.className = "service";

    const icon = document.createElement("img");
    icon.src = `data:image/svg+xml;base64,${service.icon}`;
    icon.alt = "";
    icon.loading = "lazy";
    icon.decoding = "async";

    const name = document.createElement("span");
    name.textContent = service.name;

    const lock = document.createElement("span");
    lock.className = "service-lock";
    lock.hidden = true;

    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.className = "switch";
    toggle.dataset.id = service.id;
    toggle.setAttribute("aria-label", t("panel.services.block.aria", { name: service.name }));

    label.append(icon, name, lock, toggle);
    li.append(label);
    fragment.append(li);
  }

  const empty = document.createElement("li");
  empty.className = "empty";
  empty.id = "service-empty";
  empty.textContent = t("panel.services.none");
  empty.hidden = true;
  fragment.append(empty);

  list.replaceChildren(fragment);
  updateServiceSwitches();
}

// A service locked by Focus or blocked by a schedule looks on and can't be turned off, with the time left / "Scheduled" next to it
function updateServiceSwitches() {
  const now = Date.now();
  document.querySelectorAll("#service-list .switch").forEach((toggle) => {
    const until = state.locked[toggle.dataset.id];
    const locked = until > now;
    const scheduled = state.scheduled.has(toggle.dataset.id);
    toggle.checked = locked || scheduled || state.blocked.has(toggle.dataset.id);
    toggle.disabled = locked || scheduled;
    const lock = toggle.previousElementSibling;
    lock.hidden = !locked && !scheduled;
    if (locked) lock.textContent = `${state.stoppable.has(toggle.dataset.id) ? "⏱" : "🔒"} ${t("focus.left", { time: formatLeft(until - now) })}`;
    else if (scheduled) lock.textContent = t("schedule.locked");
  });
}

// CDNs can't be blocked all at once: blocking Cloudflare would break most sites
const NO_GROUP_BLOCK = new Set(["all", "cdn"]);

function groupServices() {
  return state.services.filter((service) => service.group === state.group).map((service) => service.id);
}

// "Unblock all" if everything in the category is blocked, otherwise "Block all (n)"
function updateGroupButton() {
  const actions = document.getElementById("group-actions");
  actions.hidden = NO_GROUP_BLOCK.has(state.group);
  if (actions.hidden) return;
  const ids = groupServices();
  const allBlocked = ids.every((id) => state.blocked.has(id));
  const button = document.getElementById("group-block");
  button.textContent = allBlocked ? t("panel.services.unblockall") : t("panel.services.blockall", { n: ids.length });
  button.classList.toggle("btn-primary", !allBlocked);
  button.classList.toggle("btn-ghost", allBlocked);
}

document.getElementById("group-block").addEventListener("click", () => {
  const ids = groupServices();
  const allBlocked = ids.every((id) => state.blocked.has(id));
  // Services locked by Focus or a schedule stay on, and the server doesn't remove them either
  ids.forEach((id) => (allBlocked ? state.blocked.delete(id) : state.blocked.add(id)));
  updateServiceSwitches();
  updateGroupButton();
  saveServices();
});

function filterServices() {
  const search = state.search.toLocaleLowerCase(currentLang());
  let shown = 0;
  document.querySelectorAll("#service-list li[data-name]").forEach((li) => {
    const visible = (state.group === "all" || li.dataset.group === state.group) && li.dataset.name.includes(search);
    li.hidden = !visible;
    if (visible) shown++;
  });
  document.getElementById("service-empty").hidden = shown > 0;
}

// Changes are sent one after another, so an old list can't overwrite a newer one after quick clicks
let saveQueue = Promise.resolve();

function saveServices() {
  const saveState = document.getElementById("save-state");
  const blocked = [...state.blocked];
  saveState.textContent = t("panel.saving");

  saveQueue = saveQueue.then(async () => {
    try {
      await api("/api/services", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blocked }),
      });
      saveState.textContent = t("panel.saved");
    } catch (error) {
      saveState.textContent = error.message;
      // Set the switches back to the real state on the server
      const mine = await api("/api/services").catch(() => null);
      if (mine) {
        setServiceState(mine);
        updateServiceSwitches();
        updateGroupButton();
      }
    }
  });
}

document.getElementById("service-list").addEventListener("change", (event) => {
  const toggle = event.target;
  if (!toggle.matches(".switch")) return;
  toggle.checked ? state.blocked.add(toggle.dataset.id) : state.blocked.delete(toggle.dataset.id);
  updateGroupButton();
  saveServices();
});

function setServiceState(mine) {
  state.blocked = new Set(mine.blocked);
  state.locked = Object.fromEntries(Object.entries(mine.locked).map(([id, until]) => [id, Date.parse(until)]));
  state.scheduled = new Set(mine.scheduled || []);
  state.stoppable = new Set(mine.stoppable || []);
}

async function loadServices() {
  const [catalog, mine] = await Promise.all([api("/api/services/catalog"), api("/api/services")]);
  state.services = catalog.services;
  setServiceState(mine);
  renderGroups(catalog.groups);
  renderServices();
  renderFocusServices();
  renderFocusActive();
  renderScheduleRules();
}

let searchTimer;
document.getElementById("service-search").addEventListener("input", (event) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.search = event.target.value.trim();
    filterServices();
  }, 120);
});

// ---------- Own sites ----------
// The profile's block list ("Custom sites") and allow list ("Always allow"),
// only for this profile's devices. A site can't be in both lists.

const custom = { domains: [], tlds: [], allowed: [] };
const CUSTOM_KEYS = { block: "domains", tld: "tlds", allow: "allowed" };

function customBox(kind) {
  const box = document.querySelector(`[data-custom="${kind}"]`);
  return {
    kind,
    allow: kind === "allow",
    key: CUSTOM_KEYS[kind],
    prefix: kind === "tld" ? "." : "",
    note: { block: "custom.note", tld: "tld.note", allow: "allow.note" }[kind],
    empty: { block: "custom.empty", tld: "tld.empty", allow: "allow.empty" }[kind],
    form: box.querySelector("form"),
    input: box.querySelector("input"),
    list: box.querySelector(".custom-list"),
    state: box.querySelector(".save-state"),
    count: box.querySelector("[data-custom-count]"),
    noteEl: box.querySelector("[data-custom-note]"),
  };
}

const customBoxes = [customBox("block"), customBox("tld"), customBox("allow")];

function boxDomains(box) {
  return custom[box.key];
}

function renderCustomBox(box) {
  const domains = boxDomains(box);
  box.noteEl.textContent = t(box.note);
  box.count.textContent = domains.length || "";

  box.list.replaceChildren();
  if (!domains.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = t(box.empty);
    box.list.append(empty);
    return;
  }
  for (const domain of domains) {
    const li = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = box.prefix + domain;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn btn-ghost btn-sm";
    remove.textContent = t("custom.remove");
    remove.setAttribute("aria-label", t("custom.remove.aria", { domain: box.prefix + domain }));
    remove.addEventListener("click", () => removeCustom(box, domain, remove));
    li.append(name, remove);
    box.list.append(li);
  }
}

function renderCustom() {
  customBoxes.forEach(renderCustomBox);
}

async function loadCustom() {
  const data = await api("/api/custom-blocks");
  custom.domains = data.domains;
  custom.tlds = data.tlds;
  custom.allowed = data.allowed;
  renderCustom();
}

for (const box of customBoxes) {
  box.form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const value = box.input.value.trim();
    if (!value) return;
    box.form.querySelector("button").disabled = true;
    box.state.textContent = t("panel.saving");
    try {
      const result = await api("/api/custom-blocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: value, allow: box.allow, tld: box.kind === "tld" }),
      });
      custom[box.key] = [...custom[box.key], result.domain].sort();
      box.input.value = "";
      box.state.textContent = t("panel.saved");
    } catch (error) {
      box.state.textContent = error.message;
    }
    renderCustomBox(box);
  });
}

async function removeCustom(box, domain, button) {
  button.disabled = true;
  box.state.textContent = t("panel.saving");
  try {
    await api(`/api/custom-blocks/${encodeURIComponent(domain)}`, { method: "DELETE" });
    custom[box.key] = custom[box.key].filter((d) => d !== domain);
    box.state.textContent = t("panel.saved");
  } catch (error) {
    box.state.textContent = error.message;
  }
  renderCustomBox(box);
}

// ---------- DNS rewrites ----------
// Only the exact name is rewritten.

const rewrites = { list: [] };
const rewriteForm = document.getElementById("rewrite-form");
const rewriteDomain = document.getElementById("rewrite-domain");
const rewriteAnswer = document.getElementById("rewrite-answer");
const rewriteState = document.getElementById("rewrite-state");

function renderRewrites() {
  const list = document.getElementById("rewrite-list");
  document.getElementById("rewrite-count").textContent = rewrites.list.length || "";

  list.replaceChildren();
  if (!rewrites.list.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = t("rewrite.empty");
    list.append(empty);
    return;
  }
  for (const rule of rewrites.list) {
    const li = document.createElement("li");
    const name = document.createElement("span");
    name.dir = "ltr";
    name.textContent = `${rule.domain} → ${rule.answer}`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn btn-ghost btn-sm";
    remove.textContent = t("custom.remove");
    remove.setAttribute("aria-label", t("custom.remove.aria", { domain: rule.domain }));
    remove.addEventListener("click", () => removeRewrite(rule.domain, remove));
    li.append(name, remove);
    list.append(li);
  }
}

async function loadRewrites() {
  const data = await api("/api/rewrites");
  rewrites.list = data.rewrites;
  renderRewrites();
}

rewriteForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const domain = rewriteDomain.value.trim();
  const answer = rewriteAnswer.value.trim();
  if (!domain || !answer) return;
  rewriteForm.querySelector("button").disabled = true;
  rewriteState.textContent = t("panel.saving");
  try {
    const result = await api("/api/rewrites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ domain, answer }),
    });
    rewrites.list = [...rewrites.list, { domain: result.domain, answer: result.answer }].sort((a, b) => a.domain.localeCompare(b.domain));
    rewriteDomain.value = rewriteAnswer.value = "";
    rewriteState.textContent = t("panel.saved");
  } catch (error) {
    rewriteState.textContent = error.message;
  }
  renderRewrites();
});

async function removeRewrite(domain, button) {
  button.disabled = true;
  rewriteState.textContent = t("panel.saving");
  try {
    await api(`/api/rewrites/${encodeURIComponent(domain)}`, { method: "DELETE" });
    rewrites.list = rewrites.list.filter((rule) => rule.domain !== domain);
    rewriteState.textContent = t("panel.saved");
  } catch (error) {
    rewriteState.textContent = error.message;
  }
  renderRewrites();
}

// ---------- Focus mode ----------
// Blocks the chosen services for a set time. Can't be removed before the time is up; then the server removes the block itself.

const FOCUS_PRESETS = [
  { minutes: 30, value: 30, unit: "minute" },
  { minutes: 60, value: 1, unit: "hour" },
  { minutes: 180, value: 3, unit: "hour" },
  { minutes: 1440, value: 1, unit: "day" },
  { minutes: 10080, value: 1, unit: "week" },
];
const FOCUS_MAX_MINUTES = 30 * 24 * 60;
// locked: can't be turned off until the time is up (the default)
const focusPick = { selected: new Set(), preset: null, custom: false, locked: true };

function formatUnit(value, unit) {
  return new Intl.NumberFormat(locale(), { style: "unit", unit, unitDisplay: "short" }).format(value);
}

// Time left: "6 d 3 h" or "2 h 14 min"
function formatLeft(ms) {
  const total = Math.max(1, Math.ceil(ms / 60000));
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const minutes = total % 60;
  const parts = days ? [[days, "day"], [hours, "hour"]] : [[hours, "hour"], [minutes, "minute"]];
  return parts.filter(([value]) => value).map(([value, unit]) => formatUnit(value, unit)).join(" ");
}

// End time: only the time if it's today, otherwise date + time
function formatUntil(date) {
  const today = new Date().toDateString() === date.toDateString();
  const options = today ? { hour: "2-digit", minute: "2-digit" } : { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" };
  return new Intl.DateTimeFormat(locale(), options).format(date);
}

function serviceById(id) {
  return state.services.find((service) => service.id === id);
}

function serviceIcon(service) {
  const icon = document.createElement("img");
  icon.src = `data:image/svg+xml;base64,${service.icon}`;
  icon.alt = "";
  icon.decoding = "async";
  return icon;
}

function renderFocusActive() {
  const now = Date.now();
  const active = Object.entries(state.locked)
    .filter(([, until]) => until > now)
    .sort((a, b) => a[1] - b[1]);
  const list = document.getElementById("focus-list");
  list.replaceChildren();

  for (const [id, until] of active) {
    const service = serviceById(id);
    if (!service) continue;
    const li = document.createElement("li");
    const name = document.createElement("span");
    name.className = "focus-name";
    name.textContent = service.name;
    const stoppable = state.stoppable.has(id);
    const left = document.createElement("span");
    left.className = "focus-left";
    left.textContent = `${stoppable ? "⏱" : "🔒"} ${t("focus.left", { time: formatLeft(until - now) })}`;
    const end = document.createElement("span");
    end.className = "focus-until";
    end.textContent = t("focus.until", { time: formatUntil(new Date(until)) });
    li.append(serviceIcon(service), name, left, end);
    if (stoppable) {
      const stop = document.createElement("button");
      stop.type = "button";
      stop.className = "btn btn-ghost btn-sm";
      stop.textContent = t("focus.stop");
      stop.addEventListener("click", () => stopFocus(id, stop));
      li.append(stop);
    }
    list.append(li);
  }
  document.getElementById("focus-active").hidden = !list.children.length;
}

async function stopFocus(id, button) {
  const focusState = document.getElementById("focus-state");
  button.disabled = true;
  try {
    await api(`/api/focus/${encodeURIComponent(id)}`, { method: "DELETE" });
    setServiceState(await api("/api/services"));
    renderFocusActive();
    updateServiceSwitches();
  } catch (error) {
    focusState.textContent = error.message;
    button.disabled = false;
  }
}

function renderFocusServices() {
  renderPicker("focus-services", "focus-empty", focusPick.selected);
}

// Service list with check boxes (Focus mode and schedules)
function renderPicker(listId, emptyId, selected) {
  const fragment = document.createDocumentFragment();
  for (const service of state.services) {
    const li = document.createElement("li");
    li.dataset.name = service.name.toLocaleLowerCase(currentLang());

    const label = document.createElement("label");
    label.className = "service";
    const icon = serviceIcon(service);
    icon.loading = "lazy";
    const name = document.createElement("span");
    name.textContent = service.name;
    const check = document.createElement("input");
    check.type = "checkbox";
    check.className = "focus-check";
    check.dataset.id = service.id;
    check.checked = selected.has(service.id);

    label.append(icon, name, check);
    li.append(label);
    fragment.append(li);
  }

  const empty = document.createElement("li");
  empty.className = "empty";
  empty.id = emptyId;
  empty.textContent = t("panel.services.none");
  empty.hidden = true;
  fragment.append(empty);
  document.getElementById(listId).replaceChildren(fragment);
}

function bindPickerSearch(inputId, listId, emptyId) {
  let timer;
  document.getElementById(inputId).addEventListener("input", (event) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const search = event.target.value.trim().toLocaleLowerCase(currentLang());
      let shown = 0;
      document.querySelectorAll(`#${listId} li[data-name]`).forEach((li) => {
        li.hidden = !li.dataset.name.includes(search);
        if (!li.hidden) shown++;
      });
      document.getElementById(emptyId).hidden = shown > 0;
    }, 120);
  });
}

function renderFocusDurations() {
  const box = document.getElementById("focus-durations");
  const options = [...FOCUS_PRESETS.map((preset) => ({ ...preset, label: formatUnit(preset.value, preset.unit) })), { custom: true, label: t("focus.custom") }];

  for (const option of options) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.textContent = option.label;
    chip.setAttribute("aria-pressed", "false");
    chip.addEventListener("click", () => {
      focusPick.custom = Boolean(option.custom);
      focusPick.preset = option.custom ? null : option.minutes;
      box.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", c === chip));
      document.getElementById("focus-custom").hidden = !focusPick.custom;
      updateFocusButton();
    });
    box.append(chip);
  }
}

const focusFields = ["focus-days", "focus-hours", "focus-minutes"].map((id) => document.getElementById(id));

function focusMinutes() {
  if (!focusPick.custom) return focusPick.preset;
  const [days, hours, minutes] = focusFields.map((field) => Math.max(0, Math.floor(Number(field.value)) || 0));
  return days * 1440 + hours * 60 + minutes;
}

function updateFocusButton() {
  const minutes = focusMinutes();
  document.getElementById("focus-start").disabled = !focusPick.selected.size || !(minutes >= 1 && minutes <= FOCUS_MAX_MINUTES);
}

focusFields.forEach((field) => field.addEventListener("input", updateFocusButton));

// "Can you turn it off?": if locked, shows a warning and asks for confirmation before starting
document.querySelectorAll("#focus-lock .chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    focusPick.locked = chip.dataset.locked === "1";
    document.querySelectorAll("#focus-lock .chip").forEach((other) => other.setAttribute("aria-pressed", other === chip));
    document.getElementById("focus-warning").hidden = !focusPick.locked;
  });
});

document.getElementById("focus-services").addEventListener("change", (event) => {
  const check = event.target;
  if (!check.matches(".focus-check")) return;
  check.checked ? focusPick.selected.add(check.dataset.id) : focusPick.selected.delete(check.dataset.id);
  updateFocusButton();
  updateScheduleForm();
});

// Set time or schedule: choosing apps is shared, the steps below change
document.querySelectorAll(".mode-card").forEach((card) => {
  card.addEventListener("click", () => {
    document.querySelectorAll(".mode-card").forEach((other) => other.setAttribute("aria-pressed", other === card));
    document.getElementById("mode-timer").hidden = card.dataset.mode !== "timer";
    document.getElementById("mode-schedule").hidden = card.dataset.mode !== "schedule";
  });
});

bindPickerSearch("focus-search", "focus-services", "focus-empty");

const focusDialog = document.getElementById("focus-dialog");

document.getElementById("focus-start").addEventListener("click", () => {
  if (!focusPick.locked) return startFocus();
  const minutes = focusMinutes();
  const names = [...focusPick.selected].map((id) => serviceById(id)?.name || id);
  const apps = new Intl.ListFormat(locale(), { type: "conjunction" }).format(names);
  const until = formatUntil(new Date(Date.now() + minutes * 60000));
  document.getElementById("focus-dialog-title").textContent = t("focus.confirm", { apps, time: until });
  focusDialog.returnValue = "";
  focusDialog.showModal();
});

focusDialog.addEventListener("close", () => {
  if (focusDialog.returnValue === "ok") startFocus();
});

async function startFocus() {
  const focusState = document.getElementById("focus-state");
  const button = document.getElementById("focus-start");
  button.disabled = true;
  focusState.textContent = t("panel.saving");

  try {
    await api("/api/focus", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ services: [...focusPick.selected], minutes: focusMinutes(), locked: focusPick.locked }),
    });
    setServiceState(await api("/api/services"));
    focusPick.selected.clear();
    document.querySelectorAll("#focus-services .focus-check").forEach((check) => (check.checked = false));
    renderFocusActive();
    updateServiceSwitches();
    focusState.textContent = t("panel.saved");
  } catch (error) {
    focusState.textContent = error.message;
  } finally {
    updateFocusButton();
  }
}

renderFocusDurations();

// The time left is updated every 30 seconds. When it's up, the lock disappears on screen and the server removes the block.
// With schedules, the services blocked right now are loaded again from the server.
setInterval(async () => {
  if (!state.services.length) return;
  if (schedule.rules.length) {
    await refreshSchedule().catch(() => {});
  }
  renderFocusActive();
  updateServiceSwitches();
}, 30000);

// ---------- Schedules ----------
// The chosen services are blocked on the chosen days and hours. The time zone is set per account
// and taken from the browser on first use. The server applies the rules every 30 seconds.

// allow: the chosen services are open only during these hours
const schedule = { rules: [], timeZone: null, days: new Set(), locked: false, allow: false };
const DAY_PRESETS = [
  { key: "schedule.everyday", days: [0, 1, 2, 3, 4, 5, 6] },
  { key: "schedule.weekdays", days: [0, 1, 2, 3, 4] },
  { key: "schedule.weekends", days: [5, 6] },
];
const scheduleStart = document.getElementById("schedule-start");
const scheduleEnd = document.getElementById("schedule-end");

// 0 = Monday (1 January 2024 was a Monday)
function weekdayName(day) {
  return new Intl.DateTimeFormat(locale(), { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + day)));
}

function sameDays(a, b) {
  return a.length === b.length && a.every((day) => b.includes(day));
}

// "Weekdays · 22:00–07:00" or "Mon, Wed · all day"
function formatRuleTime(rule) {
  const preset = DAY_PRESETS.find((p) => sameDays(p.days, rule.days));
  const days = preset ? t(preset.key) : new Intl.ListFormat(locale(), { style: "short", type: "unit" }).format(rule.days.map(weekdayName));
  const time = `${days} · ${rule.start === rule.end ? t("schedule.allday") : `${rule.start}–${rule.end}`}`;
  return rule.allow ? t("schedule.allowed", { time }) : time;
}

function renderScheduleRules() {
  const list = document.getElementById("schedule-list");
  list.replaceChildren();
  document.getElementById("schedule-count").textContent = schedule.rules.length;
  document.getElementById("schedule-box").hidden = !schedule.rules.length;
  updateScheduleForm();

  for (const rule of schedule.rules) {
    const services = rule.services.map(serviceById).filter(Boolean);
    const li = document.createElement("li");
    li.classList.toggle("off", !rule.enabled);

    const icons = document.createElement("span");
    icons.className = "schedule-icons";
    icons.append(...services.slice(0, 4).map(serviceIcon));

    const text = document.createElement("span");
    text.className = "schedule-text";
    const names = document.createElement("span");
    names.className = "focus-name";
    names.textContent = new Intl.ListFormat(locale(), { type: "conjunction" }).format(services.map((service) => service.name));
    const when = document.createElement("span");
    when.className = "focus-until";
    when.textContent = formatRuleTime(rule);
    text.append(names, when);

    // A locked rule can't be turned off or deleted during its hours
    const on = document.createElement("span");
    on.className = "schedule-on";
    on.textContent = rule.locked_now ? t("schedule.lockednow") : t("schedule.on");
    on.hidden = !rule.active && !rule.locked_now;

    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.className = "switch";
    toggle.checked = rule.enabled;
    toggle.disabled = rule.locked_now;
    toggle.setAttribute("aria-label", t("schedule.toggle.aria"));
    toggle.addEventListener("change", () => saveRule(rule, toggle));

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn btn-ghost btn-sm";
    remove.textContent = t("schedule.delete");
    remove.setAttribute("aria-label", t("schedule.delete.aria"));
    remove.disabled = rule.locked_now;
    remove.addEventListener("click", () => deleteRule(rule, remove));
    if (rule.locked) names.textContent = `🔒 ${names.textContent}`;

    li.append(icons, text, on, toggle, remove);
    list.append(li);
  }
}

// Reloads the rules together with the services blocked right now (and the locks in the Services tab)
async function refreshSchedule() {
  const [data, mine] = await Promise.all([api("/api/schedules"), api("/api/services")]);
  schedule.rules = data.rules;
  setServiceState(mine);
  renderScheduleRules();
  updateServiceSwitches();
}

async function saveRule(rule, toggle) {
  const listState = document.getElementById("schedule-list-state");
  toggle.disabled = true;
  listState.textContent = t("panel.saving");
  try {
    await api(`/api/schedules/${rule.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ services: rule.services, days: rule.days, start: rule.start, end: rule.end, enabled: toggle.checked, locked: rule.locked, allow: rule.allow }),
    });
    await refreshSchedule();
    listState.textContent = t("panel.saved");
  } catch (error) {
    toggle.checked = !toggle.checked;
    listState.textContent = error.message;
  } finally {
    toggle.disabled = false;
  }
}

async function deleteRule(rule, button) {
  const listState = document.getElementById("schedule-list-state");
  button.disabled = true;
  listState.textContent = t("panel.saving");
  try {
    await api(`/api/schedules/${rule.id}`, { method: "DELETE" });
    await refreshSchedule();
    listState.textContent = t("panel.saved");
  } catch (error) {
    button.disabled = false;
    listState.textContent = error.message;
  }
}

function renderScheduleDays() {
  const presets = document.getElementById("schedule-presets");
  for (const preset of DAY_PRESETS) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.dataset.days = preset.days.join(",");
    chip.textContent = t(preset.key);
    chip.addEventListener("click", () => {
      schedule.days = new Set(preset.days);
      updateScheduleForm();
    });
    presets.append(chip);
  }

  const box = document.getElementById("schedule-days");
  for (let day = 0; day < 7; day++) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.dataset.day = day;
    chip.textContent = weekdayName(day);
    chip.addEventListener("click", () => {
      schedule.days.has(day) ? schedule.days.delete(day) : schedule.days.add(day);
      updateScheduleForm();
    });
    box.append(chip);
  }
}

function updateScheduleForm() {
  const days = [...schedule.days];
  document.querySelectorAll("#schedule-days .chip").forEach((chip) => chip.setAttribute("aria-pressed", schedule.days.has(Number(chip.dataset.day))));
  document.querySelectorAll("#schedule-presets .chip").forEach((chip) => chip.setAttribute("aria-pressed", sameDays(chip.dataset.days.split(",").map(Number), days)));
  document.getElementById("schedule-add").disabled = !focusPick.selected.size || !schedule.days.size || !scheduleStart.value || !scheduleEnd.value;
}

[scheduleStart, scheduleEnd].forEach((field) => field.addEventListener("input", updateScheduleForm));

document.querySelectorAll("#schedule-lock .chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    schedule.locked = chip.dataset.locked === "1";
    document.querySelectorAll("#schedule-lock .chip").forEach((other) => other.setAttribute("aria-pressed", other === chip));
  });
});

document.querySelectorAll("#schedule-mode .chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    schedule.allow = chip.dataset.allow === "1";
    document.querySelectorAll("#schedule-mode .chip").forEach((other) => other.setAttribute("aria-pressed", other === chip));
  });
});

// Asks for confirmation before adding a locked rule
const scheduleDialog = document.getElementById("schedule-dialog");

document.getElementById("schedule-add").addEventListener("click", () => {
  if (!schedule.locked) return addSchedule();
  document.getElementById("schedule-confirm-note").textContent = t(schedule.allow ? "schedule.confirm.note.allow" : "schedule.confirm.note");
  scheduleDialog.returnValue = "";
  scheduleDialog.showModal();
});

scheduleDialog.addEventListener("close", () => {
  if (scheduleDialog.returnValue === "ok") addSchedule();
});

async function addSchedule() {
  const scheduleState = document.getElementById("schedule-state");
  const button = document.getElementById("schedule-add");
  button.disabled = true;
  scheduleState.textContent = t("panel.saving");
  try {
    await api("/api/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        services: [...focusPick.selected],
        days: [...schedule.days].sort(),
        start: scheduleStart.value,
        end: scheduleEnd.value,
        locked: schedule.locked,
        allow: schedule.allow,
      }),
    });
    focusPick.selected.clear();
    schedule.days.clear();
    document.querySelectorAll("#focus-services .focus-check").forEach((check) => (check.checked = false));
    await refreshSchedule();
    scheduleState.textContent = t("panel.saved");
  } catch (error) {
    scheduleState.textContent = error.message;
  } finally {
    updateFocusButton();
    updateScheduleForm();
  }
}

// The list of time zones comes from the browser. If the account has none yet, the browser's is saved.
const tzSelect = document.getElementById("schedule-tz");

function renderTimeZones() {
  let zones = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
  zones = [...new Set([...zones, "UTC", schedule.timeZone].filter(Boolean))].sort();
  tzSelect.replaceChildren(...zones.map((zone) => new Option(zone.replaceAll("_", " "), zone)));
  tzSelect.value = schedule.timeZone || "UTC";
}

async function saveTimeZone(zone) {
  const data = await api("/api/me/time-zone", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ time_zone: zone }),
  });
  schedule.timeZone = data.time_zone;
}

tzSelect.addEventListener("change", async () => {
  const listState = document.getElementById("schedule-list-state");
  tzSelect.disabled = true;
  listState.textContent = t("panel.saving");
  try {
    await saveTimeZone(tzSelect.value);
    await refreshSchedule();
    listState.textContent = t("panel.saved");
  } catch (error) {
    tzSelect.value = schedule.timeZone || "UTC";
    listState.textContent = error.message;
  } finally {
    tzSelect.disabled = false;
  }
});

async function loadSchedules() {
  try {
    const data = await api("/api/schedules");
    schedule.rules = data.rules;
    schedule.timeZone = data.time_zone;
    if (!schedule.timeZone) {
      const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      // If the server doesn't know it, UTC stays and the user can choose from the list
      if (browserZone) await saveTimeZone(browserZone).catch(() => {});
    }
    if (state.services.length) renderScheduleRules();
  } finally {
    // The list isn't left empty even if the server can't be reached
    renderTimeZones();
    // The profiles' internet schedules show the time zone too, so draw them again once it's known
    loadKidsInternet().catch(() => {});
  }
}

renderScheduleDays();
updateScheduleForm();

// ---------- Settings ----------

const loggingToggle = document.getElementById("logging-disabled");
const parentalToggle = document.getElementById("parental-enabled");
const safebrowsingToggle = document.getElementById("safebrowsing-enabled");
const bypassToggle = document.getElementById("bypass-blocked");
const protectionToggle = document.getElementById("protection-enabled");
const rebindingToggle = document.getElementById("rebinding-blocked");
const riskyTldsToggle = document.getElementById("risky-tlds-blocked");
const idnToggle = document.getElementById("idn-blocked");
const gamblingToggle = document.getElementById("gambling-blocked");
const piracyToggle = document.getElementById("piracy-blocked");
const allowOnlyToggle = document.getElementById("allow-only");
const shortenerToggle = document.getElementById("shortener-blocked");
const SAFE_SEARCH_ENGINES = [
  { id: "google", name: "Google" },
  { id: "bing", name: "Bing" },
  { id: "yandex", name: "Yandex" },
  { id: "duckduckgo", name: "DuckDuckGo" },
  { id: "ecosia", name: "Ecosia" },
  { id: "pixabay", name: "Pixabay" },
  { id: "youtube", name: "YouTube", note: "settings.safesearch.youtube" },
];

// Draws a switch for each search engine and sends only the one that changed
function renderSafeSearch(current) {
  const list = document.getElementById("safe-search-engines");
  list.replaceChildren();

  for (const engine of SAFE_SEARCH_ENGINES) {
    const li = document.createElement("li");
    const label = document.createElement("label");
    label.className = "engine";

    const text = document.createElement("span");
    text.className = "setting-text";
    const name = document.createElement("span");
    name.textContent = engine.name;
    text.append(name);
    if (engine.note) {
      const note = document.createElement("span");
      note.className = "panel-note";
      note.textContent = t(engine.note);
      text.append(note);
    }

    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.className = "switch";
    toggle.checked = Boolean(current[engine.id]);
    toggle.setAttribute("aria-label", t("settings.safesearch.aria", { name: engine.name }));
    bindSetting(toggle, "safe_search", null, (value) => ({ [engine.id]: value }));

    label.append(text, toggle);
    li.append(label);
    list.append(li);
  }
}

// Internet of child / work profiles: switch, timer (⏱) and schedules (🌙). Main profile only.
const KID_TIMER_PRESETS = [
  { minutes: 30, value: 30, unit: "minute" },
  { minutes: 60, value: 1, unit: "hour" },
  { minutes: 120, value: 2, unit: "hour" },
];
let kidsTimer;

function kidsState(element) {
  return element.closest(".tab-panel").querySelector(".settings-state");
}

// Saves, then draws the list again (state and countdown come from the server)
async function kidsSave(element, url, options) {
  const state = kidsState(element);
  element.disabled = true;
  state.textContent = t("panel.saving");
  try {
    await api(url, { headers: { "Content-Type": "application/json" }, ...options });
    state.textContent = t("panel.saved");
  } catch (error) {
    state.textContent = error.message;
  }
  await loadKidsInternet().catch(() => {});
}

function kidButton(text, className = "btn btn-ghost btn-sm") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  return button;
}

function kidTimerForm(kid) {
  const form = document.createElement("div");
  form.className = "kid-form";
  form.hidden = true;
  const title = document.createElement("p");
  title.className = "panel-note";
  title.textContent = t("kids.timer.title");
  const chips = document.createElement("div");
  chips.className = "chips";
  const custom = document.createElement("div");
  custom.className = "focus-custom";
  custom.hidden = true;
  const hours = Object.assign(document.createElement("input"), { type: "number", min: 0, max: 168, value: 0, className: "service-search", inputMode: "numeric" });
  const minutes = Object.assign(document.createElement("input"), { type: "number", min: 0, max: 59, value: 0, className: "service-search", inputMode: "numeric" });
  const hoursLabel = document.createElement("label");
  hoursLabel.append(hours, ` ${t("focus.hours")}`);
  const minutesLabel = document.createElement("label");
  minutesLabel.append(minutes, ` ${t("focus.minutes")}`);
  const max = document.createElement("p");
  max.className = "panel-note";
  max.textContent = t("kids.timer.max");
  custom.append(hoursLabel, minutesLabel, max);

  const submit = kidButton(t("kids.turnoff"), "btn btn-primary btn-sm");
  submit.disabled = true;
  let picked = null;
  const pick = (chip, value) => {
    chips.querySelectorAll(".chip").forEach((other) => other.setAttribute("aria-pressed", other === chip));
    picked = value;
    custom.hidden = value !== "custom";
    update();
  };
  const total = () => (picked === "custom" ? Number(hours.value) * 60 + Number(minutes.value) : picked);
  const update = () => (submit.disabled = !(total() >= 1 && total() <= 7 * 1440));
  for (const preset of KID_TIMER_PRESETS) {
    const chip = kidButton(formatUnit(preset.value, preset.unit), "chip");
    chip.setAttribute("aria-pressed", "false");
    chip.addEventListener("click", () => pick(chip, preset.minutes));
    chips.append(chip);
  }
  const customChip = kidButton(t("focus.custom"), "chip");
  customChip.setAttribute("aria-pressed", "false");
  customChip.addEventListener("click", () => pick(customChip, "custom"));
  chips.append(customChip);
  [hours, minutes].forEach((field) => field.addEventListener("input", update));
  submit.addEventListener("click", () =>
    kidsSave(submit, `/api/profiles/${kid.id}/internet`, { method: "PUT", body: JSON.stringify({ off: true, minutes: total() }) }),
  );
  const actions = document.createElement("div");
  actions.className = "focus-actions";
  actions.append(submit);
  form.append(title, chips, custom, actions);
  return form;
}

function kidScheduleForm(kid) {
  const form = document.createElement("div");
  form.className = "kid-form";
  form.hidden = true;
  const days = new Set();
  const presets = document.createElement("div");
  presets.className = "chips";
  const dayBox = document.createElement("div");
  dayBox.className = "chips";
  const start = Object.assign(document.createElement("input"), { type: "time", value: "22:00", className: "service-search schedule-time" });
  const end = Object.assign(document.createElement("input"), { type: "time", value: "07:00", className: "service-search schedule-time" });
  const submit = kidButton(t("schedule.add"), "btn btn-primary btn-sm");

  const update = () => {
    dayBox.querySelectorAll(".chip").forEach((chip) => chip.setAttribute("aria-pressed", days.has(Number(chip.dataset.day))));
    presets.querySelectorAll(".chip").forEach((chip) => chip.setAttribute("aria-pressed", sameDays(chip.dataset.days.split(",").map(Number), [...days])));
    submit.disabled = !days.size || !start.value || !end.value;
  };
  for (const preset of DAY_PRESETS) {
    const chip = kidButton(t(preset.key), "chip");
    chip.dataset.days = preset.days.join(",");
    chip.addEventListener("click", () => {
      days.clear();
      preset.days.forEach((day) => days.add(day));
      update();
    });
    presets.append(chip);
  }
  for (let day = 0; day < 7; day++) {
    const chip = kidButton(weekdayName(day), "chip");
    chip.dataset.day = day;
    chip.addEventListener("click", () => {
      days.has(day) ? days.delete(day) : days.add(day);
      update();
    });
    dayBox.append(chip);
  }
  // The time zone is set per account and shared with the schedules in Focus mode
  const tzLabel = document.createElement("label");
  tzLabel.className = "schedule-tz";
  const tz = document.createElement("select");
  tz.className = "service-search";
  tz.replaceChildren(...[...tzSelect.options].map((option) => new Option(option.text, option.value)));
  tz.value = schedule.timeZone || "UTC";
  tz.addEventListener("change", async () => {
    const state = kidsState(tz);
    tz.disabled = true;
    state.textContent = t("panel.saving");
    try {
      await saveTimeZone(tz.value);
      renderTimeZones();
      await refreshSchedule().catch(() => {});
      state.textContent = t("panel.saved");
    } catch (error) {
      state.textContent = error.message;
    }
    await loadKidsInternet().catch(() => {});
  });
  tzLabel.append(`${t("schedule.tz")} `, tz);
  const tzNote = document.createElement("p");
  tzNote.className = "panel-note";
  tzNote.textContent = t("kids.tz.note");

  const times = document.createElement("div");
  times.className = "focus-custom";
  const from = document.createElement("label");
  from.append(`${t("schedule.from")} `, start);
  const to = document.createElement("label");
  to.append(`${t("schedule.to")} `, end);
  const note = document.createElement("p");
  note.className = "panel-note";
  note.textContent = t("schedule.overnight");
  times.append(from, to, note);
  [start, end].forEach((field) => field.addEventListener("input", update));
  submit.addEventListener("click", () =>
    kidsSave(submit, `/api/profiles/${kid.id}/internet-schedules`, {
      method: "POST",
      body: JSON.stringify({ days: [...days].sort(), start: start.value, end: end.value }),
    }),
  );
  const actions = document.createElement("div");
  actions.className = "focus-actions";
  actions.append(submit);
  form.append(presets, dayBox, times, tzLabel, tzNote, actions);
  update();
  return form;
}

function kidRow(kid) {
  const row = document.createElement("div");
  row.className = "kid-internet";
  const reason = kid.internet_off_reason;

  const label = document.createElement("label");
  label.className = "setting";
  const text = document.createElement("span");
  text.className = "setting-text";
  const title = document.createElement("span");
  title.className = "setting-title";
  title.textContent = t("settings.kids.on", { name: kid.name });
  text.append(title);
  // While off because of a schedule, the switch looks off and can't be changed: the rule must be deleted first
  const toggle = document.createElement("input");
  toggle.type = "checkbox";
  toggle.className = "switch";
  toggle.checked = !reason;
  toggle.disabled = reason === "schedule";
  toggle.addEventListener("change", () =>
    kidsSave(toggle, `/api/profiles/${kid.id}/internet`, { method: "PUT", body: JSON.stringify({ off: !toggle.checked }) }),
  );
  label.append(text, toggle);

  const status = document.createElement("ul");
  status.className = "kid-status";
  if (reason === "timer") {
    const li = document.createElement("li");
    const left = document.createElement("span");
    left.dataset.until = kid.internet_off_until;
    left.textContent = t("kids.left", { time: formatLeft(Date.parse(kid.internet_off_until) - Date.now()) });
    const on = kidButton(t("kids.turnon"));
    on.addEventListener("click", () => kidsSave(on, `/api/profiles/${kid.id}/internet`, { method: "PUT", body: JSON.stringify({ off: false }) }));
    li.append(left, on);
    status.append(li);
  }
  for (const rule of kid.internet_schedules) {
    const li = document.createElement("li");
    const when = document.createElement("span");
    when.textContent = `🌙 ${formatRuleTime(rule)} (${(schedule.timeZone || "UTC").replaceAll("_", " ")})`;
    const remove = kidButton(t("schedule.delete"));
    remove.setAttribute("aria-label", t("schedule.delete.aria"));
    remove.addEventListener("click", () => kidsSave(remove, `/api/profiles/${kid.id}/internet-schedules/${rule.id}`, { method: "DELETE" }));
    li.append(when, remove);
    status.append(li);
  }
  if (reason === "schedule") {
    const li = document.createElement("li");
    li.className = "kid-now";
    li.textContent = t("kids.schedoff");
    status.append(li);
  }

  const timerForm = kidTimerForm(kid);
  const scheduleForm = kidScheduleForm(kid);
  const buttons = document.createElement("div");
  buttons.className = "kid-actions";
  const timerButton = kidButton(t("kids.timer"));
  const scheduleButton = kidButton(t("kids.schedule"));
  timerButton.setAttribute("aria-expanded", "false");
  scheduleButton.setAttribute("aria-expanded", "false");
  // Only one form is open at a time
  const open = (form, button, other, otherButton) => {
    form.hidden = !form.hidden;
    other.hidden = true;
    button.setAttribute("aria-expanded", !form.hidden);
    otherButton.setAttribute("aria-expanded", "false");
  };
  timerButton.addEventListener("click", () => open(timerForm, timerButton, scheduleForm, scheduleButton));
  scheduleButton.addEventListener("click", () => open(scheduleForm, scheduleButton, timerForm, timerButton));
  buttons.append(timerButton, scheduleButton);

  row.append(label, buttons, status, timerForm, scheduleForm);
  return row;
}

async function loadKidsInternet() {
  if (PROFILE) return;
  const { profiles } = await api("/api/profiles");
  const kids = profiles.filter((p) => !p.private && (p.kind === "kid" || p.kind === "work"));
  document.getElementById("kids-internet-list").replaceChildren(...kids.map(kidRow));
  document.getElementById("kids-internet").hidden = !kids.length;

  // The countdown updates every 30 s; when the time is up, the list is loaded again from the server
  clearInterval(kidsTimer);
  if (kids.some((kid) => kid.internet_off_reason === "timer" || kid.internet_schedules.length)) {
    kidsTimer = setInterval(() => {
      const ended = [...document.querySelectorAll("#kids-internet-list [data-until]")].some((el) => {
        const left = Date.parse(el.dataset.until) - Date.now();
        el.textContent = t("kids.left", { time: formatLeft(left) });
        return left <= 0;
      });
      if (ended || document.querySelector("#kids-internet-list .kid-form:not([hidden])") === null) loadKidsInternet().catch(() => {});
    }, 30000);
  }
}

// Download the DNS records as CSV
document.getElementById("log-download").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const response = await fetch(withProfile("/api/activity/export"));
    if (!response.ok) throw new Error(tError((await response.json().catch(() => ({}))).detail));
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = `dns-log-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    alert(error.message);
  } finally {
    button.disabled = false;
  }
});

// ---------- How long records are kept (shared by all profiles) ----------

const logPeriod = document.getElementById("log-period");
const logHours = document.getElementById("log-hours");
let savedLogHours = 0;

function renderLogPeriod() {
  const custom = !LOG_PERIODS.includes(savedLogHours);
  logPeriod.replaceChildren(...LOG_PERIODS.map((hours) => new Option(formatPeriod(hours), hours)), new Option(t("logs.custom"), "custom"));
  logPeriod.value = custom ? "custom" : savedLogHours;
  logHours.value = savedLogHours;
  document.getElementById("log-custom").hidden = !custom;
}

async function loadLogPeriod() {
  savedLogHours = (await api("/api/logs")).hours;
  renderLogPeriod();
}

async function saveLogPeriod(hours) {
  const note = logPeriod.closest(".tab-panel").querySelector(".settings-state");
  if (!validHours(hours)) return (note.textContent = t("error.log_hours_invalid"));
  // Choosing a shorter time deletes older records for good
  if (hours < savedLogHours && !confirm(t("logs.shorter", { time: formatPeriod(hours) }))) return renderLogPeriod();
  note.textContent = t("panel.saving");
  try {
    await api("/api/logs", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hours }) });
    savedLogHours = hours;
    note.textContent = t("panel.saved");
  } catch (error) {
    note.textContent = error.message;
  }
  renderLogPeriod();
}

logPeriod.addEventListener("change", () => {
  if (logPeriod.value !== "custom") return saveLogPeriod(Number(logPeriod.value));
  document.getElementById("log-custom").hidden = false;
  logHours.focus();
});
document.getElementById("log-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!document.getElementById("log-custom").hidden) saveLogPeriod(Number(logHours.value));
});

async function loadSettings() {
  loadLogPeriod().catch(() => {});
  loadKidsInternet().catch(() => {});
  const data = await api("/api/settings");
  state.loggingDisabled = data.logging_disabled;
  loggingToggle.checked = data.logging_disabled;
  parentalToggle.checked = data.parental_enabled;
  safebrowsingToggle.checked = data.safebrowsing_enabled;
  bypassToggle.checked = data.bypass_blocked;
  protectionToggle.checked = data.protection_enabled;
  rebindingToggle.checked = data.rebinding_blocked;
  riskyTldsToggle.checked = data.risky_tlds_blocked;
  idnToggle.checked = data.idn_blocked;
  gamblingToggle.checked = data.gambling_blocked;
  piracyToggle.checked = data.piracy_blocked;
  allowOnlyToggle.checked = data.allow_only;
  shortenerToggle.checked = data.shortener_blocked;
  renderSafeSearch(data.safe_search);
}

// Changing a switch sends only that setting; on error the switch goes back
// If toPayload is given, it creates the value to send (e.g. a single engine for safe search)
function bindSetting(toggle, key, onSaved, toPayload = (value) => value) {
  toggle.addEventListener("change", async () => {
    const settingsState = toggle.closest(".tab-panel").querySelector(".settings-state");
    const value = toggle.checked;
    toggle.disabled = true;
    settingsState.textContent = t("panel.saving");

    try {
      await api("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: toPayload(value) }),
      });
      settingsState.textContent = t("panel.saved");
      if (onSaved) onSaved(value);
    } catch (error) {
      toggle.checked = !value;
      settingsState.textContent = error.message;
    } finally {
      toggle.disabled = false;
    }
  });
}

bindSetting(loggingToggle, "logging_disabled", (disabled) => {
  state.loggingDisabled = disabled;
  loadActivity().catch((error) => showError(error.message));
});
bindSetting(parentalToggle, "parental_enabled");
bindSetting(safebrowsingToggle, "safebrowsing_enabled");
bindSetting(bypassToggle, "bypass_blocked");
bindSetting(protectionToggle, "protection_enabled");
bindSetting(rebindingToggle, "rebinding_blocked");
bindSetting(riskyTldsToggle, "risky_tlds_blocked");
bindSetting(idnToggle, "idn_blocked");
bindSetting(gamblingToggle, "gambling_blocked");
bindSetting(piracyToggle, "piracy_blocked");
bindSetting(shortenerToggle, "shortener_blocked");
// The allow list is loaded again when this changes
bindSetting(allowOnlyToggle, "allow_only", () => loadCustom().catch(() => {}));

// ---------- Startup ----------

// The profile's owner (signed in with their own password): changes the password and can end the private mode
function showOwnPrivacy(profile) {
  const box = document.getElementById("own-privacy");
  const off = document.getElementById("own-privacy-off");
  const privacy = () => {
    document.getElementById("own-privacy-text").hidden = !profile.private;
    off.hidden = !profile.private;
  };
  const send = (path, options) => api(`${path}?profile=${profile.id}`, { headers: { "Content-Type": "application/json" }, ...options });
  box.hidden = false;
  privacy();
  document.getElementById("own-pin").addEventListener("click", async () => {
    const answer = await askPassword({ title: t("pin.own"), name: profile.name, old: true });
    if (!answer) return;
    try {
      await send("/api/me/pin", { method: "PUT", body: JSON.stringify({ old: answer.old, new: answer.next }) });
      alert(t("pin.own.done"));
    } catch (error) {
      alert(error.message);
    }
  });
  off.addEventListener("click", async () => {
    if (!confirm(t("privacy.off.confirm"))) return;
    try {
      await send("/api/me/privacy", { method: "DELETE" });
      profile.private = false;
      privacy();
    } catch (error) {
      alert(error.message);
    }
  });
}

async function loadPanel() {
  const list = await api("/api/profiles");
  // First start: the setup wizard comes first
  if (!list.setup_done) {
    location.replace("index.html");
    return;
  }
  const profile = list.profiles.find((p) => p.id === PROFILE);
  if (!profile || profile.locked) {
    location.href = "profiles.html";
    return;
  }
  renderHints(list.profiles);
  if (!list.admin && profile.can_edit) showOwnPrivacy(profile);
  if (profile.kind !== "main") {
    // Extra profile (child, work, other): its name is the title
    document.getElementById("panel-kicker").textContent = t(`panel.kind.${profile.kind}`);
    document.getElementById("greeting").textContent = profile.name;
  } else {
    document.getElementById("user-name").textContent = list.account_name;
  }
  // Children can see their own profile but can't change it
  if (!profile.can_edit) {
    document.body.classList.add("view-only");
    document.getElementById("panel-viewonly").hidden = false;
  }
  if (list.admin && !PROFILE) {
    homeProfiles.push(...list.profiles);
    profileSelect(document.getElementById("device-profile"), 0);
    document.getElementById("home-tools").hidden = false;
    document.getElementById("stats-reset-all").hidden = false;
    document.getElementById("shared-lists").hidden = false;
  }
  // Only the admin changes the setting that affects the whole home
  document.getElementById("log-form").hidden = !list.admin;
  const profileName = profile.kind === "main" ? list.account_name : profile.name;
  const profileLink = document.getElementById("profile-link");
  document.getElementById("profile-current").textContent = profileName;
  document.getElementById("profile-initial").textContent = [...profileName][0]?.toLocaleUpperCase() ?? "";
  profileLink.title = t("panel.switch");
  profileLink.setAttribute("aria-label", `${t("panel.switch")}: ${profileName}`);
  profileLink.hidden = !list.admin;
  renderDns(profile.dns);
  renderFaq(profile.dns.ip, { admin: list.admin && !PROFILE, edit: profile.can_edit });
  // The iPhone / Mac profile is also downloaded with the selected profile's address
  document.querySelectorAll('a[href^="/api/setup/"]').forEach((link) => (link.href = withProfile(link.getAttribute("href"))));
  document.getElementById("panel").hidden = false;

  const results = await Promise.allSettled([loadSettings().then(loadActivity), loadServices(), loadSchedules(), loadCustom(), loadRewrites(), list.admin && !PROFILE ? loadDevices() : null, list.admin && !PROFILE ? loadUpdate() : null, list.admin && !PROFILE ? loadCertificate() : null, list.admin && !PROFILE ? loadSharedLists() : null, loadStatus()]);
  const failed = results.find((r) => r.status === "rejected");
  if (failed) showError(failed.reason.message);
}

loadPanel().catch((error) => {
  document.getElementById("panel").hidden = false;
  showError(error.message);
});
