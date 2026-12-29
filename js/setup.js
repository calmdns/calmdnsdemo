// ---------- Setup wizard ----------
// Shown once on first start (setup_done on the server). Choices are saved in the "Getting things ready" step.
// Can be opened again later at index.html; the current settings are preselected and only changes are sent.

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

const LANGUAGES = [["en", "English", "Hello"], ["de", "Deutsch", "Hallo"], ["fr", "Français", "Bonjour"], ["es", "Español", "Hola"], ["it", "Italiano", "Ciao"], ["pt", "Português", "Olá"], ["ja", "日本語", "こんにちは"], ["ar", "العربية", "مرحبًا"]];
const ORDER = ["lang", "signup", "account", "address", "dns", "mode", "speed", "zone", "kids", "brands", "protect", "content", "lists", "logs", "apply", "domain", "connect", "done"];
const ICONS = {
  lang: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3.5 6 3.5 9s-.5 6-3.5 9c-3-3-3.5-6-3.5-9S9 6 12 3Z"/>',
  signup: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.500c0-4 3.3-6.5 7.5-6.500s7.5 2.5 7.5 6.5"/>',
  address: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3.500 6 3.500 9s-.500 6-3.500 9c-3-3-3.500-6-3.500-9S9 6 12 3Z"/>',
  domain: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3M12 14.500v2"/>',
  account: '<circle cx="8" cy="15" r="4.5"/><path d="m11.2 11.8 8.3-8.300M16 7l3 3M13.5 9.500l2 2"/>',
  dns: '<rect x="4" y="4" width="16" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="16" height="6.5" rx="1.8"/><path d="M7.5 7.3h.01M7.5 16.8h.01M11 7.3h5.5M11 16.8h5.5"/>',
  mode: '<circle cx="5" cy="12" r="2"/><circle cx="19" cy="5.5" r="2"/><circle cx="19" cy="12" r="2"/><circle cx="19" cy="18.5" r="2"/><path d="M7 12h10M6.8 11.2 17.2 6.2M6.8 12.8l10.4 5"/>',
  speed: '<path d="M4.6 18a9 9 0 1 1 14.8 0M12 13l4-4.5"/><circle cx="12" cy="13" r="1.4"/>',
  zone: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  kids: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17.5" cy="10.5" r="2.3"/><path d="M17 15.500c2.6 0 4.5 1.8 4.5 4.5"/>',
  brands: '<rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M10.5 5.5h3M12 18.2h.01"/>',
  content: '<path d="M4 4l16 16M9.5 5.600A10 10 0 0 1 12 5.300c5 0 8.300 4 9.500 6.700a14 14 0 0 1-2.600 3.700M6.500 7.300A14 14 0 0 0 2.500 12c1.200 2.700 4.500 6.700 9.500 6.700a10 10 0 0 0 4.600-1.100M9.900 9.900a3 3 0 0 0 4.200 4.200"/>',
  protect: '<path d="M12 2.5 4.5 5.300v5.600c0 4.8 3.2 8.8 7.5 10.6 4.3-1.8 7.5-5.8 7.5-10.600V5.300L12 2.500Z"/><path d="m8.7 12 2.3 2.3 4.3-4.6"/>',
  lists: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  logs: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5M3.5 3.5v5h5"/><path d="M12 7.5V12l3 2"/>',
  apply: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  connect: '<rect x="3" y="4" width="13" height="10" rx="1.5"/><path d="M7 18h5"/><rect x="16.5" y="9" width="5" height="11" rx="1.2" fill="#03201e"/>',
  done: '<path d="m5 12.5 4.5 4.500L19 7.5"/>',
  offline: '<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0V8ZM12 17v4"/>',
};
const NAME_RE = /^[\p{L}\p{N}_][\p{L}\p{N}_ .'-]{0,19}$/u;

// The setup code from the address in the terminal; removed at once so it doesn't stay in the address bar
const SETUP_CODE = new URLSearchParams(location.search).get("code") || sessionStorage.getItem("setup-code") || "";
if (location.search.includes("code=")) {
  sessionStorage.setItem("setup-code", SETUP_CODE);
  history.replaceState(null, "", location.pathname + location.hash);
}

const state = { step: null, zone: "", savedZone: "", settings: {}, kids: [], taken: [], dns: {}, adguard: "ready", account: true, only: ["#domain", "#lists"].includes(location.hash) ? location.hash.slice(1) : "", lists: null, listsOn: [], brands: [], ram: 0, memory: "", memoryChoices: [], domain: null, path: location.hash === "#domain" ? "domain" : "", reach: "home", homeProfiles: [], devices: [], login: null, dnsInfo: null, providers: [], mode: "load_balance", tuning: null, logHours: 24, logCustom: false, busy: false, timer: 0 };

async function api(path, method = "GET", data) {
  let response;
  try {
    response = await fetch(path, { method, headers: data ? { "Content-Type": "application/json" } : {}, body: data && JSON.stringify(data) });
  } catch {
    throw new Error(t("error.network"));
  }
  const body = await response.json().catch(() => ({}));
  if (response.status === 401 && path !== "/api/signup") {
    location.replace("login.html");
    throw new Error(tError(body.detail));
  }
  if (!response.ok) throw new Error(tError(body.detail));
  return body;
}

// ---------- Moving between steps ----------

function buttons() {
  const { step } = state;
  const next = { lang: "oobe.next", signup: "oobe.next", domain: "oobe.next", account: "oobe.next", address: "oobe.next", dns: "oobe.next", mode: "oobe.next", speed: "oobe.next", zone: "oobe.yes", kids: "oobe.next", brands: "oobe.next", protect: "oobe.next", content: "oobe.next", lists: "oobe.next", logs: "oobe.next", connect: "oobe.next", done: "oobe.open", offline: "oobe.retry" }[step];
  // The button also says that the step can be skipped if no profile was added or no device is connected
  const later = (step === "address" && !$("address-dns").value.trim() && !$("address-panel").value.trim()) || (step === "kids" && !state.kids.length) || (step === "connect" && $("link-state").dataset.state !== "on") || (step === "domain" && !state.domain?.domain && state.path !== "devices");
  $("next").hidden = !next;
  if (next) $("next").textContent = t(later ? "oobe.later" : next);
  // Setup can't be skipped without an AdGuard account, the panel doesn't work without it
  $("skip").hidden = !(step === "offline" || (step === "lang" && state.adguard === "ready" && state.account));
  $("skip").textContent = t("oobe.skip");
  $("back").classList.toggle("off", Boolean(state.only) || !["account", "address", "dns", "mode", "speed", "zone", "kids", "brands", "protect", "content", "lists", "logs"].includes(step));
}

async function show(step, backward = false) {
  if (state.busy) return;
  state.busy = true;
  clearInterval(state.timer);
  const old = document.querySelector(".step:not([hidden])");
  $("steps").classList.toggle("backward", backward);
  if (old) {
    old.classList.add("leaving");
    await wait(REDUCED ? 0 : 170);
    old.classList.remove("leaving");
    old.hidden = true;
  }
  state.step = step;
  const section = document.querySelector(`[data-step="${step}"]`);
  section.hidden = false;

  const icon = $("art-icon");
  icon.innerHTML = ICONS[step];
  icon.classList.remove("swap");
  void icon.getBoundingClientRect(); // restart the animation
  icon.classList.add("swap");
  $("art").className = `art${step === "apply" ? " busy" : ""}${step === "done" ? " success" : ""}`;

  // The water rises with each step
  const done = Math.max(0, ORDER.indexOf(step)) / (ORDER.length - 1);
  document.documentElement.style.setProperty("--level", `${18 + done * 62}%`);
  const bar = $("progress");
  bar.textContent = state.only || step === "offline" ? "" : new Intl.NumberFormat(locale(), { style: "percent" }).format(done);
  bar.setAttribute("aria-valuenow", Math.round(done * 100));
  buttons();
  section.querySelector("h1").focus({ preventScroll: true });
  scrollTo(0, 0);
  state.busy = false;
  ({ zone: startClock, apply: applyAll, domain: startDomain, connect: startConnect, done: showAddresses })[step]?.();
}

// If AdGuard is already connected, the account step is skipped
function neighbour(direction) {
  let index = ORDER.indexOf(state.step) + direction;
  const skipped = { signup: state.account, account: state.adguard === "ready" };
  while (skipped[ORDER[index]]) index += direction;
  return ORDER[index];
}

$("next").addEventListener("click", () => {
  if (state.step === "done") return finish();
  if (state.step === "offline") return location.reload();
  if (state.step === "signup") return saveSignup();
  if (state.step === "domain" && state.only) return location.replace("panel.html");
  if (state.step === "account") return saveAccount();
  if (state.step === "address" && !keepAddresses()) return;
  if (state.step === "dns" && !state.providers.length) return ($("dns-error").textContent = t("oobe.dns.pick"));
  // The choice is sent to AdGuard in the background right away and the user continues without waiting. Errors appear in the "Getting things ready" step
  if (state.step === "mode") sendDns().catch(() => {});
  if (state.step === "speed") {
    const problem = tuningProblem();
    $("speed-error").textContent = problem ? t(problem) : "";
    if (problem) return;
    sendTuning().catch(() => {});
  }
  if (state.step === "lists") {
    if (state.only) return saveListsOnly();
    sendLists();
  }
  if (state.step === "logs") {
    if (!validHours(state.logHours)) return ($("log-error").textContent = t("error.log_hours_invalid"));
    sendLogs().catch(() => {});
  }
  // A name left in the box is added too
  if (state.step === "kids" && $("kid-name").value.trim() && !addKid()) return;
  show(neighbour(1));
});
$("back").addEventListener("click", () => show(neighbour(-1), true));
$("skip").addEventListener("click", finish);

async function finish() {
  $("next").disabled = $("skip").disabled = true;
  try {
    await api("/api/setup/done", "POST");
    document.body.classList.add("closing");
    await wait(REDUCED ? 0 : 450);
    location.replace("panel.html");
  } catch (error) {
    $("next").disabled = $("skip").disabled = false;
    if (state.step === "done") $("done-error").textContent = error.message;
    else alert(error.message);
  }
}

// ---------- Language ----------

function translate() {
  applyTranslations();
  document.title = t("meta.setup.title");
  document.querySelectorAll('[data-dns="ip"]').forEach((el) => (el.textContent = state.dns.ip || "–"));
  const kind = state.adguard === "login" ? "login" : "new";
  $("account-title").textContent = t(`oobe.account.${kind}.title`);
  $("account-text").textContent = t(`oobe.account.${kind}.text`);
  renderDns();
  renderLogs();
  renderLists();
  renderBrands();
  renderDomain();
  renderDevices();
  buttons();
}

for (const [code, name] of LANGUAGES) {
  const li = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.lang = code;
  button.textContent = name;
  button.setAttribute("aria-pressed", code === currentLang());
  button.addEventListener("click", () => {
    setLanguage(code);
    try {
      localStorage.setItem("lang", code);
    } catch {
      // In a private tab the choice applies only to this page
    }
    document.querySelectorAll("#lang-options button").forEach((b) => b.setAttribute("aria-pressed", b === button));
    translate();
  });
  li.append(button);
  $("lang-options").append(li);
}

// ---------- Admin account ----------

async function saveSignup() {
  const username = $("signup-name").value.trim();
  const password = $("signup-password").value;
  const problem = !NAME_RE.test(username) ? "error.profile_name_invalid" : passwordProblem(password, username);
  $("signup-error").textContent = problem ? t(problem) : "";
  if (problem) return;
  $("next").disabled = true;
  try {
    await api("/api/signup", "POST", { username, password, code: SETUP_CODE });
    sessionStorage.removeItem("setup-code");
    state.account = true;
    $("signup-password").value = "";
    // Setup was finished before and only the account was missing
    if (state.done) return location.replace("panel.html");
    await loadHome();
    $("next").disabled = false;
    show(state.adguard === "offline" ? "offline" : neighbour(1));
  } catch (error) {
    $("signup-error").textContent = error.message;
    $("next").disabled = false;
  }
}

$("signup-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!$("next").disabled) $("next").click();
});

