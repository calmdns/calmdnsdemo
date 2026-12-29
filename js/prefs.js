// ---------- Language preference ----------
// The site has one (dark) theme, only the language can be chosen. Without a choice it comes from the browser; the choice is remembered.

(function () {
  const LANGUAGES = [
    { code: "en", name: "English" },
    { code: "de", name: "Deutsch" },
    { code: "fr", name: "Français" },
    { code: "es", name: "Español" },
    { code: "it", name: "Italiano" },
    { code: "pt", name: "Português" },
    { code: "ja", name: "日本語" },
    { code: "ar", name: "العربية" },
  ];
  const root = document.documentElement;

  // Arabic is written from right to left, so the whole page is mirrored
  function setLanguage(code) {
    root.lang = code;
    root.dir = code === "ar" ? "rtl" : "ltr";
  }
  window.setLanguage = setLanguage;

  function stored(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function store(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // In a private tab the choice applies only to this page
    }
  }

  // The translations (i18n.js) load at the end of the page; they're ready when the buttons are created
  function label(key, fallback) {
    return typeof t === "function" ? t(key) : fallback;
  }

  // ---------- Language ----------

  function browserLanguage() {
    for (const tag of navigator.languages || [navigator.language || ""]) {
      const code = tag.slice(0, 2).toLowerCase();
      if (LANGUAGES.some((l) => l.code === code)) return code;
    }
    return "en";
  }

  function applyLanguage(code) {
    setLanguage(code);
    document.querySelectorAll("[data-lang-current]").forEach((el) => (el.textContent = code.toUpperCase()));
    document.querySelectorAll("[data-lang-option]").forEach((el) => {
      el.setAttribute("aria-checked", el.dataset.langOption === code);
    });
  }

  const savedLang = stored("lang");
  setLanguage(LANGUAGES.some((l) => l.code === savedLang) ? savedLang : browserLanguage());

  // ---------- Buttons ----------
  // Adds the language menu to <div data-prefs></div> on the page

  function buildControls(box) {
    const lang = document.createElement("div");
    lang.className = "lang-menu";

    const langButton = document.createElement("button");
    langButton.type = "button";
    langButton.className = "prefs-btn lang-btn";
    langButton.setAttribute("aria-haspopup", "menu");
    langButton.setAttribute("aria-expanded", "false");
    langButton.setAttribute("aria-label", label("prefs.language", "Language"));
    langButton.innerHTML = '<span data-lang-current></span><svg viewBox="0 0 24 24" aria-hidden="true" class="chevron"><path d="m6 9 6 6 6-6"/></svg>';

    const list = document.createElement("ul");
    list.className = "lang-list";
    list.setAttribute("role", "menu");
    list.hidden = true;

    for (const language of LANGUAGES) {
      const li = document.createElement("li");
      const option = document.createElement("button");
      option.type = "button";
      option.setAttribute("role", "menuitemradio");
      option.dataset.langOption = language.code;
      option.lang = language.code;
      option.textContent = language.name;
      option.addEventListener("click", () => {
        closeMenu();
        if (language.code === root.lang) return;
        store("lang", language.code);
        // Reloads the page so all texts and numbers are created again in the new language
        location.reload();
      });
      li.append(option);
      list.append(li);
    }

    function closeMenu() {
      list.hidden = true;
      langButton.setAttribute("aria-expanded", "false");
    }

    langButton.addEventListener("click", () => {
      const open = list.hidden;
      list.hidden = !open;
      langButton.setAttribute("aria-expanded", open);
      if (open) list.querySelector('[aria-checked="true"]')?.focus();
    });
    document.addEventListener("click", (event) => {
      if (!lang.contains(event.target)) closeMenu();
    });
    lang.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeMenu();
        langButton.focus();
      }
    });

    lang.append(langButton, list);

    box.append(lang);
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-prefs]").forEach(buildControls);
    applyLanguage(root.lang);
  });
})();
