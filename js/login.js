// ---------- Sign in ----------
// The admin uses their name and password, a profile's owner (e.g. a child) their own; they see only their own profile.

const $ = (id) => document.getElementById(id);

$("login").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = $("name").value.trim();
  const secret = $("secret").value;
  if (!name || !secret) return ($("error").textContent = t("login.both"));
  $("submit").disabled = true;
  $("error").textContent = "";
  try {
    const response = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, secret, remember: $("remember").checked }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(tError(body.detail));
    location.replace(body.profile ? `panel.html?profile=${body.profile}` : "profiles.html");
  } catch (error) {
    $("error").textContent = error instanceof TypeError ? t("error.network") : error.message;
    $("secret").value = "";
    $("submit").disabled = false;
  }
});

// Forgot the password: the admin sees the request on the profile page
$("forgot").addEventListener("click", () => {
  const open = $("forgot-form").hidden;
  $("forgot-form").hidden = !open;
  $("forgot").setAttribute("aria-expanded", open);
  if (!open) return;
  $("forgot-name").value ||= $("name").value;
  $("forgot-name").focus();
});

$("forgot-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = $("forgot-name").value.trim();
  if (!name) return $("forgot-name").focus();
  $("forgot-send").disabled = true;
  try {
    const response = await fetch("/api/pin-help", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    const body = await response.json().catch(() => ({}));
    $("forgot-state").textContent = response.ok ? t("login.forgot.sent") : tError(body.detail);
  } catch {
    $("forgot-state").textContent = t("error.network");
  }
  $("forgot-send").disabled = false;
});

// Go to setup if there is no account yet
fetch("/api/setup").then((r) => r.json()).then((setup) => {
  if (setup.account === false) location.replace("index.html");
}).catch(() => {});
