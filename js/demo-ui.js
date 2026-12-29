// ---------- Demo: the "DEMO" badge and the way to the real Calm DNS ----------
// A card at the end of the setup, a button in the panel, and a window that opens once after looking around a little.

(function () {
  const REPO = "https://github.com/calmdns/calmdns";
  const INVITED = "calmdns-demo-invite";
  const CLICKS = 6; // the window opens after this many clicks in the panel …
  const SECONDS = 30; // … but not earlier than this

  const TEXT = {
    en: { note: "Example data, nothing is installed", restart: "Start over", try: "Install it for real", title: "Do you like Calm DNS?", text: "This is only a demo. For the real installation, go to github.com/calmdns/calmdns.", go: "Open GitHub", later: "Keep looking around", apple: "This download isn't available in the demo, because the example address would stop your device's internet." },
    de: { note: "Beispieldaten, es wird nichts installiert", restart: "Neu starten", try: "Richtig installieren", title: "Gefällt dir Calm DNS?", text: "Das hier ist nur eine Demo. Die echte Installation findest du auf github.com/calmdns/calmdns.", go: "GitHub öffnen", later: "Weiter umsehen", apple: "Dieser Download ist in der Demo nicht verfügbar, weil die Beispieladresse das Internet auf deinem Gerät unterbrechen würde." },
    fr: { note: "Données d'exemple, rien n'est installé", restart: "Recommencer", try: "L'installer vraiment", title: "Calm DNS vous plaît ?", text: "Ceci n'est qu'une démo. Pour la véritable installation, allez sur github.com/calmdns/calmdns.", go: "Ouvrir GitHub", later: "Continuer la visite", apple: "Ce téléchargement n'est pas disponible dans la démo, car l'adresse d'exemple couperait Internet sur votre appareil." },
    es: { note: "Datos de ejemplo, no se instala nada", restart: "Empezar de nuevo", try: "Instalar de verdad", title: "¿Te gusta Calm DNS?", text: "Esto es solo una demo. Para la instalación real, ve a github.com/calmdns/calmdns.", go: "Abrir GitHub", later: "Seguir mirando", apple: "Esta descarga no está disponible en la demo, porque la dirección de ejemplo dejaría tu dispositivo sin internet." },
    it: { note: "Dati di esempio, non viene installato nulla", restart: "Ricomincia", try: "Installalo davvero", title: "Ti piace Calm DNS?", text: "Questa è solo una demo. Per l'installazione vera, vai su github.com/calmdns/calmdns.", go: "Apri GitHub", later: "Continua a esplorare", apple: "Questo download non è disponibile nella demo, perché l'indirizzo di esempio bloccherebbe internet sul tuo dispositivo." },
    pt: { note: "Dados de exemplo, nada é instalado", restart: "Recomeçar", try: "Instalar a sério", title: "Gostou do Calm DNS?", text: "Isto é apenas uma demonstração. Para a instalação real, visite github.com/calmdns/calmdns.", go: "Abrir o GitHub", later: "Continuar a explorar", apple: "Este download não está disponível na demonstração, porque o endereço de exemplo cortaria a internet do dispositivo." },
    ja: { note: "サンプルデータです。何もインストールされません", restart: "最初からやり直す", try: "実際にインストール", title: "Calm DNS は気に入りましたか？", text: "これはデモです。実際のインストールは github.com/calmdns/calmdns をご覧ください。", go: "GitHub を開く", later: "もう少し見る", apple: "サンプルのアドレスを使うと端末がインターネットに接続できなくなるため、デモではダウンロードできません。" },
    ar: { note: "بيانات تجريبية، لا يتم تثبيت أي شيء", restart: "البدء من جديد", try: "التثبيت الفعلي", title: "هل أعجبك Calm DNS؟", text: "هذا عرض تجريبي فقط. للتثبيت الفعلي، انتقل إلى github.com/calmdns/calmdns.", go: "فتح GitHub", later: "متابعة التصفح", apple: "هذا التنزيل غير متاح في العرض التجريبي، لأن العنوان التجريبي سيقطع الإنترنت عن جهازك." },
  };
  const text = (key) => (TEXT[document.documentElement.lang] || TEXT.en)[key];

  // Every text is filled in again when the language changes on the page
  const texts = [];
  function make(tag, className, key) {
    const el = document.createElement(tag);
    el.className = className;
    if (key) {
      el.textContent = text(key);
      texts.push([el, key]);
    }
    return el;
  }
  new MutationObserver(() => texts.forEach(([el, key]) => (el.textContent = text(key)))).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  function repoLink(className) {
    const link = make("a", className, "go");
    Object.assign(link, { href: REPO, target: "_blank", rel: "noopener" });
    return link;
  }
  function button(className, key, run) {
    const el = make("button", className, key);
    el.type = "button";
    el.addEventListener("click", run);
    return el;
  }

  // Badge
  const badge = make("div", "demo-badge");
  const name = make("b", "");
  name.textContent = "DEMO";
  badge.append(name, make("span", "demo-note", "note"), button("demo-restart", "restart", () => window.demoReset()));
  document.body.append(badge);

  // The real app gives a DNS profile for Apple devices here. With the example address it would cut off the visitor's internet
  document.addEventListener("click", (event) => {
    if (!event.target.closest?.('a[href^="/api/"]')) return;
    event.preventDefault();
    event.stopPropagation();
    alert(text("apple"));
  }, true);

  // End of the setup
  const done = document.querySelector('[data-step="done"] .lead');
  if (done) {
    const card = make("div", "demo-card");
    card.append(make("h2", "", "title"), make("p", "", "text"), repoLink("btn btn-primary"));
    done.after(card);
  }

  // Panel
  const actions = document.querySelector("#panel") && document.querySelector(".nav-actions");
  if (!actions) return;
  const dialog = make("dialog", "confirm-dialog demo-dialog");
  const buttons = make("div", "dialog-actions");
  buttons.append(button("btn btn-ghost", "later", () => dialog.close()), repoLink("btn btn-primary"));
  dialog.append(make("h2", "", "title"), make("p", "", "text"), buttons);
  document.body.append(dialog);

  function invite() {
    try {
      sessionStorage.setItem(INVITED, "1");
    } catch {
      // without storage it can open again on the next page
    }
    invited = true;
    if (!dialog.open) dialog.showModal();
  }
  actions.prepend(button("btn btn-primary btn-sm demo-try", "try", invite));
  badge.append(button("demo-restart demo-try", "try", invite)); // shown on small screens

  let invited = false;
  try {
    invited = sessionStorage.getItem(INVITED) === "1";
  } catch {
    // see above
  }
  const start = Date.now();
  let clicks = 0;
  document.addEventListener("click", (event) => {
    if (invited || !event.target.closest("button, a, input, select, summary, label")) return;
    clicks++;
    if (clicks < CLICKS || Date.now() - start < SECONDS * 1000) return;
    // A moment later, so it doesn't cover what was just clicked. Not over another window or while typing
    setTimeout(() => {
      if (!invited && !document.querySelector("dialog[open]") && !document.activeElement?.matches("input:not([type=checkbox]), textarea, select")) invite();
    }, 1200);
  });
})();