// ---------- AdGuard account ----------
// For a new AdGuard the server fills in empty fields: "admin" and a random password with 20 characters.
// The created password is kept only in this page's memory and shown in the last step.

async function saveAccount() {
  const username = $("account-name").value.trim();
  const password = $("account-password").value;
  const problem = state.adguard === "login" ? (!username || !password) && "oobe.account.both" : password && passwordProblem(password, username);
  $("account-error").textContent = problem ? t(problem) : "";
  if (problem) return;

  const controls = [$("next"), $("back"), $("account-name"), $("account-password")];
  controls.forEach((el) => (el.disabled = true));
  $("next").textContent = t("oobe.account.busy");
  $("art").classList.add("busy");
  let ok = false;
  try {
    const created = state.adguard === "new";
    const login = await api("/api/setup/adguard", "POST", { username, password });
    state.login = { ...login, created };
    state.adguard = "ready";
    $("account-password").value = "";
    renderLogin();
    await loadSettings();
    ok = true;
  } catch (error) {
    $("account-error").textContent = error.message;
  }
  controls.forEach((el) => (el.disabled = false));
  $("art").classList.remove("busy");
  buttons();
  if (ok) show(neighbour(1));
}

function renderLogin() {
  const { username, password, created } = state.login;
  $("login-card").hidden = !created;
  $("login-name").textContent = username;
  $("login-password").textContent = password || t("oobe.login.own");
  $("login-copy").hidden = $("login-note").hidden = !password;
}

