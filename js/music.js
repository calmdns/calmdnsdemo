// ---------- Setup music ----------
// Loops quietly during the whole setup. If the browser doesn't allow it, it starts at the first touch. Turning it off is remembered.
// Doesn't play when a single screen was opened from the panel (#domain, #lists).

(function () {
  const button = document.getElementById("music");
  if (state.only) return button.classList.add("off");

  const VOLUME = 0.25;
  const FADE_MS = 1500;
  const music = new Audio("sounds/winter-evening.mp3");
  music.loop = true;
  music.volume = 0;
  let on = true;
  let fade = 0;
  try {
    on = localStorage.getItem("setup-music") !== "off";
  } catch {
    // Private tab: the choice isn't remembered
  }

  function start() {
    if (!on || document.hidden || !music.paused) return;
    music.play().then(() => {
      clearInterval(fade);
      fade = setInterval(() => {
        music.volume = Math.min(VOLUME, music.volume + VOLUME / (FADE_MS / 50));
        if (music.volume >= VOLUME) clearInterval(fade);
      }, 50);
    }, () => {});
  }

  function stop() {
    clearInterval(fade);
    music.pause();
    music.volume = 0;
  }

  button.setAttribute("aria-pressed", on);
  button.addEventListener("click", () => {
    on = !on;
    button.setAttribute("aria-pressed", on);
    try {
      localStorage.setItem("setup-music", on ? "on" : "off");
    } catch {
      // Private tab
    }
    if (on) start();
    else stop();
  });

  // The button's own click is handled above and must not start the music again here
  for (const type of ["pointerup", "keydown"]) {
    document.addEventListener(type, (event) => button.contains(event.target) || start());
  }
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  start();
})();
