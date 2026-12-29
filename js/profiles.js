// ---------- Profile selection ----------
// The main profile and extra profiles (child, work, other). The selected one opens in the panel (panel.html?profile=ID).
// "Manage profiles" renames or deletes extra profiles.

const grid = document.getElementById("profile-grid");
const form = document.getElementById("profile-form");
const nameInput = document.getElementById("profile-name-input");
const formError = document.getElementById("profile-form-error");
const manageButton = document.getElementById("profiles-manage");

const state = { profiles: [], managing: false, editing: null, kind: "kid" };

async function api(path, options) {
  const response = await fetch(path, options);
  const body = await response.json().catch(() => ({}));
  if (response.status === 401) location.replace("login.html");
  if (!response.ok) throw new Error(tError(body.detail));
  return body;
}

// Extra profiles get a fixed color based on their name
function hue(name) {
  let sum = 0;
  for (const char of name) sum = (sum * 31 + char.codePointAt(0)) % 360;
  return sum;
}

function avatar(text, color) {
  const span = document.createElement("span");
  span.className = "profile-avatar";
  span.textContent = text.slice(0, 1).toLocaleUpperCase(currentLang());
  if (color !== undefined) span.style.setProperty("--hue", color);
  return span;
}

function profileCard(profile) {
  const li = document.createElement("li");
  const extra = profile.kind !== "main";
  const name = extra ? profile.name : t("profiles.me");

  const card = document.createElement(state.managing ? "div" : "a");
  card.className = `profile-card ${extra ? "extra" : "me"}`;
  if (!state.managing) {
    card.href = profile.id ? `panel.html?profile=${profile.id}` : "panel.html";
  }
  card.append(avatar(name, extra ? hue(profile.name) : undefined));

  const label = document.createElement("span");
  label.className = "profile-label";
  label.textContent = name;
  card.append(label);

  if (extra) {
    const tag = document.createElement("span");
    tag.className = "profile-tag";
    tag.textContent = t(`profiles.kind.${profile.kind}`);
    card.append(tag);
  }
  if (profile.private) {
    const tag = document.createElement("span");
    tag.className = "profile-tag";
    tag.textContent = `🔒 ${t("privacy.tag")}`;
    card.append(tag);
    if (!state.managing) {
      card.addEventListener("click", (event) => {
        event.preventDefault();
        alert(t("error.profile_private"));
      });
    }
  } else if (profile.locked && !state.managing) {
    card.addEventListener("click", (event) => {
      event.preventDefault();
      openUnlock(profile);
    });
  }
  li.append(card);

  if (state.managing && extra) {
    const actions = document.createElement("div");
    actions.className = "profile-actions";
    const rename = document.createElement("button");
    rename.type = "button";
    rename.className = "btn btn-ghost btn-sm";
    rename.textContent = t("profiles.rename");
    rename.addEventListener("click", () => openForm(profile));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn btn-ghost btn-sm btn-danger";
    remove.textContent = t("profiles.delete");
    remove.addEventListener("click", () => deleteProfile(profile, remove));
    const pin = document.createElement("button");
    pin.type = "button";
    pin.className = "btn btn-ghost btn-sm";
    pin.textContent = t(profile.has_pin ? "pin.change" : "pin.set");
    pin.addEventListener("click", () => changePin(profile));
    // A private profile only gets a new password or is deleted here (its internet can be turned off on the admin page)
    actions.append(...(profile.private ? [pin, remove] : [rename, pin, remove]));
    li.append(actions);
  }
  return li;
}

// "Forgot your password?" requests from the sign-in page (only the admin gets them)
function renderPinRequests() {
  document.getElementById("pin-requests").replaceChildren(...state.profiles.filter((p) => p.pin_asked).map((profile) => {
    const box = document.createElement("div");
    box.className = "pin-request";
    const text = document.createElement("p");
    text.textContent = t("pin.asked", { name: profile.name });
    const set = document.createElement("button");
    set.type = "button";
    set.className = "btn btn-primary btn-sm";
    set.textContent = t("pin.asked.set");
    set.addEventListener("click", () => changePin(profile));
    const ignore = document.createElement("button");
    ignore.type = "button";
    ignore.className = "btn btn-ghost btn-sm";
    ignore.textContent = t("pin.asked.ignore");
    ignore.addEventListener("click", async () => {
      try {
        await api(`/api/profiles/${profile.id}/pin-help`, { method: "DELETE" });
        await loadProfiles();
      } catch (error) {
        alert(error.message);
      }
    });
    box.append(text, set, ignore);
    return box;
  }));
}

function render() {
  renderPinRequests();
  grid.replaceChildren(...state.profiles.map(profileCard));
  const kids = state.profiles.filter((p) => p.kind !== "main").length;

  if (!state.managing) {
    const li = document.createElement("li");
    const add = document.createElement("button");
    add.type = "button";
    add.className = "profile-card add";
    const plus = document.createElement("span");
    plus.className = "profile-avatar";
    plus.textContent = "+";
    const label = document.createElement("span");
    label.className = "profile-label";
    label.textContent = t("profiles.add");
    add.append(plus, label);
    add.addEventListener("click", () => openForm(null));
    li.append(add);
    grid.append(li);
  }

  manageButton.textContent = t(state.managing ? "profiles.done" : "profiles.manage");
  manageButton.hidden = !kids && !state.managing;
}