$("account-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!$("next").disabled) $("next").click();
});

$("account-show").addEventListener("click", () => {
  const hidden = $("account-password").type === "password";
  $("account-password").type = hidden ? "text" : "password";
  $("account-show").dataset.i18n = hidden ? "oobe.account.hide" : "oobe.account.show";
  $("account-show").textContent = t($("account-show").dataset.i18n);
});

$("login-copy").addEventListener("click", () => copyFrom($("login-copy"), $("login-password")));

// ---------- DNS providers and mode ----------

const PROVIDERS = { cloudflare: "Cloudflare", google: "Google", quad9: "Quad9", adguard: "AdGuard DNS" };
const MODES = ["load_balance", "parallel", "fastest_addr"];
const providerNames = (ids) => ids.map((id) => PROVIDERS[id]).join(", ");

function optionList(list, choices, selected, pick) {
  const rows = choices.map(([id, name, note]) => {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.value = id;
    const small = document.createElement("small");
    small.textContent = note;
    button.append(name);
    if (note) button.append(small);
    button.addEventListener("click", () => {
      pick(id);
      mark();
    });
    li.append(button);
    return li;
  });
  const mark = () => rows.forEach(({ firstChild: b }) => b.setAttribute("aria-pressed", selected(b.dataset.value)));
  list.replaceChildren(...rows);
  mark();
}

function renderDns() {
  if (!state.dnsInfo) return;
  const choices = Object.entries(PROVIDERS).map(([id, name]) => [id, name, t(`oobe.dns.${id}`)]);
  // If AdGuard has its own servers, the first choice is to keep them; it can't be combined with the others
  if (state.dnsInfo.custom) choices.unshift(["current", t("oobe.dns.current"), state.dnsInfo.servers.join(", ")]);
  optionList($("dns-options"), choices, (id) => state.providers.includes(id), (id) => {
    $("dns-error").textContent = "";
    if (id === "current") state.providers = ["current"];
    else if (state.providers.includes(id)) state.providers = state.providers.filter((p) => p !== id);
    else state.providers = [...state.providers.filter((p) => p !== "current"), id];
    renderModeText();
  });
  optionList($("mode-options"), MODES.map((id) => [id, t(`oobe.mode.${id}`), t(`oobe.mode.${id}.note`)]), (id) => id === state.mode, (id) => (state.mode = id));
  renderModeText();
  renderDnsNote();
}

function renderModeText() {
  const single = state.providers.length === 1 && state.providers[0] !== "current";
  $("mode-text").textContent = t(single ? "oobe.mode.single" : "oobe.mode.text");
}

function renderDnsNote() {
  const { plain = [], failed = [] } = state.dnsResult || {};
  const notes = [];
  if (plain.length) notes.push(t("oobe.dns.plain", { name: providerNames(plain) }));
  if (failed.length) notes.push(t("oobe.dns.failed", { name: providerNames(failed) }));
  $("dns-note").textContent = notes.join(" ");
  $("dns-note").hidden = !notes.length;
}

// Settings for AdGuard are sent one after another. The same choice isn't sent twice, a failed one can be tried again
let queue = Promise.resolve();

function sender(currentKey, run) {
  let key = "";
  let job = Promise.resolve();
  const send = () => {
    if (key === currentKey()) return job;
    const sent = (key = currentKey());
    job = queue.then(run);
    job.catch(() => {
      if (key === sent) key = "";
    });
    queue = job.catch(() => {});
    return job;
  };
  send.markSaved = () => (key = currentKey()); // if nothing changes, nothing is sent
  return send;
}

const sendDns = sender(() => JSON.stringify([[...state.providers].sort(), state.mode]), async () => {
  const providers = state.providers.filter((id) => id !== "current");
  state.dnsResult = await api("/api/setup/dns", "POST", { providers, mode: state.mode });
  renderDnsNote();
});

async function loadDns() {
  const info = await api("/api/setup/dns");
  const fresh = Boolean(state.login?.created);
  state.dnsInfo = { ...info, custom: !fresh && !info.providers.length };
  state.mode = info.mode;
  // A new AdGuard starts with two providers selected: if one stops, the other answers
  state.providers = fresh ? ["cloudflare", "google"] : info.providers.length ? info.providers : ["current"];
  if (!fresh) sendDns.markSaved();
  renderDns();
}

// ---------- Rate limit and cache ----------
// Filled with the suggested values on first setup (backend: TUNING_DEFAULTS), later with the values from AdGuard

