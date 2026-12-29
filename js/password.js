// ---------- Passwords ----------
// Checks a new password (the server checks it again) and asks for passwords without showing them on the screen.

const MIN_PASSWORD = 10;
// A short version of the server's list
const COMMON_WORD = /^[^a-z]*(p[a@]ssw[o0]rd|passwort|motdepasse|contrase(ñ|n)a|qwert[yz](uiop)?|azerty(uiop)?|iloveyou|welcome|willkommen|admin(istrator)?|letmein|changeme|calmdns)[^a-z]*$/i;

function passwordProblem(password, name = "") {
  if (password.length < MIN_PASSWORD) return "error.password_short";
  if (/^\d+$/.test(password) || new Set(password).size < 5 || COMMON_WORD.test(password) || (name.length > 2 && password.toLowerCase().includes(name.toLowerCase()))) return "error.password_weak";
  return "";
}

// Returns { old, next }, or null if cancelled. old: also ask for the current password. optional: an empty new password is allowed
function askPassword({ title, name = "", old = false, optional = false }) {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "confirm-dialog";
    const form = document.createElement("form");
    form.className = "dialog-form";
    form.noValidate = true;
    const heading = document.createElement("h2");
    heading.textContent = title;
    form.append(heading);

    const field = (key, autocomplete) => {
      const label = document.createElement("label");
      label.textContent = t(key);
      const input = document.createElement("input");
      input.type = "password";
      input.className = "service-search";
      input.maxLength = 200;
      input.autocomplete = autocomplete;
      label.append(input);
      form.append(label);
      return input;
    };
    const current = old ? field("pin.own.old", "current-password") : null;
    const next = field("pin.own.new", "new-password");
    const again = field("pin.again", "new-password");

    const problem = document.createElement("p");
    problem.className = "profile-form-error";
    problem.setAttribute("role", "alert");
    const actions = document.createElement("div");
    actions.className = "dialog-actions";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "btn btn-ghost";
    cancel.textContent = t("account.cancel");
    const save = document.createElement("button");
    save.type = "submit";
    save.className = "btn btn-primary";
    save.textContent = t("profiles.save");
    actions.append(cancel, save);
    form.append(problem, actions);
    dialog.append(form);
    document.body.append(dialog);

    let result = null;
    cancel.addEventListener("click", () => dialog.close());
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const key = next.value !== again.value ? "error.password_again" : optional && !next.value ? "" : passwordProblem(next.value, name);
      problem.textContent = key ? t(key) : "";
      if (key) return next.focus();
      result = { old: current?.value ?? "", next: next.value };
      dialog.close();
    });
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(result);
    });
    dialog.showModal();
  });
}
