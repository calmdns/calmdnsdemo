// Final check: do AdGuard Home and the blocklists work, and which DNS ports get from this device to Calm DNS?
// Some hosting providers, routers and firewalls block them. Runs by itself when the setup reaches the step or the box is opened in the panel.
// Used by the panel (Setup tab) and the "Connect this device" step of the setup. Uses api() of the page and t() of i18n.js.
//   443: the browser sends a real encrypted DNS request.
//   53:  browsers aren't allowed to use this port, so the user runs a command and we watch whether the request arrives.
//   853: can't be tested from a browser; it counts as working if a device has used it lately.

const CONNECTION_WAIT_MS = 2 * 60 * 1000;

// The question "label.example.com, type A" as a DNS message, written the way DoH expects it in the address
function dohQuestion(label) {
  const bytes = [0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0];
  for (const part of [label, "example", "com"]) bytes.push(part.length, ...[...part].map((c) => c.charCodeAt(0)));
  bytes.push(0, 0, 1, 0, 1);
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

async function dohWorks(doh, label) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 8000);
  try {
    // The answer can't be read from another address, but it only arrives if the port and the certificate work
    await fetch(`${doh}?dns=${dohQuestion(label)}`, { mode: "no-cors", cache: "no-store", credentials: "omit", signal: stop.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// The address for port 53. A cloud server may only know its internal address; the one in the address bar is known to work from here
function plainAddress(ip) {
  const host = location.hostname;
  return /^\d+(\.\d+){3}$/.test(host) && !host.startsWith("127.") ? host : ip;
}

function connectionAdvice({ plain, doh }, dns, ip) {
  if (plain === "ok" && doh === "ok") return t("conn.all");
  if (plain === "ok") return t(dns.doh ? "conn.use.plain" : "conn.plain.only", { ip });
  if (plain !== "fail") return "";
  if (doh === "ok") return t("conn.use.encrypted", { doh: dns.doh, dot: dns.dot });
  return t(dns.doh ? "conn.none" : "conn.use.domain");
}

function buildConnectionCheck(box) {
  const make = (tag, className = "", text = "") => Object.assign(document.createElement(tag), { className, textContent: text });
  const rows = {};
  const list = make("ul", "conn-list");
  list.hidden = true;
  for (const name of ["adguard", "lists", "plain", "doh", "dot"]) {
    const li = make("li");
    rows[name] = make("span", "conn-state");
    li.append(make("span", "", name === "adguard" ? "AdGuard Home" : t(`conn.${name}`)), rows[name]);
    list.append(li);
  }
  const start = make("button", "btn btn-ghost btn-sm", t("conn.start"));
  start.type = "button";
  const outside = make("button", "btn btn-ghost btn-sm", t("conn.test"));
  outside.type = "button";
  outside.hidden = true;
  const test = make("div", "conn-test");
  test.hidden = true;
  const command = make("pre", "guide-command");
  const copy = make("button", "btn btn-ghost btn-sm", t("setup.copy"));
  copy.type = "button";
  test.append(make("p", "guide-note", t("conn.command")), command, copy);
  const advice = make("p", "conn-advice");
  advice.setAttribute("role", "status");
  advice.hidden = true;
  const buttons = make("div", "conn-buttons");
  buttons.append(start, outside);
  box.append(make("p", "guide-note", t("conn.note")), list, test, advice, buttons);

  const show = (name, state, key) => {
    rows[name].dataset.state = state;
    rows[name].textContent = t(key);
  };
  const say = (text, state = "") => {
    advice.textContent = text;
    advice.dataset.state = state;
    advice.hidden = !text;
  };

  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(command.textContent);
      copy.textContent = t("setup.copied");
      setTimeout(() => (copy.textContent = t("setup.copy")), 1500);
    } catch {
      getSelection().selectAllChildren(command); // no clipboard permission: the user can copy the selected text
    }
  });

  // Waits until the request with this name is in AdGuard's log
  async function arrived(label) {
    const end = Date.now() + CONNECTION_WAIT_MS;
    while (Date.now() < end) {
      if (!box.offsetParent) return null; // the user went to another step or tab
      const { seen } = await api(`/api/setup/connection?name=${label}`).catch(() => ({}));
      if (seen) return true;
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
    return false;
  }

  let last = null; // the result of the automatic part, needed for the advice after the port 53 test

  // Everything that works without the user
  async function check() {
    say("");
    outside.hidden = true;
    list.hidden = false;
    for (const name of Object.keys(rows)) show(name, "wait", "conn.checking");
    const info = await api("/api/setup/connection");
    const { dns, name } = info;
    const ip = plainAddress(dns.ip);
    const result = { plain: "", doh: "" };
    last = { dns, name, ip, result };
    show("adguard", "ok", "conn.ok");
    show("lists", info.lists ? "ok" : "fail", info.lists ? "conn.loaded" : "conn.empty");

    if (!dns.doh) {
      for (const row of ["doh", "dot"]) show(row, "", "conn.nodomain");
    } else {
      if (!info.open["853"]) show("dot", "fail", "conn.closed");
      else show("dot", info.dot_used ? "ok" : "", info.dot_used ? "conn.ok" : "conn.unknown");
      result.doh = info.open["443"] && (await dohWorks(dns.doh, `${name}h`)) ? "ok" : "fail";
      show("doh", result.doh, result.doh === "ok" ? "conn.ok" : info.open["443"] ? "conn.fail" : "conn.closed");
    }

    if (!info.open["53"]) {
      result.plain = "fail";
      show("plain", "fail", "conn.closed");
      return say(t("conn.stopped"), "fail");
    }
    show("plain", "ok", "conn.local");
    if (info.logging_disabled) return say(t("conn.nolog"));
    if (result.doh === "fail" && info.open["443"]) say(t("conn.doh.fail"), "fail");
    outside.hidden = !ip;
  }

  // Port 53 from another computer
  async function checkOutside() {
    const { dns, name, ip, result } = last;
    say("");
    command.textContent = `nslookup ${name}.example.com ${ip}`;
    test.hidden = false;
    show("plain", "wait", "conn.wait");
    const seen = await arrived(name);
    test.hidden = true;
    if (seen === null) return show("plain", "", "conn.untested");
    result.plain = seen ? "ok" : "fail";
    show("plain", result.plain, seen ? "conn.ok" : "conn.fail");
    say(connectionAdvice(result, dns, ip), seen || result.doh === "ok" ? "ok" : "fail");
  }

  async function run(work) {
    if (start.disabled) return;
    start.disabled = outside.disabled = true;
    try {
      await work();
    } catch (error) {
      list.hidden = true;
      outside.hidden = true;
      say(error.message, "fail");
    } finally {
      start.disabled = outside.disabled = false;
    }
  }

  start.addEventListener("click", () => run(check));
  outside.addEventListener("click", () => run(checkOutside));
  // The first check starts by itself as soon as the box can be seen
  const seen = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    seen.disconnect();
    run(check);
  });
  seen.observe(box);
}

document.querySelectorAll("[data-connection]").forEach(buildConnectionCheck);