const MB = 1024 * 1024;
const NUMBERS = { ratelimit: "ratelimit", "cache-size": "cache_size", "ttl-min": "cache_ttl_min", "ttl-max": "cache_ttl_max" };
const shownNumber = (key) => (key === "cache_size" ? Number((state.tuning[key] / MB).toFixed(2)) : state.tuning[key]);

function readTuning() {
  const values = { cache_enabled: $("cache-on").checked, cache_optimistic: $("cache-optimistic").checked };
  for (const [id, key] of Object.entries(NUMBERS)) {
    const value = $(id).value === "" ? NaN : Number($(id).value);
    // A size that wasn't touched stays exactly as in AdGuard, without rounding
    values[key] = value === shownNumber(key) ? state.tuning[key] : key === "cache_size" ? value * MB : value;
  }
  return values;
}

function tuningProblem() {
  const v = readTuning();
  if (!Object.values(NUMBERS).every((key) => Number.isInteger(v[key]) && v[key] >= 0 && v[key] < 2 ** 32) || (v.cache_enabled && !v.cache_size)) return "error.tuning_invalid";
  return v.cache_ttl_max && v.cache_ttl_max < v.cache_ttl_min ? "error.tuning_ttl" : "";
}

function cacheFields() {
  ["cache-size", "ttl-min", "ttl-max", "cache-optimistic"].forEach((id) => ($(id).disabled = !$("cache-on").checked));
}

const sendTuning = sender(() => JSON.stringify(readTuning()), () => api("/api/setup/tuning", "POST", readTuning()));

async function loadTuning() {
  state.tuning = await api("/api/setup/tuning");
  for (const [id, key] of Object.entries(NUMBERS)) $(id).value = shownNumber(key);
  $("cache-on").checked = state.tuning.cache_enabled;
  $("cache-optimistic").checked = state.tuning.cache_optimistic;
  cacheFields();
  if (!state.tuning.suggested) sendTuning.markSaved(); // suggestions are written even if they weren't touched
}

$("cache-on").addEventListener("change", cacheFields);
$("speed-form").addEventListener("submit", (event) => {
  event.preventDefault();
  $("next").click();
});

// ---------- Time zone ----------

function fillZones() {
  const all = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
  const zones = [...new Set([...all, "UTC", state.zone])].sort();
  $("zone").replaceChildren(...zones.map((zone) => new Option(zone.replaceAll("_", " "), zone)));
  $("zone").value = state.zone;
}

function startClock() {
  const tick = () => ($("clock").textContent = new Intl.DateTimeFormat(locale(), { hour: "2-digit", minute: "2-digit", timeZone: state.zone }).format(new Date()));
  tick();
  state.timer = setInterval(tick, 1000);
}

$("zone").addEventListener("change", () => {
  state.zone = $("zone").value;
  clearInterval(state.timer);
  startClock();
});

// ---------- Profiles: child, business, other ----------

const KIND_TEXTS = {
  kid: { name: "oobe.kids.name", pin: "pin.note" },
  work: { name: "oobe.kids.work.name", pin: "oobe.kids.pin.note" },
  other: { name: "oobe.kids.other.name", pin: "oobe.kids.pin.note" },
};
let kidKind = "kid";

function setKind(kind) {
  kidKind = kind;
  document.querySelectorAll("#kid-kinds [data-kind]").forEach((chip) => chip.setAttribute("aria-pressed", String(chip.dataset.kind === kind)));
  const texts = KIND_TEXTS[kind];
  // data-i18n changes too, so the text is right if the language changes later
  $("kid-pin-note").dataset.i18n = texts.pin;
  $("kid-pin-note").textContent = t(texts.pin);
  renderPresets($("kid-presets"), kind);
  $("kid-name").dataset.i18nAttr = `placeholder:${texts.name};aria-label:${texts.name}`;
  $("kid-name").placeholder = t(texts.name);
  $("kid-name").setAttribute("aria-label", t(texts.name));
}

renderPresets($("kid-presets"), kidKind);

$("kid-kinds").addEventListener("click", (event) => {
  const chip = event.target.closest("[data-kind]");
  if (chip) setKind(chip.dataset.kind);
});

function addKid() {
  const name = $("kid-name").value.trim().replace(/\s+/g, " ");
  const pin = $("kid-pin").value;
  const same = (other) => other.toLowerCase() === name.toLowerCase();
  const problem = !NAME_RE.test(name) ? "error.profile_name_invalid" : [...state.kids.map((kid) => kid.name), ...state.taken].some(same) ? "error.profile_exists" : pin ? passwordProblem(pin, name) : "";
  $("kid-error").textContent = problem ? t(problem) : "";
  if (problem) {
    (problem.startsWith("error.password") ? $("kid-pin") : $("kid-name")).focus();
    return false;
  }
  state.kids.push({ name, pin, kind: kidKind, preset: $("kid-presets").dataset.value });
  $("kid-name").value = $("kid-pin").value = "";
  renderKids();
  return true;
}

function renderKids() {
  const list = $("kids");
  // Only a newly added bubble is animated
  [...list.children].forEach((li) => state.kids.some((kid) => kid.name === li.dataset.name) || li.remove());
  for (const { name, pin, kind, preset } of state.kids) {
    if ([...list.children].some((li) => li.dataset.name === name)) continue;
    const li = document.createElement("li");
    li.dataset.name = name;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", t("oobe.kids.remove", { name }));
    remove.addEventListener("click", () => {
      state.kids = state.kids.filter((kid) => kid.name !== name);
      renderKids();
      $("kid-name").focus();
    });
    li.append([name, t(kind === "work" ? "oobe.kids.work" : `profiles.kind.${kind}`), t(`preset.${preset || "basic"}`), pin && `🔑 ${t("pin.label")}`].filter(Boolean).join(" · "), remove);
    list.append(li);
  }
  buttons();
}

$("kid-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (addKid()) $("kid-name").focus();
});

// ---------- Protection ----------

