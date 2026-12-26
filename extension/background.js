const LIST = "https://raw.githubusercontent.com/cxnieto/fix-this-page/main/extension/fixes.json";
const DAY = 24 * 60 * 60 * 1000;

/** The whole list is downloaded, so nobody learns which sites you visit. */
const refresh = async () => {
  const { checked = 0, shared } = await chrome.storage.local.get(["checked", "shared"]);
  if (shared && Date.now() - checked < DAY) return shared;
  const bundled = await (await fetch(chrome.runtime.getURL("fixes.json"))).json();
  const list = await fetch(LIST).then((r) => (r.ok ? r.json() : null), () => null);
  await chrome.storage.local.set({ checked: Date.now(), shared: list ?? shared ?? bundled });
  return list ?? shared ?? bundled;
};
chrome.runtime.onInstalled.addListener(refresh);
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message !== "shared" || sender.id !== chrome.runtime.id) return;
  refresh().then(reply);
  return true;
});
