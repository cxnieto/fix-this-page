(async () => {
  const { shared = {}, mine = {} } = await chrome.storage.local.get(["shared", "mine"]);
  FTP.applyShared([...(shared[location.host] ?? []), ...(mine[location.host] ?? [])]);
  FTP.watch();
})();