const toggles = [...document.querySelectorAll("[data-setting]")];
const engines = () => Object.keys(state.settings.safe_search);

function savedValue(key) {
  if (key === "history") return !state.settings.logging_disabled;
  if (key === "safe_search") return engines().every((engine) => state.settings.safe_search[engine]);
  return state.settings[key];
}

function changedSettings() {
  const changes = {};
  for (const { dataset, checked } of toggles) {
    const key = dataset.setting;
    if (checked === savedValue(key)) continue;
    if (key === "history") changes.logging_disabled = !checked;
    else if (key === "safe_search") changes.safe_search = Object.fromEntries(engines().map((engine) => [engine, checked]));
    else changes[key] = checked;
  }
  return changes;
}

// ---------- How long records are kept ----------

function renderLogs() {
  const choices = [...LOG_PERIODS.map((hours) => [hours, formatPeriod(hours)]), ["custom", t("logs.custom")]];
  const selected = (id) => (state.logCustom ? id === "custom" : Number(id) === state.logHours);
  optionList($("log-options"), choices, selected, (id) => {
    state.logCustom = id === "custom";
    if (!state.logCustom) state.logHours = id;
    $("log-error").textContent = "";
    showHours();
  });
  showHours();
}

function showHours() {
  $("log-custom").hidden = !state.logCustom;
  if (state.logCustom) $("log-hours").value = state.logHours || "";
}

$("log-hours").addEventListener("input", () => (state.logHours = Number($("log-hours").value)));

const sendLogs = sender(() => String(state.logHours), () => api("/api/logs", "PUT", { hours: state.logHours }));

async function loadLogs() {
  state.logHours = (await api("/api/logs")).hours;
  state.logCustom = !LOG_PERIODS.includes(state.logHours);
  sendLogs.markSaved();
  renderLogs();
}

// ---------- Shared blocklists ----------
// Applies to everyone at home. The catalog is AdGuard's; a list added by address is tested and added right away

const sendLists = sender(() => JSON.stringify([state.memory, ...[...state.listsOn].sort()]), () => api("/api/setup/blocklists", "PUT", { urls: state.listsOn, memory: state.memory || undefined }));

async function loadLists() {
  try {
    const info = await api("/api/setup/blocklists");
    state.lists = info.lists;
    state.brands = info.brands;
    state.listsOn = info.on;
    state.memory = info.memory;
    state.memoryChoices = info.memory_choices;
    state.ram = info.ram_gb;
    sendLists.markSaved();
    // First setup: the suggestions for this memory are preselected and saved even if not touched
    state.listsOn = [...new Set([...info.on, ...info.suggested])];
    $("list-error").textContent = info.catalog ? "" : t("lists.offline");
  } catch (error) {
    // Setup must not stop because the catalog couldn't be read; the choice doesn't change, so nothing is sent
    $("list-error").textContent = $("brand-error").textContent = error.message;
    sendLists.markSaved();
  }
  renderBrands();
  renderLists();
}

// Choosing the memory removes the lists suggested for the previous choice and adds the new ones; lists picked by hand and brands stay
function renderMemory() {
  const lists = (id) => state.memoryChoices.find((choice) => choice.id === id)?.lists || [];
  const label = ({ id, mb, suggested }) => (id === "all" ? t("lists.memory.over") : t("lists.memory.about", { size: mb < 1000 ? `${mb} MB` : `${mb / 1000} GB` })) + (suggested ? ` · ${t("lists.memory.suggested")}` : "");
  optionList($("memory-options"), state.memoryChoices.map((choice) => [choice.id, label(choice), t(`lists.memory.${choice.id}`)]), (id) => id === state.memory, (id) => {
    const old = lists(state.memory);
    state.listsOn = [...new Set([...state.listsOn.filter((url) => !old.includes(url)), ...lists(id)])];
    state.memory = id;
    renderLists();
  });
}

// Choosing a brand turns on its tracking list, which also shows as selected in the lists step
function renderBrands() {
  optionList($("brand-options"), state.brands.map((brand) => [brand.url, brand.name]), (url) => state.listsOn.includes(url), (url) => {
    state.listsOn = state.listsOn.includes(url) ? state.listsOn.filter((other) => other !== url) : [...state.listsOn, url];
    renderLists();
  });
}

function renderLists() {
  if (!state.lists) return;
  $("list-ram").hidden = !state.ram;
  $("list-ram").textContent = t("lists.ram", { ram: state.ram });
  renderMemory();
  const open = new Set([...document.querySelectorAll(".list-group[open]")].map((group) => group.dataset.group));
  const first = !$("list-groups").children.length;
  $("list-groups").replaceChildren(...["mine", "general", "security", "other", "regional"].flatMap((group) => {
    const lists = state.lists.filter((list) => list.group === group);
    if (!lists.length) return [];
    const box = document.createElement("details");
    box.className = "list-group";
    box.dataset.group = group;
    box.open = first ? group === "mine" || group === "general" : open.has(group);
    const summary = document.createElement("summary");
    const options = document.createElement("ul");
    options.className = "options";
    const count = () => (summary.textContent = `${t(`lists.${group}`)} (${lists.filter((list) => state.listsOn.includes(list.url)).length}/${lists.length})`);
    optionList(options, lists.map((list) => [list.url, list.name, list.note]), (url) => state.listsOn.includes(url), (url) => {
      state.listsOn = state.listsOn.includes(url) ? state.listsOn.filter((other) => other !== url) : [...state.listsOn, url];
      count();
    });
    count();
    box.append(summary, options);
    return [box];
  }));
}

$("list-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const url = $("list-url").value.trim();
  if (!url) return;
  $("list-add").disabled = true;
  $("list-error").textContent = t("lists.adding");
  try {
    await api("/api/setup/blocklists", "POST", { url });
    // Keep choices that haven't been saved yet
    state.lists = (await api("/api/setup/blocklists")).lists;
    state.listsOn = [...state.listsOn, url];
    $("list-url").value = $("list-error").textContent = "";
    renderLists();
    document.querySelector('.list-group[data-group="mine"]')?.setAttribute("open", "");
  } catch (error) {
    $("list-error").textContent = error.message;
  }
  $("list-add").disabled = false;
});

