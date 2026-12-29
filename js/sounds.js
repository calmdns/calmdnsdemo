// ---------- Button sounds ----------
// Plays a sound when hovering, when pressing, and a different one for back / cancel buttons.
// Browsers don't allow sound before the first click on the page, so it's silent until then.

(function () {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;

  const FILES = { hover: "sounds/hover.mp3", press: "sounds/press.mp3", back: "sounds/back.mp3" };
  const VOLUME = { hover: 0.35, press: 0.6, back: 0.6 };
  const KEYS = 'button, a[href], select, summary, input[type="checkbox"], input[type="radio"]';
  const HOVER = `${KEYS}, label.toggle, label.setting, label.check`;
  const BACK = '#back, .back-link, .notice-close, #profile-form-cancel, #domain-cancel, button[value="cancel"], [data-sound="back"]';
  const LINK_DELAY = 180; // the sound is cut off if the page changes right away

  const context = new Context();
  const sounds = {};
  let playing = null;

  for (const [name, file] of Object.entries(FILES)) {
    fetch(file)
      .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(response.status)))
      .then((data) => new Promise((resolve, reject) => context.decodeAudioData(data, resolve, reject)))
      .then((buffer) => (sounds[name] = buffer))
      .catch(() => {}); // if a sound can't be loaded, the page works without it
  }

  function play(name) {
    if (!sounds[name] || context.state !== "running") return;
    // Sounds must not pile up when moving quickly between buttons
    if (playing) playing.stop();
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = sounds[name];
    gain.gain.value = VOLUME[name];
    source.connect(gain).connect(context.destination);
    source.onended = () => playing === source && (playing = null);
    source.start();
    playing = source;
  }

  const wake = () => (context.state === "running" ? Promise.resolve() : context.resume());
  const find = (event, selector) => {
    const key = event.target instanceof Element ? event.target.closest(selector) : null;
    return key && !key.disabled ? key : null;
  };

  document.addEventListener("pointerover", (event) => {
    if (event.pointerType === "touch") return;
    const key = find(event, HOVER);
    if (key && !key.contains(event.relatedTarget)) play("hover");
  });

  // Moving with the keyboard (Tab)
  document.addEventListener("focusin", (event) => {
    if (find(event, KEYS)?.matches(":focus-visible")) play("hover");
  });

  // Capture phase: the sound plays even if the button removes itself from the screen
  document.addEventListener("click", (event) => {
    const key = find(event, KEYS);
    if (key) wake().then(() => play(key.matches(BACK) ? "back" : "press"), () => {});
  }, true);

  document.addEventListener("click", (event) => {
    const link = find(event, "a[href]");
    if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (link.target || link.hasAttribute("download") || link.origin !== location.origin || !sounds.press) return;
    event.preventDefault();
    setTimeout(() => (location.href = link.href), LINK_DELAY);
  });
})();
