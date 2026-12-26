const $ = (id) => document.getElementById(id);
const FILES = ["color.js", "names.js", "repair.js"];
const LABELS = { contrast: "Text made readable", small: "Tiny text enlarged", keyboard: "Controls the keyboard can now reach", order: "Tab order restored", name: "Buttons and links given a name", label: "Fields connected to their label", image: "Images described", frame: "Embedded pages named", language: "Language declared", title: "Page title added", zoom: "Zoom allowed" };
const say = (text) => ($("said").textContent = text);

const start = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const run = async (func, ...args) => (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func, args }))[0].result;
  const url = new URL(tab.url), site = `${url.protocol}//${url.hostname}/*`, id = `auto-${url.hostname}`;
  const shared = await chrome.runtime.sendMessage("shared");
  const { mine = {} } = await chrome.storage.local.get("mine");
  try {
    if (!(await run(() => Boolean(globalThis.FTP?.repair)))) await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: FILES });
  } catch {
    $("title").textContent = "The browser does not let extensions touch this page";
    document.querySelectorAll("button").forEach((b) => (b.disabled = true));
    return;
  }
  const report = await run((list) => {
    const known = FTP.applyShared(list), result = FTP.repair();
    globalThis.FTP_DONE = [...(globalThis.FTP_DONE ?? []), ...result.done];
    return { ...result, done: globalThis.FTP_DONE, known };
  }, [...(shared?.[url.host] ?? []), ...(mine[url.host] ?? [])]);

  $("title").textContent = report.done.length ? `${report.done.length} things repaired` : "Nothing to repair";
  $("where").textContent = url.host + (report.known ? `, ${report.known} names from people who reviewed it` : "");
  for (const [kind, label] of Object.entries(LABELS)) {
    const n = report.done.filter((f) => f.kind === kind).length;
    if (n) $("counts").append(Object.assign(document.createElement("dt"), { textContent: label }), Object.assign(document.createElement("dd"), { textContent: n }));
  }
  for (const item of report.left.slice(0, 20)) {
    const label = document.createElement("label"), input = document.createElement("input");
    label.append(Object.assign(document.createElement("span"), { textContent: item.selector }), input);
    input.dataset.selector = item.selector;
    input.dataset.attribute = item.kind === "image" ? "alt" : "aria-label";
    input.addEventListener("focus", () => run((s) => document.querySelector(s)?.scrollIntoView({ block: "center" }), item.selector));
    $("left").append(label);
  }
  $("names").hidden = !report.left.length;

  const typed = () => [...$("left").querySelectorAll("input")].filter((i) => i.value.trim()).map((i) => ({ selector: i.dataset.selector, attributes: { [i.dataset.attribute]: i.value.trim() } }));
  $("names").addEventListener("submit", async (event) => {
    event.preventDefault();
    const list = typed(), kept = (mine[url.host] ?? []).filter((f) => !list.some((n) => n.selector === f.selector));
    mine[url.host] = [...kept, ...list];
    await chrome.storage.local.set({ mine });
    say(`${await run((l) => FTP.applyShared(l), list)} names saved`);
  });
  $("share").addEventListener("click", async () => {
    await navigator.clipboard.writeText(JSON.stringify({ [url.host]: [...(mine[url.host] ?? []), ...typed()] }, null, 2));
    say("Copied. Add it to extension/fixes.json in a pull request.");
  });
  $("undo").addEventListener("click", async () => {
    await run(() => (FTP.revert(), (globalThis.FTP_DONE = [])));
    await chrome.scripting.unregisterContentScripts({ ids: [id] }).catch(() => {});
    say("The page is back as it was");
  });
  $("always").addEventListener("click", async () => {
    if (!(await chrome.permissions.request({ origins: [site] }))) return say("Without permission it only works when you open it");
    await chrome.scripting.unregisterContentScripts({ ids: [id] }).catch(() => {});
    await chrome.scripting.registerContentScripts([{ id, matches: [site], js: [...FILES, "auto.js"], runAt: "document_idle" }]);
    say(`It will repair ${url.hostname} on its own`);
  });
  $("report").addEventListener("click", async () => {
    const lines = report.done.map((f) => `- \`${f.selector}\`: ${f.kind}${f.was ? `, was ${f.was}` : ""}. ${JSON.stringify(f.attributes ?? f.style ?? f.title)}`);
    await navigator.clipboard.writeText(`# Accessibility repairs for ${report.url}\n\n${lines.join("\n")}\n`);
    say("Report copied, ready to send to whoever runs the site");
  });
};
start();