async function saveListsOnly() {
  $("next").disabled = true;
  $("list-error").textContent = t("lists.adding");
  try {
    await sendLists();
    location.replace("panel.html");
  } catch (error) {
    $("list-error").textContent = error.message;
    $("next").disabled = false;
  }
}

// ---------- Domain and certificate ----------
// The server checks the records; when all are visible it gets the certificate and adds it to AdGuard

// The names are asked early in setup and used later, in the domain step
const DOMAIN_NAME = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
const cleanDomain = (value) => value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[:/].*$/, "").replace(/^\*\./, "").replace(/\.$/, "");

function keepAddresses() {
  const dns = cleanDomain($("address-dns").value);
  const panel = cleanDomain($("address-panel").value);
  const wrong = [["address-dns", dns, dns || panel], ["address-panel", panel, panel]].find(([, value, needed]) => needed && !DOMAIN_NAME.test(value));
  $("address-error").textContent = wrong ? t("error.domain_invalid") : "";
  if (wrong) {
    $(wrong[0]).focus();
    return false;
  }
  $("domain-name").value = dns;
  $("domain-panel").value = panel;
  if (dns) state.path = "domain";
  state.wantPanelHttps = Boolean(panel);
  return true;
}

for (const id of ["address-dns", "address-panel"]) $(id).addEventListener("input", buttons);
$("address-form").addEventListener("submit", (event) => {
  event.preventDefault();
  $("next").click();
});

// Last page: where to open the dashboard and what the devices use
async function showAddresses() {
  const info = await api("/api/setup/domain").catch(() => null);
  const nginx = info?.panel_https;
  const ready = nginx?.url && ["on", "working"].includes(nginx.state);
  $("done-panel").textContent = ready ? nginx.url : "http://localhost:5000";
  $("done-dns").textContent = info?.domain || state.dns.ip || info?.lan_ip || "–";
  $("done-addr-note").textContent = `${t("done.addr.text", { address: $("done-panel").textContent })}${nginx?.state === "working" ? ` ${t("done.addr.wait")}` : ""}`;
}

async function startDomain() {
  await refreshDomain(!state.domain);
  if (state.path === "devices") loadDevices();
  clearInterval(state.timer);
  state.timer = setInterval(() => (state.domain?.job || state.domain?.panel_https.state === "working") && refreshDomain(), 4000);
}

async function refreshDomain(publicIp = false) {
  try {
    const known = state.domain?.public_ip;
    state.domain = await api(`/api/setup/domain${publicIp ? "?public=1" : ""}`);
    state.domain.public_ip ||= known;
    renderDomain();
    if (state.step === "domain") buttons();
  } catch (error) {
    $("domain-error").textContent = error.message;
  }
}

function renderDomain() {
  const info = state.domain;
  $("domain-text").textContent = t("domain.text");
  if (!info) return;
  const job = info.job;
  const active = Boolean(job) && job.state !== "error";
  const ready = info.domain && !active;
  if (active || ready) state.path ||= "domain";
  const linking = state.path === "devices" && !active;
  $("domain-path").hidden = active;
  optionList($("domain-path"), [["domain", t("domain.yes"), t("domain.yes.note")], ["devices", t("domain.no"), t("domain.no.note")]], (id) => id === state.path, (id) => {
    state.path = id;
    renderDomain();
    buttons();
    if (id === "devices") loadDevices();
  });
  $("link-devices").hidden = !linking;
  $("domain-form").hidden = active || state.path !== "domain";
  $("domain-https").hidden = active || state.path !== "domain";
  if (ready && !state.httpsShown) {
    $("https-redirect").checked = info.redirect;
    state.httpsShown = true;
  }
  if (info.domain && !$("domain-name").value) {
    $("domain-name").value = info.domain;
    $("domain-panel").value = info.panel_domain;
  }
  renderNginx(info);
  $("domain-records").hidden = !active;
  $("domain-error").textContent = job?.state === "error" && !linking ? t(`error.${job.error}`) : "";
  if (ready || job?.state === "done") {
    const ports = info.closed_ports.length ? ` ${t("domain.ports", { ports: info.closed_ports.join(", ") })}` : "";
    $("domain-text").textContent = t("domain.ready", { domain: info.domain, days: info.days_left ?? "–" }) + ports;
  } else if (active) $("domain-text").textContent = t("domain.records");

  const choices = [["home", t("domain.home"), t("domain.home.note", { ip: info.lan_ip })], ["public", t("domain.public"), t("domain.public.note", { ip: info.public_ip || "–" })]];
  $("domain-reach").hidden = info.is_server;
  optionList($("domain-reach"), choices, (id) => id === state.reach, (id) => (state.reach = id));
  if (!active) return;

  $("record-list").hidden = job.state === "done";
  $("record-list").replaceChildren(...job.records.map((record) => {
    const row = document.createElement("div");
    row.className = "record";
    const kind = document.createElement("b");
    kind.dataset.found = record.found;
    kind.textContent = record.found ? `✓ ${record.type}` : record.type;
    const text = document.createElement("div");
    const name = document.createElement("code");
    name.textContent = record.name;
    const value = document.createElement("code");
    value.textContent = record.value;
    text.append(name, document.createElement("br"), value);
    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = t("setup.copy");
    copy.addEventListener("click", () => copyFrom(copy, value));
    row.append(kind, text, copy);
    return row;
  }));
  $("domain-state").dataset.state = job.state === "done" ? "on" : "wait";
  $("domain-state").textContent = t(`domain.state.${job.state}`);
  $("domain-cancel").hidden = job.state === "issuing" || job.state === "done";
}

