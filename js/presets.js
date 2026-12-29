// Ready-made protection for a new profile, so nobody has to know every switch. Used by the setup and the profiles page.
// What each one turns on is in PRESETS in backend/main.py. "" is the basic protection every profile of that kind starts with.

const PRESETS = { kid: ["young", "teen", ""], work: ["safe", "focus", ""], other: ["", "careful"] };
const BASIC_NOTES = { kid: "profiles.kind.kid.note", work: "oobe.kids.work.note", other: "oobe.kids.other.note" };

// Fills box with the choices for this kind of profile and selects the first one. The selected one is in box.dataset.value
function renderPresets(box, kind) {
  const make = (tag, className, key) => {
    const el = document.createElement(tag);
    el.className = className;
    if (key) {
      // data-i18n too, so the text follows if the language is changed later on this page
      el.dataset.i18n = key;
      el.textContent = t(key);
    }
    return el;
  };
  const select = (value) => {
    box.dataset.value = value;
    box.querySelectorAll("button").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.preset === value)));
  };
  box.className = "presets";
  box.replaceChildren(make("p", "presets-title", "preset.title"), ...PRESETS[kind].map((value) => {
    const button = make("button", "preset");
    button.type = "button";
    button.dataset.preset = value;
    button.append(make("b", "", `preset.${value || "basic"}`), make("small", "", value ? `preset.${value}.note` : BASIC_NOTES[kind]));
    button.addEventListener("click", () => select(value));
    return button;
  }), make("p", "presets-later", "preset.later"));
  select(PRESETS[kind][0]);
}