// New profile (profile = null) or rename
function openForm(profile) {
  state.editing = profile;
  form.hidden = false;
  document.getElementById("unlock-form").hidden = true;
  document.getElementById("pin-field").hidden = document.getElementById("pin-note").hidden = Boolean(profile);
  document.getElementById("profile-pin-input").value = "";
  document.getElementById("privacy-field").hidden = true;
  formError.textContent = "";
  nameInput.value = profile ? profile.name : "";
  // The type can only be chosen for a new profile
  document.getElementById("profile-kinds").hidden = Boolean(profile);
  document.getElementById("profile-presets").hidden = Boolean(profile);
  if (!profile) setKind("kid");
  document.getElementById("profile-form-submit").textContent = t(profile ? "profiles.save" : "profiles.create");
  nameInput.focus();
}

// The profile is opened with its password
function openUnlock(profile) {
  const box = document.getElementById("unlock-form");
  closeForm();
  box.hidden = false;
  document.getElementById("unlock-label").textContent = t("pin.enter", { name: profile.name });
  document.getElementById("unlock-error").textContent = "";
  const input = document.getElementById("unlock-pin");
  input.value = "";
  input.focus();
  box.onsubmit = async (event) => {
    event.preventDefault();
    try {
      await api(`/api/profiles/${profile.id}/unlock`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin: input.value }) });
      location.href = `panel.html?profile=${profile.id}`;
    } catch (error) {
      document.getElementById("unlock-error").textContent = error.message;
      input.value = "";
    }
  };
}

async function changePin(profile) {
  const answer = await askPassword({ title: t("pin.prompt", { name: profile.name }), name: profile.name, optional: profile.has_pin && !profile.private });
  if (!answer) return;
  try {
    await api(`/api/profiles/${profile.id}/pin`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin: answer.next }) });
    await loadProfiles();
  } catch (error) {
    alert(error.message);
  }
}

document.getElementById("logout").addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST" }).catch(() => {});
  location.replace("login.html");
});

function closeForm() {
  form.hidden = true;
  state.editing = null;
}

document.getElementById("profile-form-cancel").addEventListener("click", closeForm);

function setKind(kind) {
  state.kind = kind;
  document.querySelectorAll("#profile-kinds .chip").forEach((chip) => chip.setAttribute("aria-pressed", chip.dataset.kind === kind));
  renderPresets(document.getElementById("profile-presets"), kind);
  const note = document.getElementById("pin-note");
  note.dataset.i18n = kind === "kid" ? "pin.note" : "oobe.kids.pin.note";
  note.textContent = t(note.dataset.i18n);
  // A child's profile always stays open to the admin
  document.getElementById("privacy-field").hidden = kind === "kid";
  document.getElementById("profile-privacy").value = "0";
  document.getElementById("privacy-note").hidden = true;
}

document.getElementById("profile-privacy").addEventListener("change", ({ target }) => {
  document.getElementById("privacy-note").hidden = target.value === "0";
});

document.querySelectorAll("#profile-kinds .chip").forEach((chip) => chip.addEventListener("click", () => setKind(chip.dataset.kind)));

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = nameInput.value.trim();
  if (!name) {
    formError.textContent = t("error.profile_name_invalid");
    return;
  }
  const button = document.getElementById("profile-form-submit");
  button.disabled = true;
  try {
    const editing = state.editing;
    await api(editing ? `/api/profiles/${editing.id}` : "/api/profiles", {
      method: editing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        editing ? { name } : { name, kind: state.kind, preset: document.getElementById("profile-presets").dataset.value, pin: document.getElementById("profile-pin-input").value, privacy: Number(document.getElementById("profile-privacy").value) },
      ),
    });
    closeForm();
    await loadProfiles();
  } catch (error) {
    formError.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

async function deleteProfile(profile, button) {
  if (!confirm(t("profiles.delete.confirm", { name: profile.name }))) return;
  button.disabled = true;
  try {
    await api(`/api/profiles/${profile.id}`, { method: "DELETE" });
    await loadProfiles();
  } catch (error) {
    button.disabled = false;
    alert(error.message);
  }
}

manageButton.addEventListener("click", () => {
  state.managing = !state.managing;
  closeForm();
  render();
});

async function loadProfiles() {
  const data = await api("/api/profiles");
  // A profile's owner has no other profile to choose
  if (!data.admin) return location.replace(`panel.html?profile=${data.profiles[0].id}`);
  state.profiles = data.profiles;
  if (state.managing && !state.profiles.some((p) => p.kind !== "main")) state.managing = false;
  render();
}

async function init() {
  await loadProfiles();
  document.getElementById("profiles").hidden = false;
}

init().catch((error) => {
  document.getElementById("profiles").hidden = false;
  document.getElementById("profile-form-error").textContent = error.message;
  form.hidden = false;
});