// The dashboard over HTTPS: nginx is set up by the root helper (panel_https.py)
function renderNginx(info) {
  const nginx = info.panel_https;
  const { url } = nginx;
  $("nginx-note").textContent = t("nginx.note", { port: nginx.port });
  // Until there is a certificate, the choice only stays on this page and is sent with the domain
  if (!state.nginxShown || info.domain) $("panel-https").checked = nginx.state !== "missing" && (nginx.state === "on" || ((nginx.wanted || (state.wantPanelHttps && !info.domain)) && nginx.state !== "error"));
  state.nginxShown = true;
  $("panel-https").disabled = nginx.state === "missing" || nginx.state === "working";
  $("nginx-command").hidden = nginx.state !== "missing";
  const box = $("nginx-state");
  box.textContent = nginx.state === "missing" ? t("nginx.missing")
    : nginx.state === "working" ? t("nginx.working")
    : nginx.state === "error" ? t(`nginx.error.${nginx.error}`)
    : nginx.state === "on" ? `${t("nginx.on")} `
    : info.domain ? "" : t("nginx.later");
  if (nginx.state === "on" && url) {
    const link = document.createElement("a");
    link.href = "panel.html";
    link.textContent = url;
    box.append(link);
    if (info.is_server) box.append(` ${t("nginx.server")}`);
  }
}

// Without a domain: a device is linked to a profile by its home IP, and the choice is saved right away

async function loadDevices() {
  try {
    const [list, home] = await Promise.all([api("/api/profiles"), api("/api/devices")]);
    state.homeProfiles = list.profiles;
    state.devices = home.devices;
    renderDevices();
  } catch (error) {
    $("device-state").textContent = error.message;
  }
}

function fillProfiles(select, selected) {
  select.replaceChildren(...state.homeProfiles.map((p) => new Option(p.id ? p.name : t("profiles.me"), p.id)));
  select.value = selected;
}

function renderDevices() {
  document.querySelectorAll('#link-devices [data-dns="ip"]').forEach((el) => (el.textContent = state.dns.ip || "–"));
  fillProfiles($("device-profile"), $("device-profile").value || 0);
  $("device-rows").replaceChildren(...state.devices.map((device) => {
    const row = document.createElement("div");
    row.className = "device-row";
    const label = document.createElement("span");
    label.textContent = device.name || (device.this ? t("devices.this") : device.ip);
    const small = document.createElement("small");
    small.textContent = label.textContent === device.ip ? "" : device.ip;
    label.append(small);
    const select = document.createElement("select");
    select.className = "field";
    select.setAttribute("aria-label", device.ip);
    fillProfiles(select, device.profile);
    select.addEventListener("change", () => linkDevice(device.ip, Number(select.value)));
    row.append(label, select);
    return row;
  }));
}

async function linkDevice(ip, profile) {
  $("device-state").dataset.state = "wait";
  $("device-state").textContent = t("panel.saving");
  try {
    await api("/api/devices", "PUT", { ip, profile });
    $("device-state").dataset.state = "on";
    $("device-state").textContent = t("panel.saved");
    $("device-ip").value = "";
  } catch (error) {
    $("device-state").textContent = error.message;
  }
  await loadDevices();
}

$("device-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const ip = $("device-ip").value.trim();
  if (ip) linkDevice(ip, Number($("device-profile").value));
});

$("domain-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("domain-start").disabled = true;
  $("domain-error").textContent = "";
  try {
    const token = $("domain-token").value.trim();
    if (token) await api("/api/certificate", "PUT", { auto: true, token, domain: $("domain-name").value });
    $("domain-token").value = "";
    await api("/api/setup/domain", "POST", { domain: $("domain-name").value, panel_domain: $("domain-panel").value, public: state.reach === "public", redirect: $("https-redirect").checked, panel_https: $("panel-https").checked });
    await refreshDomain();
  } catch (error) {
    $("domain-error").textContent = error.message;
  }
  $("domain-start").disabled = false;
});

// Applied right away if there is a certificate, otherwise together with it
$("https-redirect").addEventListener("change", async ({ target }) => {
  if (!state.domain?.domain) return;
  target.disabled = true;
  $("domain-error").textContent = "";
  try {
    await api("/api/setup/https-redirect", "PUT", { on: target.checked });
  } catch (error) {
    target.checked = !target.checked;
    $("domain-error").textContent = error.message;
  }
  target.disabled = false;
});

$("panel-https").addEventListener("change", async ({ target }) => {
  if (!state.domain?.domain) return;
  target.disabled = true;
  $("domain-error").textContent = "";
  try {
    await api("/api/setup/panel-https", "PUT", { on: target.checked });
    await refreshDomain();
  } catch (error) {
    target.checked = !target.checked;
    target.disabled = false;
    $("domain-error").textContent = error.message;
  }
});

$("domain-cancel").addEventListener("click", async () => {
  await api("/api/setup/domain", "DELETE").catch(() => {});
  refreshDomain();
});

// ---------- Getting things ready: saving the choices ----------

async function applyAll() {
  $("apply-title").textContent = t("oobe.apply.title");
  $("apply-text").textContent = t("oobe.apply.text");
  $("dots").classList.remove("stopped");
  $("art").classList.add("busy");
  const changes = changedSettings();

  const tasks = [[t("oobe.apply.zone"), async () => {
    if (state.zone !== state.savedZone) await api("/api/me/time-zone", "PUT", { time_zone: state.zone });
    state.savedZone = state.zone;
  }]];
  for (const { name, pin, kind, preset } of [...state.kids]) {
    tasks.push([t("oobe.apply.kid", { name }), async () => {
      await api("/api/profiles", "POST", { name, kind, preset, pin });
      // Not created a second time when trying again
      state.kids = state.kids.filter((kid) => kid.name !== name);
      state.taken.push(name);
      renderKids();
    }]);
  }
  tasks.push([t("oobe.apply.settings"), async () => {
    if (!Object.keys(changes).length) return;
    await api("/api/settings", "PUT", changes);
    Object.assign(state.settings, changes);
  }]);

  tasks.push([t("oobe.apply.lists"), sendLists], [t("oobe.apply.logs"), sendLogs]);
  tasks.unshift([t("oobe.apply.dns"), sendDns], [t("oobe.apply.speed"), sendTuning]);

  const rows = tasks.map(([label]) => {
    const li = document.createElement("li");
    li.textContent = label;
    return li;
  });
  $("tasks").replaceChildren(...rows);

  let failed = 0;
  for (const [i, [label, run]] of tasks.entries()) {
    rows[i].dataset.state = "run";
    // Each row is visible at least this long, otherwise the list is over in the blink of an eye
    const [result] = await Promise.allSettled([run(), wait(REDUCED ? 300 : 1100)]);
    if (result.status === "rejected") {
      failed++;
      rows[i].dataset.state = "fail";
      rows[i].textContent = `${label}: ${result.reason.message}`;
    } else {
      rows[i].dataset.state = "ok";
    }
  }
  $("dots").classList.add("stopped");
  $("art").classList.remove("busy");
  if (!failed) {
    await wait(700);
    return show("domain");
  }
  $("apply-title").textContent = t("oobe.apply.failed");
  $("apply-text").textContent = t("oobe.apply.failed.text");
  $("next").hidden = false;
  $("next").textContent = t("oobe.next");
  $("back").classList.remove("off");
}

