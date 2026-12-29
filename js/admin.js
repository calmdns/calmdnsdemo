// ---------- Admin page ----------
// Admin only: all accounts. Delete, password, internet and sign-out are done from here.

const $ = (id) => document.getElementById(id);
let accounts = [];

async function api(path, method = "GET", data) {
  const response = await fetch(path, { method, headers: data ? { "Content-Type": "application/json" } : {}, body: data && JSON.stringify(data) });
  const body = await response.json().catch(() => ({}));
  if (response.status === 401) location.replace("login.html");
  if (response.status === 403) location.replace("profiles.html"); // a profile's owner goes back to their own panel
  if (!response.ok) throw new Error(tError(body.detail));
  return body;
}

function button(key, run, extra = "") {
  const el = document.createElement("button");
  el.type = "button";
  el.className = `btn btn-ghost btn-sm ${extra}`;
  el.textContent = t(key);
  el.addEventListener("click", async () => {
    el.disabled = true;
    $("admin-error").hidden = true;
    try {
      if ((await run()) !== false) await load();
    } catch (error) {
      $("admin-error").textContent = error.message;
      $("admin-error").hidden = false;
    }
    el.disabled = false;
  });
  return el;
}

async function changePin(account) {
  const answer = await askPassword({ title: t("pin.prompt", { name: account.name }), name: account.name, optional: account.has_pin && !account.private });
  return answer ? api(`/api/profiles/${account.id}/pin`, "PUT", { pin: answer.next }) : false;
}

function removeAccount(account) {
  return confirm(t("profiles.delete.confirm", { name: account.name })) ? api(`/api/profiles/${account.id}`, "DELETE") : false;
}

function row(account) {
  const li = document.createElement("li");
  const main = account.kind === "main";
  const name = document.createElement("b");
  name.textContent = account.name;

  const facts = document.createElement("span");
  facts.className = "panel-note";
  const created = new Date(`${account.created_at.replace(" ", "T")}Z`);
  facts.textContent = [
    t(main ? "admin.kind.main" : `profiles.kind.${account.kind}`),
    t(account.online ? "admin.online" : "admin.offline"),
    !main && t(account.has_pin ? "admin.pin" : "admin.nopin"),
    account.private && `🔒 ${t("privacy.tag")}`,
    account.offline && t("admin.paused"),
    t("admin.devicecount", { count: account.devices }),
    t("admin.created", { date: new Intl.DateTimeFormat(locale(), { dateStyle: "medium" }).format(created) }),
  ].filter(Boolean).join(" · ");

  const info = document.createElement("div");
  info.className = "account-info";
  info.append(name, facts);
  // The DNS addresses of this account
  for (const [label, value] of [["IP", account.dns.ip], ["Domain", account.dns.domain], ["DoH", account.dns.doh], ["DoT", account.dns.dot]]) {
    if (!value) continue;
    const line = document.createElement("span");
    line.className = "account-dns";
    const code = document.createElement("code");
    code.textContent = value;
    line.append(`${label}: `, code);
    info.append(line);
  }

  const actions = document.createElement("div");
  actions.className = "account-actions";
  if (account.online) actions.append(button(main ? "admin.signout.others" : "admin.signout", () => api(`/api/admin/accounts/${account.id}/sign-out`, "POST")));
  if (!main) {
    if (account.can_pause) actions.append(button(account.paused ? "admin.resume" : "admin.pause", () => api(`/api/profiles/${account.id}/internet`, "PUT", { off: !account.paused })));
    actions.append(button(account.has_pin ? "pin.change" : "pin.set", () => changePin(account)));
    actions.append(button("profiles.delete", () => removeAccount(account), "btn-danger"));
  }
  li.append(info, actions);
  return li;
}

function render() {
  const query = $("account-search").value.trim().toLocaleLowerCase(currentLang());
  const shown = accounts.filter((a) => `${a.name} ${a.client_id}`.toLocaleLowerCase(currentLang()).includes(query));
  $("account-list").replaceChildren(...shown.map(row));
  $("account-count").textContent = `(${accounts.length})`;
  $("account-empty").hidden = shown.length > 0;
}

async function load() {
  accounts = (await api("/api/admin/accounts")).accounts;
  render();
}

$("account-search").addEventListener("input", render);
$("logout").addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST" }).catch(() => {});
  location.replace("login.html");
});

load()
  .catch((error) => {
    $("admin-error").textContent = error.message;
    $("admin-error").hidden = false;
  })
  .finally(() => ($("admin").hidden = false));
