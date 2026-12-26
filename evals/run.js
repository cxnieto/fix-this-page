/** Counts accessibility errors with axe-core before and after the repair, on public templates and GOV.UK's page of deliberate errors. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url)), cache = process.env.SITES ?? join(here, "../.cache");
const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const engine = ["color", "names", "repair"].map((f) => readFileSync(join(here, `../extension/${f}.js`), "utf8")).join("\n");
const sites = JSON.parse(readFileSync(join(here, "sites.json"), "utf8"));

mkdirSync(cache, { recursive: true });
if (!existsSync(join(cache, "package.json"))) writeFileSync(join(cache, "package.json"), "{}");
const npm = (args) => execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", args, { cwd: cache, stdio: "ignore", shell: process.platform === "win32" });
if (!existsSync(join(cache, "node_modules"))) npm(["install", "--ignore-scripts", "--legacy-peer-deps", ...Object.values(sites).flat()]);
if (!existsSync(join(cache, "audit"))) execFileSync("git", ["clone", "-q", "--depth", "1", "https://github.com/alphagov/accessibility-tool-audit", join(cache, "audit")]);

const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
const server = createServer((request, response) => {
  const file = resolve(cache, "." + decodeURIComponent(new URL(request.url, "http://x").pathname));
  if (relative(cache, file).startsWith("..") || !existsSync(file) || !extname(file)) return response.writeHead(404).end();
  response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;

const html = (folder, depth = 3) => existsSync(folder) ? readdirSync(folder, { withFileTypes: true }).flatMap((f) => f.isDirectory() && depth && !/node_modules|vendor|plugins|scss|docs|src/.test(f.name) ? html(join(folder, f.name), depth - 1) : f.name.endsWith(".html") ? [join(folder, f.name)] : []) : [];
const pages = Object.entries(sites).flatMap(([half, names]) => names.flatMap((name) => {
  const folder = join(cache, "node_modules", name.replace(/@\d+$/, ""));
  return html(existsSync(join(folder, "dist/index.html")) ? join(folder, "dist") : folder).slice(0, 6).map((file) => ({ half, name, url: `${base}/${relative(cache, file).replaceAll("\\", "/")}` }));
}));
for (const file of ["test-cases.html", "tests/index.html", "index.html"]) if (existsSync(join(cache, "audit", file))) { pages.push({ half: "deliberate errors", name: "GOV.UK audit", url: `${base}/audit/${file}` }); break; }

const RULES = ["color-contrast", "button-name", "link-name", "image-alt", "input-image-alt", "input-button-name", "label", "select-name", "frame-title", "html-has-lang", "document-title", "meta-viewport", "tabindex", "summary-name", "aria-command-name", "area-alt", "role-img-alt", "svg-img-alt"];
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const results = [];
for (const { half, name, url } of pages) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, bypassCSP: true });
  await page.route((u) => !u.href.startsWith(base), (r) => r.abort());
  await page.goto(url, { waitUntil: "load" });
  await page.addStyleTag({ content: "*, *::before, *::after { transition: none !important; animation: none !important; }" });
  await page.evaluate(axe);
  const count = async () => {
    const { violations, incomplete } = await page.evaluate((rules) => axe.run({ runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] }, resultTypes: ["violations", "incomplete"] }), RULES);
    const out = { all: 0, unsure: incomplete.filter((v) => v.id === "color-contrast").reduce((n, v) => n + v.nodes.length, 0) };
    for (const v of violations) if (v.id !== "region" && !/^landmark|heading|page-has/.test(v.id)) out[v.id] = v.nodes.length, (out.all += v.nodes.length);
    return out;
  };
  const before = await count();
  const start = Date.now();
  const report = await page.evaluate(`(() => { ${engine}; return FTP.repair(); })()`);
  const ms = Date.now() - start, after = await count();
  const [first, second] = [await page.evaluate("FTP.repair().done.length"), await page.evaluate("(FTP.revert(), document.querySelectorAll('[data-ftp-key], #fix-this-page').length)")];
  const reverted = await count();
  const aimed = (c) => RULES.reduce((n, r) => n + (c[r] ?? 0), 0);
  results.push({ half, name, page: url.split("/").at(-1), before: aimed(before), after: aimed(after), allBefore: before.all, allAfter: after.all, unsure: after.unsure, done: report.done.length, left: report.left.length, again: first, leftovers: second, undone: aimed(reverted) === aimed(before), ms, rulesBefore: before, rulesAfter: after });
  if (process.env.VERBOSE) console.log(name, results.at(-1).page, aimed(before), "->", aimed(after), "| all", before.all, "->", after.all, `| ${report.done.length} fixes, ${ms} ms`, JSON.stringify(after));
  await page.close();
}
await browser.close();
server.close();
const summary = {};
for (const half of [...new Set(results.map((r) => r.half))]) {
  const list = results.filter((r) => r.half === half), sum = (k) => list.reduce((n, r) => n + r[k], 0);
  summary[half] = { pages: list.length, before: sum("before"), after: sum("after"), allBefore: sum("allBefore"), allAfter: sum("allAfter"), cleanPages: list.filter((r) => r.after === 0).length, undone: list.filter((r) => r.undone).length, slowestMs: Math.max(...list.map((r) => r.ms)) };
}
console.log(JSON.stringify(summary, null, 1));
writeFileSync(join(here, "results.json"), JSON.stringify({ summary, results }, null, 1));