// ---------- Connecting a device ----------

function detectDevice() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  if (/Macintosh/.test(ua)) return "mac";
  return /Linux/.test(ua) ? "linux" : "windows";
}

function showDevice(device) {
  renderGuide($("device-guide"), device, state.dns);
  $("address").textContent = addressFor(device, state.dns) || "–";
  // Without a domain there is no encrypted address: this computer's IP is entered in the device's network settings
  $("connect-plain").hidden = Boolean(state.dns.doh);
  $("all-dns").hidden = !state.dns.doh;
  $("all-dns").replaceChildren(...[["IP", state.dns.ip], ["Domain", state.dns.domain], ["DoH", state.dns.doh], ["DoT", state.dns.dot]].filter(([, value]) => value).flatMap(([label, value]) => {
    const name = document.createElement("dt");
    name.textContent = label;
    const address = document.createElement("dd");
    address.textContent = value;
    return [name, address];
  }));
}

document.querySelectorAll("[data-device]").forEach((chip) => chip.addEventListener("click", () => showDevice(chip.dataset.device)));

async function copyFrom(button, source) {
  try {
    await navigator.clipboard.writeText(source.textContent);
  } catch {
    // Without clipboard permission, the text is selected so the user can copy it
    getSelection().selectAllChildren(source);
    return;
  }
  button.textContent = t("setup.copied");
  setTimeout(() => (button.textContent = t("setup.copy")), 1500);
}

$("copy").addEventListener("click", () => copyFrom($("copy"), $("address")));

function linkState(name, key) {
  $("link-state").dataset.state = name;
  $("link-state").textContent = t(key);
  buttons();
}

async function startConnect() {
  const list = await api("/api/profiles").catch(() => null);
  if (list) state.dns = list.profiles[0].dns;
  showDevice(detectDevice());
  // If site history is off, we can't see whether the device sends requests
  if (state.settings.logging_disabled) return linkState("off", "oobe.connect.nolog");
  linkState("wait", "oobe.connect.wait");
  const check = async () => {
    const { last_seen: seen } = await api("/api/status").catch(() => ({}));
    if (state.step !== "connect" || !seen || Date.now() - Date.parse(seen) > 2 * 60 * 1000) return;
    clearInterval(state.timer);
    $("art").classList.add("success");
    linkState("on", "oobe.connect.on");
  };
  state.timer = setInterval(check, 4000);
  check();
}

// ---------- Opening ----------

async function load() {
  const setup = await api("/api/setup");
  Object.assign(state, { done: setup.done, account: setup.account, adguard: setup.adguard, savedZone: setup.time_zone });
  // Suggests the saved time zone if setup was finished before, otherwise the browser's
  state.zone = (setup.done && setup.time_zone) || Intl.DateTimeFormat().resolvedOptions().timeZone || setup.time_zone || "UTC";
  fillZones();
  // Settings can't be read before the account exists; they're read after the account step
  if (!state.account) return;
  await loadHome();
  if (state.adguard === "offline") throw new Error("offline");
}

async function loadHome() {
  const list = await api("/api/profiles");
  state.dns = list.profiles[0].dns;
  state.taken = [list.account_name, ...list.profiles.slice(1).map((p) => p.name)];
  if (state.adguard === "ready") await loadSettings();
}


// Suggested as on during the first setup: scams, phishing and fake sites
const FIRST_ON = ["safebrowsing_enabled", "risky_tlds_blocked"];

async function loadSettings() {
  state.settings = await api("/api/settings");
  toggles.forEach((toggle) => (toggle.checked = savedValue(toggle.dataset.setting) || (!state.done && FIRST_ON.includes(toggle.dataset.setting))));
  await Promise.all([loadDns(), loadTuning(), loadLogs(), loadLists()]);
}

async function intro() {
  let skipped = false;
  const skip = new Promise((resolve) => $("intro").addEventListener("click", () => resolve((skipped = true)), { once: true }));
  const pause = (ms) => Promise.race([wait(ms), skip]);
  if (!REDUCED) {
    await pause(1700);
    // First the greeting in the user's language, then the others
    const hellos = [...LANGUAGES].sort((a, b) => (b[0] === currentLang()) - (a[0] === currentLang())).slice(0, 3);
    for (const [code, , hello] of hellos) {
      if (skipped) break;
      const el = $("intro-hello");
      el.lang = code;
      el.textContent = hello;
      el.classList.remove("pop");
      void el.offsetWidth;
      el.classList.add("pop");
      await pause(950);
    }
  }
  $("intro").classList.add("leaving");
  await wait(REDUCED ? 0 : 300);
  $("window").hidden = false;
  setTimeout(() => $("intro").remove(), 500);
}

(async () => {
  if (state.only) $("intro").remove(); // single screen: opened from the panel, the opening isn't played
  const loading = load().then(() => true, () => false);
  if (state.only) $("window").hidden = false;
  else await intro();
  translate();
  const ok = await loading;
  show(!ok ? "offline" : state.only && state.account ? state.only : "lang");
})();
