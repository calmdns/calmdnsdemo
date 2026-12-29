// ---------- Demo: plays the server in the browser ----------
// GitHub Pages can't run Python, so this answers every /api request like backend/main.py does.
// Everything is made up and stays in this tab (sessionStorage): closing the tab or "Start over" deletes it.
// Nothing is sent anywhere. DEMO_DATA (services and blocklists) comes from demo-data.js.

(function () {
  const KEY = "calmdns-demo";
  const LAN_IP = "192.168.1.10";
  const PUBLIC_IP = "203.0.113.10";
  const NGINX_PORT = 8443;
  const DAY = 86400;
  const ENGINES = ["google", "bing", "yandex", "duckduckgo", "ecosia", "pixabay", "youtube"];
  const HOME = { "192.168.1.20": "Laptop", "192.168.1.21": "Phone", "192.168.1.30": "Living room TV", "192.168.1.31": "Leo's tablet" };
  const PROVIDERS = {
    cloudflare: "https://cloudflare-dns.com/dns-query",
    google: "https://dns.google/dns-query",
    quad9: "https://dns.quad9.net/dns-query",
    adguard: "https://unfiltered.adguard-dns.com/dns-query",
  };
  // Same as PRESETS in backend/main.py: [adult sites, switches, service groups]
  const PRESETS = {
    kid: {
      young: [true, ["gambling_blocked", "piracy_blocked", "bypass_blocked", "shortener_blocked"], ["social_network", "dating", "gambling"]],
      teen: [true, ["gambling_blocked", "piracy_blocked", "bypass_blocked"], ["dating", "gambling"]],
    },
    work: {
      safe: [true, ["gambling_blocked", "piracy_blocked"], ["gambling"]],
      focus: [true, ["gambling_blocked", "piracy_blocked"], ["gambling", "social_network", "streaming", "gaming", "dating"]],
    },
    other: { careful: [false, ["gambling_blocked", "shortener_blocked", "idn_blocked"], ["gambling"]] },
  };
  const DOMAIN_RE = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/;
  const TLD_RE = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;
  const NAME_RE = /^[\p{L}\p{N}_][\p{L}\p{N}_ .'-]{0,19}$/u;
  const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

  const services = DEMO_DATA.catalog.services;
  const known = new Set(services.map((s) => s.id));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const now = () => Math.floor(Date.now() / 1000);
  const iso = (seconds) => new Date(seconds * 1000).toISOString().replace(".000Z", "Z");
  const created = () => new Date().toISOString().slice(0, 19).replace("T", " ");
  const random = (length, letters) => Array.from(crypto.getRandomValues(new Uint32Array(length)), (n) => letters[n % letters.length]).join("");
  const LOWER = "abcdefghijklmnopqrstuvwxyz";
  const DIGITS = "0123456789";

  class Refused extends Error {
    constructor(status, detail) {
      super(detail);
      Object.assign(this, { status, detail });
    }
  }
  const refuse = (status, detail) => {
    throw new Refused(status, detail);
  };

  // ---------- Saved in the tab ----------

  function newProfile(id, name, kind) {
    return {
      id, name, kind, client_id: random(20, LOWER + DIGITS), created: created(), pin: null, privacy: 0, asked: false,
      off: false, offUntil: 0, offRules: [], own: [], focus: {}, schedules: [], sites: [], rewrites: [], reset: 0,
      settings: {
        logging_disabled: false, parental_enabled: false, safebrowsing_enabled: false, safe_search: Object.fromEntries(ENGINES.map((e) => [e, false])),
        bypass_blocked: false, rebinding_blocked: false, risky_tlds_blocked: false, idn_blocked: false, gambling_blocked: false, piracy_blocked: false,
        allow_only: false, shortener_blocked: false, protection_enabled: true,
      },
    };
  }

  function fresh() {
    const first = DEMO_DATA.lists.find((l) => l.url.endsWith("/filter_1.txt"));
    return {
      password: null, adguard: "new", done: false, zone: null, session: null, nextRule: 1, nextOff: 1, profiles: [newProfile(0, "", "main")], devices: {},
      dns: { providers: [], servers: ["https://dns10.quad9.net/dns-query"], mode: "load_balance" },
      tuning: { ratelimit: 35, cache_enabled: true, cache_size: 8388608, cache_ttl_min: 100, cache_ttl_max: 200, cache_optimistic: true }, tuningSaved: false,
      hours: 24, filters: [{ name: first.name, url: first.url, enabled: true, at: now() - 7200 }], listsSaved: false, memory: "large",
      domain: null, panelDomain: "", redirect: false, wantHttps: false, notAfter: 0, job: null, auto: false, token: false, nginx: { state: "off", next: "", at: 0 },
      listsAt: now() - 7200, listsUntil: 0, updateUntil: 0, version: "v0.107.98",
    };
  }

  let db;
  try {
    db = JSON.parse(sessionStorage.getItem(KEY));
  } catch {
    // Private mode without storage: works until the next page
  }
  db ||= fresh();

  function save() {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(db));
    } catch {
      // see above
    }
  }

  window.demoReset = () => {
    try {
      sessionStorage.removeItem(KEY);
      sessionStorage.removeItem("calmdns-demo-invite");
    } catch {
      // nothing was saved
    }
    location.href = "index.html";
  };

  // Visitors may type a real password, so only a salted hash stays in the tab
  async function digest(password, salt) {
    const bytes = new TextEncoder().encode(salt + password);
    if (crypto.subtle) return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
    return String(bytes.reduce((sum, b) => Math.imul(sum ^ b, 16777619) >>> 0, 2166136261));
  }
  async function hash(password) {
    const salt = random(16, LOWER);
    return { salt, hash: await digest(password, salt) };
  }
  const matches = async (password, stored) => Boolean(stored) && (await digest(String(password ?? ""), stored.salt)) === stored.hash;

  function checkPassword(password, name) {
    if (password.length < 10 || password.length > 200) refuse(400, "password_short");
    if (/^\d+$/.test(password) || new Set(password).size < 5 || (name.length > 2 && password.toLowerCase().includes(name.toLowerCase()))) refuse(400, "password_weak");
    if (/^[\W\d_]*(password|passwort|passw0rd|qwerty|qwertz|azerty|qwertyuiop|iloveyou|welcome|willkommen|letmein|admin|administrator|changeme|calmdns|adguard)[\W\d_]*$/i.test(password)) refuse(400, "password_weak");
  }

  // ---------- Names, addresses and hours ----------

  function ascii(domain) {
    try {
      return new URL(`http://${domain}/`).hostname;
    } catch {
      return "";
    }
  }
  function siteName(value) {
    const domain = ascii(value.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").split(/[/?#:]/)[0].replace(/\.+$/, "").replace(/^www\./, ""));
    return DOMAIN_RE.test(domain) ? domain : "";
  }
  function exactName(value) {
    const domain = /[/?#:@]/.test(value) ? "" : ascii(value.trim().toLowerCase().replace(/\.+$/, ""));
    return DOMAIN_RE.test(domain) ? domain : "";
  }
  function ending(value) {
    const tld = value.trim().toLowerCase().replace(/^\*/, "").replace(/^\./, "");
    const name = /[^\p{L}\p{N}-]/u.test(tld) ? "" : ascii(`x.${tld}`).slice(2);
    return TLD_RE.test(name) ? name : "";
  }
  function ipAddress(value) {
    const ip = value.trim().toLowerCase();
    if (/^\d+(\.\d+){3}$/.test(ip)) return ip.split(".").every((n) => n <= 255 && String(Number(n)) === n) ? ip : "";
    if (!ip.includes(":") || !/^[0-9a-f:.]+$/.test(ip)) return "";
    return ascii(`[${ip}]`).slice(1, -1);
  }
  const homeIp = (ip) => /^(127|10)\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\.|^::1$|^f[cd]|^fe[89ab]/.test(ip);
  const overlaps = (domain, other) => Boolean(other) && (domain === other || domain.endsWith(`.${other}`) || other.endsWith(`.${domain}`));

  function localTime() {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: db.zone || undefined, weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts();
    const get = (type) => parts.find((p) => p.type === type).value;
    return { day: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday")), minute: Number(get("hour")) * 60 + Number(get("minute")), second: Number(get("second")) };
  }
  const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  function ruleOn(rule) {
    const { day, minute } = localTime();
    const start = minutes(rule.start);
    const length = (((minutes(rule.end) - start) % 1440) + 1440) % 1440 || 1440;
    return [0, 1].some((back) => rule.days.includes((day - back + 7) % 7) && minute + back * 1440 - start >= 0 && minute + back * 1440 - start < length);
  }
  const blocking = (rule) => rule.enabled && ruleOn(rule) !== rule.allow;
  const lockedNow = (rule) => rule.locked && blocking(rule);
  const scheduled = (profile) => [...new Set(profile.schedules.filter(blocking).flatMap((r) => r.services))].sort();

  function checkDays(data) {
    const days = [...new Set(data.days || [])].sort();
    if (!days.length || !days.every((d) => Number.isInteger(d) && d >= 0 && d < 7) || !TIME_RE.test(data.start) || !TIME_RE.test(data.end)) refuse(400, "schedule_invalid");
    return { days, start: data.start, end: data.end };
  }
  function scheduleValues(data) {
    const chosen = [...new Set(data.services || [])].sort();
    if (!chosen.length) refuse(400, "schedule_invalid");
    const time = checkDays(data);
    if (chosen.some((s) => !known.has(s))) refuse(400, "service_unknown");
    return { services: chosen, ...time, enabled: data.enabled ?? true, locked: data.locked ?? false, allow: data.allow ?? false };
  }

  function offReason(profile) {
    if (profile.off) return "manual";
    if (profile.offUntil > now()) return "timer";
    return profile.offRules.some(ruleOn) ? "schedule" : null;
  }

  // ---------- Made-up requests: one every 45 seconds, always the same ones ----------

  const GOOD = ["www.wikipedia.org", "github.com", "www.youtube.com", "i.ytimg.com", "api.weather.com", "mail.google.com", "www.netflix.com", "open.spotify.com", "www.bbc.com", "cdn.jsdelivr.net", "www.duolingo.com", "maps.apple.com"];
  const BAD = ["ads.example.net", "tracker.example.com", "metrics.example.org", "telemetry.example.net", "pixel.example.com", "banner-ads.example.org"];
  const STEP = 45;

  function entry(n) {
    let seed = Math.imul(n, 2654435761) >>> 0;
    const next = () => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
    const pick = (list) => list[Math.floor(next() * list.length)];
    const blocked = next() < 0.23;
    return { at: n * STEP, blocked, domain: pick(blocked ? BAD : GOOD), client: pick(Object.keys(HOME)), ms: 0.1 + next() * 27.9, cached: next() < 0.4 };
  }

  // The latest first. Devices that aren't linked to a profile belong to the main one
  function entries(profile, since) {
    if (profile.settings.logging_disabled) return [];
    const list = [];
    const last = Math.max(since, profile.reset, now() - db.hours * 3600);
    for (let n = Math.floor(now() / STEP); n * STEP >= last; n--) {
      const item = entry(n);
      if ((db.devices[item.client] || 0) === profile.id) list.push(item);
    }
    return list;
  }

  function top(list, key) {
    const counts = new Map();
    for (const item of list) counts.set(item[key], (counts.get(item[key]) || 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 20);
  }

  function stats(profile) {
    const since = Math.max(now() - DAY, profile.reset);
    const list = entries(profile, since);
    const bad = list.filter((e) => e.blocked);
    const hour = now() - (now() % 3600);
    const hours = Array.from({ length: 24 }, (_, i) => ({ start: iso(hour - 3600 * (23 - i)), allowed: 0, blocked: 0 }));
    for (const e of list) {
      const slot = hours[23 - (hour - (e.at - (e.at % 3600))) / 3600];
      if (slot) slot[e.blocked ? "blocked" : "allowed"]++;
    }
    const average = (items) => (items.length ? Math.round((items.reduce((sum, e) => sum + e.ms, 0) / items.length) * 10) / 10 : null);
    const names = db.dns.servers.map((s) => s.replace(/^(https:\/\/[^/]+)/, "$1:443"));
    const asked = list.filter((e) => !e.blocked && !e.cached);
    return {
      since: iso(since), logging_disabled: profile.settings.logging_disabled, total: list.length, blocked: bad.length, safe_search: 0, average_ms: average(list), hours_kept: db.hours,
      reasons: bad.length ? [{ reason: "ads", count: bad.length }] : [],
      devices: top(list, "client").map(([ip, count]) => ({ ip, name: HOME[ip], this: false, count, blocked: bad.filter((e) => e.client === ip).length })),
      servers: db.session.admin && asked.length
        ? names.map((server, i) => [server, asked.filter((e) => (e.at / STEP) % names.length === i)]).filter(([, items]) => items.length).map(([server, items]) => ({ server, count: items.length, average_ms: average(items) }))
        : [],
      hours,
      top_blocked: top(bad, "domain").map(([domain, count]) => ({ domain, count })),
      top_queried: top(list, "domain").map(([domain, count]) => ({ domain, count })),
    };
  }

  function activity(profile) {
    const { minute, second } = localTime();
    const today = entries(profile, now() - minute * 60 - second);
    const out = (list) => list.slice(0, 50).map((e) => ({ time: iso(e.at), domain: e.domain, blocked: e.blocked }));
    return { total: today.length, blocked: today.filter((e) => e.blocked).length, recent: out(entries(profile, now() - DAY)), recent_blocked: out(entries(profile, now() - DAY).filter((e) => e.blocked)) };
  }

  // ---------- Domain and certificate: any domain works, nothing is looked up ----------

  function jobInfo() {
    const { job } = db;
    if (!job) return null;
    const time = (Date.now() - job.at) / 1000;
    const all = 5 + 2 * job.records.length;
    const state = time < 1 ? "starting" : time < all + 2 ? "records" : time < all + 7 ? "issuing" : "done";
    const found = Math.max(0, Math.floor((time - 5) / 2));
    return { state, error: "", domain: job.domain, end: Math.floor(job.at / 1000) + all + 7, records: state === "starting" ? [] : job.records.map((r, i) => ({ ...r, found: i < found })) };
  }

  function startJob(domain, panel, ip, renewal = false) {
    const covered = !panel || panel === domain || (panel.endsWith(`.${domain}`) && !panel.slice(0, -domain.length - 1).includes("."));
    const names = [domain, `*.${domain}`, ...(covered ? [] : [panel])];
    return {
      at: Date.now(), domain, panel, applied: false,
      records: [
        ...(renewal ? [] : names.map((name) => ({ type: "A", name, value: ip }))),
        ...names.map((name) => ({ type: "TXT", name: `_acme-challenge.${name.replace(/^\*\./, "")}`, value: random(43, LOWER + LOWER.toUpperCase() + DIGITS) })),
      ],
    };
  }

  function askNginx(on, at = now()) {
    db.nginx = { state: "working", next: on ? "on" : "off", at };
  }

  // What the real server does in the background
  function tick() {
    if (db.job && !db.job.applied && jobInfo().state === "done") {
      const { end } = jobInfo();
      Object.assign(db, { domain: db.job.domain, panelDomain: db.job.panel, notAfter: end + 90 * DAY });
      if ("redirect" in db.job) db.redirect = db.job.redirect;
      db.job.applied = true;
      if (db.wantHttps) askNginx(true, end);
    }
    if (db.nginx.state === "working" && now() - db.nginx.at >= 6) db.nginx.state = db.nginx.next;
    if (db.listsUntil && now() >= db.listsUntil) Object.assign(db, { listsAt: db.listsUntil, listsUntil: 0 });
    if (db.updateUntil && now() >= db.updateUntil) Object.assign(db, { version: "v0.107.99", updateUntil: 0 });
    for (const p of db.profiles) for (const [id, f] of Object.entries(p.focus)) if (f.until <= now()) delete p.focus[id];
  }

  const publicJob = () => {
    const info = jobInfo();
    if (info) delete info.end;
    return info;
  };
  const daysLeft = () => (db.domain ? Math.floor((db.notAfter - now()) / DAY) : null);
  const dnsOf = (p) => ({
    domain: db.domain, dot: db.domain && `${p.client_id}.${db.domain}`, doh: db.domain && `https://${db.domain}/dns-query/${p.client_id}`, ip: LAN_IP,
  });

  // ---------- Who may do what ----------

  const main = () => db.profiles[0];
  const kids = () => db.profiles.slice(1);
  const admin = () => db.session.admin || refuse(403, "admin_only");
  const owned = (id) => kids().find((p) => p.id === Number(id)) || refuse(404, "profile_not_found");
  const open = (id) => {
    const kid = owned(id);
    return kid.privacy ? refuse(403, "profile_private") : kid;
  };
  function current(query) {
    const id = Number(query.get("profile")) || 0;
    const { admin: isAdmin, unlocked } = db.session;
    if (!isAdmin && !unlocked.includes(id)) refuse(403, "profile_locked");
    if (!id) return main();
    const profile = owned(id);
    if (isAdmin && profile.privacy) refuse(403, "profile_private");
    if (profile.pin && !unlocked.includes(id)) refuse(403, "profile_locked");
    return profile;
  }
  const canEdit = (p) => db.session.admin || p.kind !== "kid";
  const editable = (query) => {
    const profile = current(query);
    return canEdit(profile) ? profile : refuse(403, "view_only");
  };
  const owner = (query) => {
    const profile = current(query);
    return db.session.admin || !canEdit(profile) ? refuse(403, "view_only") : profile;
  };
  function newName(value, except) {
    const name = value.trim().split(/\s+/).join(" ");
    if (!NAME_RE.test(name)) refuse(400, "profile_name_invalid");
    if (db.profiles.some((p) => p.id !== except && p.name.toLowerCase() === name.toLowerCase())) refuse(409, "profile_exists");
    return name;
  }

  function listProfiles() {
    const { admin: isAdmin, unlocked } = db.session;
    const items = kids().filter((k) => (isAdmin && (k.privacy < 2 || k.asked)) || unlocked.includes(k.id)).map((k) => ({
      id: k.id, name: k.name, kind: k.kind, dns: isAdmin && k.privacy ? null : dnsOf(k), locked: Boolean(k.pin) && !unlocked.includes(k.id), has_pin: Boolean(k.pin),
      pin_asked: isAdmin && k.asked, can_edit: canEdit(k), internet_off: k.off, internet_off_until: k.offUntil > now() ? iso(k.offUntil) : null, internet_off_reason: offReason(k),
      internet_schedules: k.offRules, private: Boolean(k.privacy),
    }));
    if (isAdmin) items.unshift({ id: 0, name: null, kind: "main", dns: dnsOf(main()), locked: false, can_edit: true });
    return { profiles: items, setup_done: db.done, admin: isAdmin, account_name: main().name };
  }

  // ---------- Blocklists ----------

  const listName = (url) => DEMO_DATA.lists.find((l) => l.url === url)?.name;
  // A made-up number that is always the same for a list
  const ruleCount = (url) => 4000 + ([...url].reduce((sum, c) => (Math.imul(sum, 31) + c.charCodeAt(0)) >>> 0, 7) % 240000);
  const findFilter = (url) => db.filters.find((f) => f.url === url) || refuse(404, "blocklist_missing");

  // ---------- Requests ----------
  // [method, path, answer(data, query, ...path parts)]. An array as the answer is [status, body]

  const PUBLIC = [
    ["GET", /^\/api\/setup$/, () => ({ done: db.done, account: Boolean(db.password), time_zone: db.zone, adguard: db.adguard })],
    ["POST", /^\/api\/signup$/, async (data) => {
      if (db.password) refuse(409, "account_exists");
      const name = newName(data.username, 0);
      checkPassword(data.password, name);
      db.password = await hash(data.password);
      main().name = name;
      db.session = { admin: true, unlocked: [0] };
      return [201, { ok: true }];
    }],
    ["POST", /^\/api\/login$/, async (data) => {
      if (!db.password) refuse(409, "account_missing");
      const name = data.name.trim().split(/\s+/).join(" ").toLowerCase();
      const profile = db.profiles.find((p) => p.name.toLowerCase() === name);
      if (!profile || !(await matches(data.secret, profile.id ? profile.pin : db.password))) refuse(401, "login_failed");
      db.session = { admin: !profile.id, unlocked: [profile.id] };
      return { ok: true, profile: profile.id };
    }],
    ["POST", /^\/api\/pin-help$/, (data) => {
      const kid = kids().find((p) => p.name.toLowerCase() === data.name.trim().toLowerCase());
      if (kid) kid.asked = true;
      return [202, { ok: true }];
    }],
    ["POST", /^\/api\/logout$/, () => {
      db.session = null;
      return { ok: true };
    }],
  ];

  const ROUTES = [
    // Setup
    ["POST", /^\/api\/setup\/adguard$/, async (data) => {
      admin();
      if (db.adguard === "ready") refuse(409, "adguard_ready");
      const username = data.username.trim() || "admin";
      if (data.password) checkPassword(data.password, username);
      await wait(1600);
      db.adguard = "ready";
      return { username, password: data.password ? null : `${random(9, LOWER)}${random(5, LOWER.toUpperCase())}${random(5, DIGITS)}!` };
    }],
    ["GET", /^\/api\/setup\/dns$/, () => admin() && db.dns],
    ["POST", /^\/api\/setup\/dns$/, async (data) => {
      admin();
      if (!["load_balance", "parallel", "fastest_addr"].includes(data.mode) || data.providers.some((p) => !PROVIDERS[p])) refuse(400, "dns_provider_unknown");
      await wait(1500);
      db.dns.mode = data.mode;
      if (data.providers.length) {
        db.dns.providers = Object.keys(PROVIDERS).filter((p) => data.providers.includes(p));
        db.dns.servers = db.dns.providers.map((p) => PROVIDERS[p]);
      }
      return { ok: true, plain: [], failed: [] };
    }],
    ["GET", /^\/api\/setup\/tuning$/, () => admin() && { ...db.tuning, suggested: !db.done && !db.tuningSaved }],
    ["POST", /^\/api\/setup\/tuning$/, (data) => {
      admin();
      const numbers = [data.ratelimit, data.cache_size, data.cache_ttl_min, data.cache_ttl_max];
      if (!numbers.every((n) => Number.isInteger(n) && n >= 0 && n < 2 ** 32) || (data.cache_enabled && !data.cache_size)) refuse(400, "tuning_invalid");
      if (data.cache_ttl_max > 0 && data.cache_ttl_max < data.cache_ttl_min) refuse(400, "tuning_ttl");
      Object.assign(db, { tuning: data, tuningSaved: true });
      return { ok: true };
    }],
    ["GET", /^\/api\/setup\/blocklists$/, () => {
      admin();
      const mine = db.filters.filter((f) => !listName(f.url)).map((f) => ({ name: f.name, note: f.url, url: f.url, group: "mine" }));
      const choices = DEMO_DATA.memory.map((m) => ({ ...m, suggested: m.id === "large" }));
      return {
        lists: [...mine, ...DEMO_DATA.lists], on: db.filters.filter((f) => f.enabled).map((f) => f.url), catalog: true,
        suggested: db.done || db.listsSaved ? [] : choices.find((m) => m.id === db.memory).lists, ram_gb: 8, memory: db.memory, memory_choices: choices, brands: DEMO_DATA.brands,
      };
    }],
    ["PUT", /^\/api\/setup\/blocklists$/, async (data) => {
      admin();
      if (data.memory && !DEMO_DATA.memory.some((m) => m.id === data.memory)) refuse(400, "memory_invalid");
      await wait(900);
      for (const f of db.filters) f.enabled = data.urls.includes(f.url);
      for (const url of new Set(data.urls)) if (listName(url) && !db.filters.some((f) => f.url === url)) db.filters.push({ name: listName(url), url, enabled: true, at: now() });
      Object.assign(db, { listsSaved: true, memory: data.memory || db.memory });
      return { ok: true };
    }],
    ["POST", /^\/api\/setup\/blocklists$/, (data) => {
      admin();
      let parts = null;
      try {
        parts = new URL(data.url.trim());
      } catch {
        // refused below
      }
      if (!parts || !/^https?:$/.test(parts.protocol)) refuse(400, "blocklist_url");
      const url = data.url.trim();
      if (db.filters.some((f) => f.url === url)) refuse(409, "blocklist_exists");
      db.filters.push({ name: `${parts.hostname} · ${parts.pathname.split("/").pop() || parts.hostname}`.slice(0, 100), url, enabled: true, at: now() });
      return [201, { ok: true }];
    }],
    ["GET", /^\/api\/setup\/connection$/, (_, query) => {
      admin();
      if (query.get("name")) return { seen: true };
      return {
        name: `calm-${random(12, "0123456789abcdef")}`, dns: dnsOf(main()), open: { 53: true, 443: true, 853: true },
        lists: db.filters.filter((f) => f.enabled).length + 7, dot_used: true, logging_disabled: main().settings.logging_disabled,
      };
    }],
    ["GET", /^\/api\/setup\/domain$/, (_, query) => {
      admin();
      return {
        domain: db.domain, days_left: daysLeft(), closed_ports: [], redirect: db.redirect, lan_ip: LAN_IP, is_server: false, public_ip: query.get("public") ? PUBLIC_IP : null,
        job: publicJob(), panel_domain: db.panelDomain,
        panel_https: { state: db.nginx.state, error: "", wanted: db.wantHttps, port: NGINX_PORT, url: db.domain && `https://${db.panelDomain || db.domain}:${NGINX_PORT}` },
      };
    }],
    ["POST", /^\/api\/setup\/domain$/, (data) => {
      admin();
      const clean = (value) => (value || "").trim().toLowerCase().replace(/^https?:\/\/|[:/].*$/g, "").replace(/^\*\./, "").replace(/\.+$/, "");
      const domain = clean(data.domain);
      const panel = clean(data.panel_domain);
      if (!DOMAIN_RE.test(domain) || (panel && !DOMAIN_RE.test(panel))) refuse(400, "domain_invalid");
      db.wantHttps = Boolean(data.panel_https);
      db.job = { ...startJob(domain, panel, data.public ? PUBLIC_IP : LAN_IP), redirect: Boolean(data.redirect) };
      return [202, { ok: true }];
    }],
    ["DELETE", /^\/api\/setup\/domain$/, () => {
      admin();
      db.job = null;
      return { ok: true };
    }],
    ["PUT", /^\/api\/setup\/https-redirect$/, (data) => {
      admin();
      if (data.on && !db.domain) refuse(409, "https_missing");
      db.redirect = data.on;
      return { ok: true };
    }],
    ["PUT", /^\/api\/setup\/panel-https$/, (data) => {
      admin();
      if (db.nginx.state === "working") refuse(409, "nginx_working");
      if (data.on && !db.domain) refuse(409, "https_missing");
      db.wantHttps = data.on;
      askNginx(data.on);
      return [202, { ok: true }];
    }],
    ["POST", /^\/api\/setup\/done$/, () => {
      admin();
      db.done = true;
      return { ok: true };
    }],
    ["GET", /^\/api\/certificate$/, () => {
      admin();
      const job = jobInfo();
      return { domain: db.domain, days_left: daysLeft(), problem: null, problem_code: "", auto: db.auto, has_token: db.token, job: job && { state: job.state, error: "" } };
    }],
    ["PUT", /^\/api\/certificate$/, (data) => {
      admin();
      const token = data.token === null || data.token === undefined ? db.token : Boolean(data.token.trim());
      if (data.auto && !token) refuse(400, "cloudflare_missing");
      // The token itself isn't kept, even in this tab
      Object.assign(db, { token, auto: data.auto && token });
      return { ok: true };
    }],
    ["POST", /^\/api\/certificate\/renew$/, () => {
      admin();
      if (!db.domain) refuse(409, "domain_missing");
      if (!db.token) refuse(409, "cloudflare_missing");
      db.job = startJob(db.domain, db.panelDomain, "", true);
      return [202, { ok: true }];
    }],

    // Lists, updates and history
    ["GET", /^\/api\/blocklists$/, () => {
      admin();
      return db.filters.map((f) => ({ name: f.name, url: f.url, enabled: f.enabled, rules: f.enabled ? ruleCount(f.url) : 0, updated: iso(Math.max(f.at, db.listsAt)), mine: !listName(f.url), pending: false }));
    }],
    ["PUT", /^\/api\/blocklists$/, (data) => {
      admin();
      findFilter(data.url).enabled = data.enabled;
      return { ok: true };
    }],
    ["DELETE", /^\/api\/blocklists$/, (_, query) => {
      admin();
      const filter = findFilter(query.get("url"));
      db.filters = db.filters.filter((f) => f !== filter);
      return { ok: true };
    }],
    ["GET", /^\/api\/update$/, () => {
      admin();
      const state = db.updateUntil ? "updating" : db.version === "v0.107.99" ? "updated" : "available";
      return { lists_at: iso(db.listsAt), lists_running: Boolean(db.listsUntil), lists_failed: false, adguard: { state, version: db.version, latest: "v0.107.99", at: now() } };
    }],
    ["POST", /^\/api\/update\/(lists|adguard)$/, (_, __, what) => {
      admin();
      if (db.listsUntil || db.updateUntil) refuse(409, "update_running");
      if (what === "lists") db.listsUntil = now() + 6;
      else db.updateUntil = now() + 12;
      return [202, { ok: true }];
    }],
    ["GET", /^\/api\/logs$/, () => ({ hours: db.hours })],
    ["PUT", /^\/api\/logs$/, (data) => {
      admin();
      if (!Number.isInteger(data.hours) || data.hours < 1 || data.hours > 365 * 24) refuse(400, "log_hours_invalid");
      db.hours = data.hours;
      return { ok: true };
    }],
    ["GET", /^\/api\/status$/, (_, query) => {
      const profile = current(query);
      const last = entries(profile, now() - DAY)[0];
      return { logging_disabled: profile.settings.logging_disabled, last_seen: last ? iso(last.at) : null };
    }],
    ["GET", /^\/api\/stats$/, (_, query) => stats(current(query))],
    ["POST", /^\/api\/stats\/reset$/, (_, query) => {
      editable(query).reset = now();
      return { ok: true };
    }],
    ["POST", /^\/api\/stats\/reset-all$/, () => {
      admin();
      for (const p of db.profiles) p.reset = now();
      return { ok: true };
    }],
    ["GET", /^\/api\/activity$/, (_, query) => activity(current(query))],
    ["GET", /^\/api\/activity\/export$/, (_, query) => {
      const rows = entries(current(query), 0).map((e) => `${iso(e.at)},${e.domain},${e.blocked ? "yes" : "no"}`);
      return new Response(["time,domain,blocked", ...rows, ""].join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8" } });
    }],
    ["GET", /^\/api\/devices$/, () => {
      admin();
      const ips = [...new Set([...Object.keys(HOME), ...Object.keys(db.devices)])];
      const order = (ip) => (ip.includes(":") ? Infinity : ip.split(".").reduce((sum, n) => sum * 256 + Number(n), 0));
      return { devices: ips.sort((a, b) => order(a) - order(b) || 0).map((ip) => ({ ip, name: HOME[ip] || "", this: ip === LAN_IP, profile: db.devices[ip] || 0 })), server_ip: LAN_IP };
    }],
    ["PUT", /^\/api\/devices$/, (data) => {
      admin();
      const ip = ipAddress(data.ip);
      if (!ip || !homeIp(ip)) refuse(400, "device_ip_invalid");
      if (kids().some((p) => p.privacy && p.id === db.devices[ip] && p.id !== data.profile)) refuse(403, "profile_private");
      if (data.profile) db.devices[ip] = owned(data.profile).id;
      else delete db.devices[ip];
      return { ok: true };
    }],

    // Services, focus and schedules
    ["GET", /^\/api\/services\/catalog$/, () => DEMO_DATA.catalog],
    ["GET", /^\/api\/services$/, (_, query) => {
      const p = current(query);
      const focus = Object.entries(p.focus);
      return {
        blocked: [...p.own].sort(), locked: Object.fromEntries(focus.map(([id, f]) => [id, iso(f.until)])),
        stoppable: focus.filter(([, f]) => !f.locked).map(([id]) => id).sort(), scheduled: scheduled(p),
      };
    }],
    ["PUT", /^\/api\/services$/, (data, query) => {
      const p = editable(query);
      if (data.blocked.some((s) => !known.has(s))) refuse(400, "service_unknown");
      // Services held by Focus or a schedule keep the state they had before
      const held = new Set([...Object.keys(p.focus), ...scheduled(p)]);
      p.own = [...new Set([...data.blocked.filter((s) => !held.has(s)), ...p.own.filter((s) => held.has(s))])];
      return { ok: true };
    }],
    ["POST", /^\/api\/focus$/, (data, query) => {
      const p = editable(query);
      if (!data.services.length || !Number.isInteger(data.minutes) || data.minutes < 1 || data.minutes > 43200) refuse(400, "focus_invalid");
      if (data.services.some((s) => !known.has(s))) refuse(400, "service_unknown");
      for (const s of data.services) p.focus[s] = { until: Math.max(now() + data.minutes * 60, p.focus[s]?.until || 0), locked: (data.locked ?? true) || Boolean(p.focus[s]?.locked) };
      return { ok: true };
    }],
    ["DELETE", /^\/api\/focus\/([^/]+)$/, (_, query, id) => {
      const p = editable(query);
      if (p.focus[id]?.locked) refuse(403, "focus_locked");
      delete p.focus[id];
      return { ok: true };
    }],
    ["GET", /^\/api\/schedules$/, (_, query) => ({
      time_zone: db.zone,
      rules: current(query).schedules.map((r) => ({ ...r, active: blocking(r), locked_now: lockedNow(r) })).sort((a, b) => minutes(a.start) - minutes(b.start) || a.id - b.id),
    })],
    ["POST", /^\/api\/schedules$/, (data, query) => {
      const p = editable(query);
      const values = scheduleValues(data);
      p.schedules.push({ id: db.nextRule++, ...values });
      return [201, { ok: true }];
    }],
    ["PUT", /^\/api\/schedules\/(\d+)$/, (data, query, id) => {
      Object.assign(ownRule(editable(query), id), scheduleValues(data));
      return { ok: true };
    }],
    ["DELETE", /^\/api\/schedules\/(\d+)$/, (_, query, id) => {
      const p = editable(query);
      const rule = ownRule(p, id);
      p.schedules = p.schedules.filter((r) => r !== rule);
      return { ok: true };
    }],
    ["PUT", /^\/api\/me\/time-zone$/, (data) => {
      admin();
      try {
        new Intl.DateTimeFormat("en", { timeZone: data.time_zone });
      } catch {
        refuse(400, "time_zone_invalid");
      }
      if (db.profiles.some((p) => p.schedules.some(lockedNow))) refuse(403, "schedule_locked");
      db.zone = data.time_zone;
      return { ok: true, time_zone: db.zone };
    }],

    // Own rules and settings
    ["GET", /^\/api\/custom-blocks$/, (_, query) => {
      const sites = [...current(query).sites].sort((a, b) => (a.domain < b.domain ? -1 : 1));
      const names = (test) => sites.filter(test).map((s) => s.domain);
      return { domains: names((s) => !s.allow && s.domain.includes(".")), tlds: names((s) => !s.allow && !s.domain.includes(".")), allowed: names((s) => s.allow) };
    }],
    ["POST", /^\/api\/custom-blocks$/, (data, query) => {
      const p = editable(query);
      const domain = data.tld ? ending(data.domain) : siteName(data.domain);
      if (!domain) refuse(400, data.tld ? "tld_invalid" : "site_invalid");
      if (p.sites.some((s) => s.domain === domain)) refuse(409, "custom_exists");
      p.sites.push({ domain, allow: Boolean(data.allow) && !data.tld });
      return { ok: true, domain };
    }],
    ["DELETE", /^\/api\/custom-blocks\/(.+)$/, (_, query, domain) => {
      const p = editable(query);
      p.sites = p.sites.filter((s) => s.domain !== domain.toLowerCase());
      return { ok: true };
    }],
    ["GET", /^\/api\/rewrites$/, (_, query) => ({ rewrites: [...current(query).rewrites].sort((a, b) => (a.domain < b.domain ? -1 : 1)) })],
    ["POST", /^\/api\/rewrites$/, (data, query) => {
      const p = editable(query);
      const domain = exactName(data.domain);
      if (!domain || overlaps(domain, db.domain) || overlaps(domain, db.panelDomain)) refuse(400, "site_invalid");
      const answer = ipAddress(data.answer) || exactName(data.answer);
      if (!answer) refuse(400, "rewrite_answer_invalid");
      if (p.rewrites.some((r) => r.domain === domain)) refuse(409, "rewrite_exists");
      p.rewrites.push({ domain, answer });
      return { ok: true, domain, answer };
    }],
    ["DELETE", /^\/api\/rewrites\/(.+)$/, (_, query, domain) => {
      const p = editable(query);
      p.rewrites = p.rewrites.filter((r) => r.domain !== domain.toLowerCase());
      return { ok: true };
    }],
    ["GET", /^\/api\/settings$/, (_, query) => current(query).settings],
    ["PUT", /^\/api\/settings$/, (data, query) => {
      const { settings } = editable(query);
      if (Object.keys(data.safe_search || {}).some((e) => !ENGINES.includes(e))) refuse(400, "engine_unknown");
      for (const [key, value] of Object.entries(data)) {
        if (key === "safe_search") Object.assign(settings.safe_search, value);
        else if (key in settings && typeof value === "boolean") settings[key] = value;
      }
      return { ok: true };
    }],

    // Profiles
    ["GET", /^\/api\/profiles$/, listProfiles],
    ["POST", /^\/api\/profiles$/, async (data) => {
      admin();
      const kind = data.kind || "kid";
      if (!PRESETS[kind]) refuse(400, "profile_kind_invalid");
      if (data.preset && !PRESETS[kind][data.preset]) refuse(400, "preset_unknown");
      const name = newName(data.name);
      if (data.pin) checkPassword(data.pin, name);
      if (data.privacy && kind === "kid") refuse(400, "privacy_kind");
      if (data.privacy && !data.pin) refuse(400, "privacy_pin");
      const id = Math.max(...db.profiles.map((p) => p.id)) + 1;
      const profile = Object.assign(newProfile(id, name, kind), { pin: data.pin ? await hash(data.pin) : null, privacy: data.privacy || 0 });
      const { settings } = profile;
      settings.safebrowsing_enabled = settings.risky_tlds_blocked = true;
      if (kind === "kid") {
        settings.parental_enabled = true;
        for (const e of ENGINES) settings.safe_search[e] = true;
      }
      if (data.preset) {
        const [adult, switches, groups] = PRESETS[kind][data.preset];
        settings.parental_enabled ||= adult;
        for (const key of switches) settings[key] = true;
        profile.own = services.filter((s) => groups.includes(s.group)).map((s) => s.id);
      }
      db.profiles.push(profile);
      return [201, { id, name, kind }];
    }],
    ["PUT", /^\/api\/profiles\/(\d+)$/, (data, _, id) => {
      admin();
      const kid = open(id);
      kid.name = newName(data.name, kid.id);
      return { ok: true, name: kid.name };
    }],
    ["DELETE", /^\/api\/profiles\/(\d+)$/, (_, __, id) => {
      admin();
      const kid = owned(id);
      db.profiles = db.profiles.filter((p) => p !== kid);
      for (const [ip, profile] of Object.entries(db.devices)) if (profile === kid.id) delete db.devices[ip];
      return { ok: true };
    }],
    ["POST", /^\/api\/profiles\/(\d+)\/unlock$/, async (data, _, id) => {
      admin();
      const kid = open(id);
      if (kid.pin && !(await matches(data.pin, kid.pin))) refuse(400, "pin_wrong");
      if (!db.session.unlocked.includes(kid.id)) db.session.unlocked.push(kid.id);
      return { ok: true };
    }],
    ["PUT", /^\/api\/profiles\/(\d+)\/pin$/, async (data, _, id) => {
      admin();
      const kid = owned(id);
      if (kid.privacy && !data.pin) refuse(400, "privacy_pin");
      if (data.pin) checkPassword(data.pin, kid.name);
      Object.assign(kid, { pin: data.pin ? await hash(data.pin) : null, asked: false });
      return { ok: true };
    }],
    ["DELETE", /^\/api\/profiles\/(\d+)\/pin-help$/, (_, __, id) => {
      admin();
      owned(id).asked = false;
      return { ok: true };
    }],
    ["PUT", /^\/api\/profiles\/(\d+)\/internet$/, (data, _, id) => {
      admin();
      const kid = owned(id);
      const timer = data.off && data.minutes !== undefined && data.minutes !== null;
      if (timer && !(data.minutes >= 1 && data.minutes <= 10080)) refuse(400, "internet_minutes_invalid");
      Object.assign(kid, { off: data.off && !timer, offUntil: timer ? now() + data.minutes * 60 : 0 });
      return { ok: true, internet_off: data.off };
    }],
    ["POST", /^\/api\/profiles\/(\d+)\/internet-schedules$/, (data, _, id) => {
      admin();
      const kid = owned(id);
      const time = checkDays(data);
      kid.offRules.push({ id: db.nextOff++, ...time });
      return [201, { ok: true }];
    }],
    ["DELETE", /^\/api\/profiles\/(\d+)\/internet-schedules\/(\d+)$/, (_, __, id, rule) => {
      admin();
      const kid = owned(id);
      kid.offRules = kid.offRules.filter((r) => r.id !== Number(rule));
      return { ok: true };
    }],
    ["PUT", /^\/api\/me\/pin$/, async (data, query) => {
      const profile = owner(query);
      if (!(await matches(data.old, profile.pin))) refuse(400, "pin_wrong");
      checkPassword(data.new, profile.name);
      profile.pin = await hash(data.new);
      return { ok: true };
    }],
    ["DELETE", /^\/api\/me\/privacy$/, (_, query) => {
      owner(query).privacy = 0;
      return { ok: true };
    }],
    ["GET", /^\/api\/admin\/accounts$/, () => {
      admin();
      const linked = (id) => Object.values(db.devices).filter((p) => p === id).length;
      return {
        accounts: db.profiles.map((p) => ({
          id: p.id, name: p.name, kind: p.kind, client_id: p.client_id, created_at: p.created, online: p.id ? 0 : 1, devices: linked(p.id), dns: p.privacy ? {} : dnsOf(p),
          ...(p.id && { has_pin: Boolean(p.pin), can_pause: true, paused: p.off || p.offUntil > now(), offline: Boolean(offReason(p)), private: Boolean(p.privacy) }),
        })),
      };
    }],
    ["POST", /^\/api\/admin\/accounts\/(\d+)\/sign-out$/, (_, __, id) => {
      admin();
      if (Number(id)) owned(id);
      return { ok: true };
    }],
  ];

  function ownRule(profile, id) {
    const rule = profile.schedules.find((r) => r.id === Number(id)) || refuse(404, "schedule_not_found");
    return lockedNow(rule) ? refuse(403, "schedule_locked") : rule;
  }

  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  async function answer(address, options = {}) {
    const url = new URL(address, "http://demo");
    const method = options.method || "GET";
    const find = (routes) => {
      for (const [verb, path, run] of routes) {
        const parts = verb === method && path.exec(url.pathname);
        if (parts) return [run, parts.slice(1).map(decodeURIComponent)];
      }
      return null;
    };
    await wait(60);
    tick();
    try {
      let route = find(PUBLIC);
      if (!route) {
        route = find(ROUTES) || refuse(404, "not_found");
        if (!db.session) refuse(401, "login_required");
      }
      const data = options.body ? JSON.parse(options.body) : {};
      const result = await route[0](data, url.searchParams, ...route[1]);
      if (result instanceof Response) return result;
      return Array.isArray(result) && typeof result[0] === "number" ? json(...result) : json(200, result);
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      return json(error.status, { detail: error.detail });
    } finally {
      save();
    }
  }

  const realFetch = window.fetch.bind(window);
  window.fetch = (address, options) => {
    if (typeof address === "string" && address.startsWith("/api/")) return answer(address, options);
    // The connection test asks the visitor's made-up domain, which may belong to someone
    if (typeof address === "string" && address.includes("/dns-query/")) return wait(1500).then(() => new Response(""));
    return realFetch(address, options);
  };
})();
