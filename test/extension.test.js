import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url)), extension = join(here, "../extension");
const engine = ["color", "names", "repair"].map((f) => readFileSync(join(extension, `${f}.js`), "utf8")).join("\n");
let browser, server, address;

before(async () => {
  server = createServer((q, r) => r.writeHead(200, { "content-type": "text/html" }).end(readFileSync(join(here, "pages/shop.html")))).listen(0);
  address = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
});
after(async () => (await browser.close(), server.close()));

const open = async () => {
  const page = await browser.newPage();
  await page.goto(address);
  await page.evaluate(`${engine};0`);
  return page;
};

test("each kind of problem gets its own repair", async () => {
  const page = await open();
  const { done, left } = await page.evaluate("FTP.repair()");
  const has = (kind, part) => done.some((f) => f.kind === kind && JSON.stringify(f).includes(part));
  assert.ok(has("name", '"Search"') && has("name", '"Orders history"'));
  assert.ok(has("label", '"Your email"') && has("label", '"Send me the news"'));
  assert.ok(has("contrast", "Made by hand") && has("small", "Two left") && has("language", '"lang":"en"'));
  assert.ok(has("order", '"5"') && has("zoom", "user-scalable"));
  assert.deepEqual(left.map((f) => f.selector), ["#mystery"]);
});

test("a div that only worked with the mouse works with the keyboard", async () => {
  const page = await open();
  await page.evaluate("FTP.repair()");
  await page.focus("#buy");
  await page.keyboard.press("Enter");
  assert.equal(await page.title(), "Bought");
});

test("a second repair finds nothing and undo leaves the page as it was", async () => {
  const page = await open();
  const html = () => page.evaluate("document.documentElement.outerHTML");
  const start = await html();
  await page.evaluate("FTP.repair()");
  assert.equal(await page.evaluate("FTP.repair().done.length"), 0);
  await page.evaluate("FTP.revert()");
  assert.equal(await html(), start);
});

test("content added later is repaired too", async () => {
  const page = await open();
  await page.evaluate("FTP.watch(); document.body.insertAdjacentHTML('beforeend', '<button id=late class=icon-close></button>')");
  await page.waitForFunction("document.getElementById('late').ariaLabel === 'Close'", null, { timeout: 3000 });
});

test("a shared fix can only give names", async () => {
  const page = await open();
  const count = await page.evaluate(`FTP.applyShared([
    { selector: "#mystery", attributes: { "aria-label": "Gift list", onclick: "alert(1)", style: "display:none" } },
    { selector: "a", attributes: { href: "https://evil.example" } },
    { selector: "::bad(", attributes: { title: "x" } }, { selector: "#none", attributes: { title: "x" } }])`);
  assert.equal(count, 1);
  assert.equal(await page.getAttribute("#mystery", "aria-label"), "Gift list");
  assert.equal(await page.getAttribute("#mystery", "onclick"), null);
  assert.equal(await page.getAttribute("a", "href"), "/account/orders-history");
});

test("the installed extension repairs a page and shows what it did", { timeout: 30000 }, async (t) => {
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "ftp-")), { executablePath: process.env.CHROME || undefined, channel: process.env.CHROME ? undefined : "chromium", args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`] });
  t.after(() => context.close());
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  const id = new URL(worker.url()).host;
  await worker.evaluate((host) => chrome.storage.local.set({ mine: { [host]: [{ selector: "#mystery", attributes: { "aria-label": "Gift list" } }] } }), new URL(address).host);
  const page = await context.newPage();
  await page.goto(address);
  const popup = await context.newPage();
  await popup.addInitScript((url) => {
    chrome.tabs.query = async () => [{ id: 1, url }];
    chrome.scripting.executeScript = async ({ func, args = [], files }) => [{ result: await window.inPage(func ? `(${func})(...${JSON.stringify(args)})` : "", files ?? []) }];
  }, address);
  await popup.exposeFunction("inPage", (code, files) => page.evaluate(files.map((f) => readFileSync(join(extension, f), "utf8")).join("\n") + ";" + (code || "0")));
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await popup.getByText("things repaired").waitFor({ timeout: 5000 });
  assert.equal(await page.getAttribute("#mystery", "aria-label"), "Gift list");
  assert.equal(await popup.locator("#names").isVisible(), false);
  await popup.click("#undo");
  await popup.getByText("back as it was").waitFor({ timeout: 5000 });
  assert.equal(await page.getAttribute("#mystery", "aria-label"), null);
});

test("one address that cannot be read does not stop the other repairs", async () => {
  const page = await open();
  await page.evaluate(`document.body.insertAdjacentHTML("beforeend",
    '<a id=latin href="/caf%E9-bar"><i></i>&nbsp;</a><a id=empty href="http://"><i></i>&nbsp;</a><iframe id=frame src="http://"></iframe><button id=after class=icon-close></button>')`);
  const { done } = await page.evaluate("FTP.repair()");
  assert.ok(done.length > 5);
  assert.equal(await page.evaluate("document.getElementById('latin').ariaLabel"), "Caf bar");
  assert.equal(await page.evaluate("document.getElementById('after').ariaLabel"), "Close");
});
