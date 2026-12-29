// How to enter Calm DNS on each device. Used by the panel (Setup tab) and the last page of the setup.
// iPhone, Mac, Windows and Android have their own encrypted steps in the page when there is a domain.

const ROUTERS = ["openwrt", "tplink", "router"];
const CONSOLES = ["playstation", "xbox"];
const PLAIN_STEPS = {
  ios: ["how.ios.1", "how.ios.2", "how.ios.3"],
  mac: ["how.mac.1", "how.mac.2"],
  windows: ["setup.win.1", "setup.win.2", "how.win.3"],
  android: ["how.android.1", "how.android.2", "how.android.3", "how.android.4"],
  linux: ["how.linux.1", "how.linux.2", "how.linux.3"],
  playstation: ["how.ps.1", "how.ps.2", "how.ps.3"],
  xbox: ["how.xbox.1", "how.xbox.2", "how.xbox.3"],
  openwrt: ["how.openwrt.1", "how.openwrt.2", "how.openwrt.3", "how.openwrt.4"],
  tplink: ["how.tplink.1", "how.tplink.2", "how.tplink.3"],
  router: ["how.router.1", "how.router.2", "how.router.3"],
};
const NOTES = { ios: "how.file", mac: "how.file", playstation: "how.ps.note", windows: "how.win.note", android: "how.android.note", linux: "how.linux.note", tplink: "how.tplink.note" };
const COMMANDS = {
  linux: (ip) => `nmcli connection show\nnmcli connection modify "NAME" ipv4.dns ${ip} ipv4.ignore-auto-dns yes ipv6.ignore-auto-dns yes\nnmcli connection up "NAME"`,
  openwrt: (ip) => `uci add_list dhcp.lan.dhcp_option='6,${ip}'\nuci commit dhcp\nservice dnsmasq restart`,
};

// The address this device needs: Android and Linux use DoT, routers and consoles the IP, the others DoH
function addressFor(device, dns) {
  if (ROUTERS.includes(device) || CONSOLES.includes(device) || !dns.doh) return dns.ip;
  return device === "android" || device === "linux" ? dns.dot : dns.doh;
}

// Shows the steps for the device in box, or the page's own encrypted steps ([data-guide])
function renderGuide(box, device, dns) {
  const own = dns.doh && document.querySelector(`[data-guide="${device}"]`);
  document.querySelectorAll("[data-device]").forEach((chip) => chip.setAttribute("aria-pressed", chip.dataset.device === device));
  document.querySelectorAll("[data-guide]").forEach((guide) => (guide.hidden = guide !== own));
  box.hidden = Boolean(own);
  if (own) return;

  const ip = dns.ip || "–";
  const make = (tag, html, className = "") => {
    const el = document.createElement(tag);
    el.innerHTML = html; // fixed text from i18n.js
    el.className = className;
    return el;
  };
  const command = (text) => {
    const pre = make("pre", "", "guide-command");
    pre.textContent = text;
    return pre;
  };
  const steps = make("ol", "", "setup-steps");

  if (device === "linux" && dns.dot) {
    const lines = make("li", t("how.linux.dot.1"));
    lines.append(command(`[Resolve]\nDNS=${ip}#${dns.dot}\nDNSOverTLS=yes\nDomains=~.`));
    const restart = make("li", t("how.linux.dot.2"));
    restart.append(command("sudo systemctl restart systemd-resolved"));
    steps.append(lines, restart);
    box.replaceChildren(steps);
    return;
  }

  steps.append(...PLAIN_STEPS[device].map((key) => make("li", t(key))));
  const parts = [steps];
  if (ROUTERS.includes(device)) parts.unshift(make("p", t("how.router.why"), "guide-note"));
  if (NOTES[device]) parts.push(make("p", t(NOTES[device]), "guide-note"));
  if (CONSOLES.includes(device)) parts.push(make("p", t("how.console.link"), "guide-note"));
  if (COMMANDS[device]) parts.push(make("p", t("how.terminal"), "guide-note"), command(COMMANDS[device](ip)));

  const tips = make("details", "", "guide-tips");
  const list = make("ul", "");
  list.append(...(CONSOLES.includes(device) ? ["second", "ipv6"] : ["second", "browser", "apple", "ipv6"]).map((id) => make("li", t(`how.tip.${id}`))));
  tips.append(make("summary", t("how.tips")), list);
  parts.push(tips);

  box.replaceChildren(...parts);
  box.querySelectorAll('[data-dns="ip"]').forEach((el) => (el.textContent = ip));
}
