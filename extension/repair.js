(() => {
  const { parse, over, contrast, hex, readable, clean, visible, nameOf, guessName, labelNear, human } = FTP;
  const CONTROLS = "a[href], button, input, select, textarea, summary, [tabindex], [contenteditable=true], audio[controls], video[controls], iframe, details, label";

  /** What is painted behind an element, or null if there is an image and nobody can tell. */
  const background = (e) => {
    const layers = [];
    for (let n = e; n; n = n.parentElement ?? n.getRootNode().host) {
      const style = getComputedStyle(n);
      const color = parse(style.backgroundColor);
      if (style.backgroundImage !== "none") return null;
      if (color[3] > 0) layers.push(color);
      if (color[3] === 1) break;
      if (n !== e && /absolute|fixed/.test(getComputedStyle(e).position) && n.querySelector?.(":scope > img, :scope > video")) return null;
    }
    return layers.reduceRight((below, layer) => over(layer, below), [255, 255, 255, 1]);
  };

  const ownText = (e) => [...e.childNodes].some((n) => n.nodeType === 3 && /[\p{L}\p{N}]/u.test(n.data));

  function* textFixes(root) {
    for (const e of root.querySelectorAll("body *")) {
      if (e.closest("#fix-this-page") || !(ownText(e) || e.matches("input:not([type=hidden]), textarea, select")) || !visible(e) || e.matches(":disabled, .disabled, [aria-disabled=true], :disabled *")) continue;
      const style = getComputedStyle(e), size = parseFloat(style.fontSize);
      if (e.matches("script, style, noscript, option") || +style.opacity === 0) continue;
      const back = background(e), color = parse(style.color);
      if (back && color[3] > 0 && !style.webkitTextFillColor.includes("rgba(0, 0, 0, 0)")) {
        const big = size >= 24 || (size >= 18.66 && +style.fontWeight >= 700), needed = big ? 3 : 4.5;
        const ratio = contrast(over(color, back), back);
        if (ratio < needed - 0.005) yield { kind: "contrast", element: e, style: { color: hex(readable(over(color, back), back, needed + 0.05)) }, was: ratio.toFixed(1), needed };
      }
      if (size < 12 && clean(e.textContent).length > 1) yield { kind: "small", element: e, style: { "font-size": "12px" }, was: `${size}px` };
    }
  }

  const clickable = (e) => e.hasAttribute("onclick") || typeof e.onclick === "function" || (getComputedStyle(e).cursor === "pointer" && getComputedStyle(e.parentElement ?? e).cursor !== "pointer" && !e.querySelector(CONTROLS));

  function* controlFixes(root) {
    for (const e of root.querySelectorAll("div, span, li, td, img, svg, i, a:not([href])")) {
      if (e.closest("#fix-this-page, svg svg, " + CONTROLS) || e.matches("svg *") || !visible(e) || !clickable(e)) continue;
      const attributes = { tabindex: "0" };
      if (!e.getAttribute("role")) attributes.role = "button";
      yield { kind: "keyboard", element: e, attributes };
    }
    for (const e of root.querySelectorAll("[tabindex]")) if (e.tabIndex > 0) yield { kind: "order", element: e, attributes: { tabindex: "0" }, was: e.getAttribute("tabindex") };
  }

  function* nameFixes(root) {
    for (const e of root.querySelectorAll("a[href], button, [role=button], [role=link], [role=tab], [role=menuitem], input[type=button], input[type=image], summary")) {
      if (e.closest("#fix-this-page") || !visible(e) || nameOf(e)) continue;
      const name = guessName(e);
      if (name) yield { kind: "name", element: e, attributes: { "aria-label": name } };
      else yield { kind: "name", element: e, unknown: true };
    }
    for (const e of root.querySelectorAll("input:not([type=hidden], [type=submit], [type=button], [type=reset], [type=image]), select, textarea")) {
      if (e.closest("#fix-this-page") || !visible(e) || (nameOf(e) && !(clean(e.placeholder) === nameOf(e) && !e.title))) continue;
      const name = labelNear(e);
      if (name) yield { kind: "label", element: e, attributes: { "aria-label": name } };
      else yield { kind: "label", element: e, unknown: true };
    }
    for (const e of root.querySelectorAll("img:not([alt])")) {
      if (!visible(e) || e.getAttribute("role") === "presentation" || e.hasAttribute("aria-label")) continue;
      const link = e.closest("a, button"), small = e.width <= 24 || e.height <= 24;
      const name = clean(e.closest("figure")?.querySelector("figcaption")?.textContent).slice(0, 120) || clean(e.title) || (small ? "" : human(e.src.startsWith("data:") ? "" : e.src.split("/").at(-1).split("?")[0]));
      if (link && clean(link.textContent)) yield { kind: "image", element: e, attributes: { alt: "" } };
      else if (name || small) yield { kind: "image", element: e, attributes: { alt: name } };
      else yield { kind: "image", element: e, unknown: true };
    }
    for (const e of root.querySelectorAll("iframe:not([title], [aria-label])")) if (visible(e) && e.src) yield { kind: "frame", element: e, attributes: { title: human(URL.parse?.(e.src, location.href)?.hostname.replace(/^www\.|\.\w+$/g, "")) || "Embedded page" } };
  }

  function* pageFixes() {
    const html = document.documentElement;
    if (!html.lang) {
      const text = ` ${clean(document.body.innerText).toLowerCase().slice(0, 4000)} `;
      const count = (list) => list.reduce((n, w) => n + text.split(` ${w} `).length - 1, 0);
      const scores = { en: count(["the", "and", "of", "to", "is", "for", "with"]), es: count(["el", "la", "de", "que", "los", "para", "con", "una"]), pt: count(["o", "de", "que", "não", "para", "com", "uma", "os"]), fr: count(["le", "la", "les", "des", "est", "pour", "avec", "une"]) };
      const [[lang, best]] = Object.entries(scores).sort((a, b) => b[1] - a[1]);
      if (best > 3) yield { kind: "language", element: html, attributes: { lang } };
    }
    if (!clean(document.title)) yield { kind: "title", element: html, title: clean(document.querySelector("h1")?.textContent) || location.hostname };
    const zoom = document.querySelector("meta[name=viewport]");
    if (zoom && /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0*)?\s*(,|$)/i.test(zoom.content)) yield { kind: "zoom", element: zoom, attributes: { content: "width=device-width, initial-scale=1" }, was: zoom.content };
  }

  const undo = [];
  let oldTitle;
  const remember = (element, name) => undo.push([element, name, element.getAttribute(name)]);
  const press = (event) => {
    const e = event.target;
    if (!e.dataset?.ftpKey || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    e.click();
  };

  const apply = (fix) => {
    const { element: e } = fix;
    for (const [name, value] of Object.entries(fix.attributes ?? {})) {
      remember(e, name);
      e.setAttribute(name, value);
    }
    if (fix.style) {
      remember(e, "style");
      for (const [name, value] of Object.entries(fix.style)) e.style.setProperty(name, value, "important");
    }
    if (fix.kind === "keyboard") e.dataset.ftpKey = "1";
    if (fix.title) [oldTitle, document.title] = [document.querySelector("title")?.textContent ?? null, fix.title];
  };

  /** Finds and repairs everything it can. Returns plain data for the popup. */
  const repair = (kinds) => {
    const done = [], left = [];
    for (const find of [pageFixes, controlFixes, nameFixes, textFixes]) for (const fix of [...find(document)]) {
      if (kinds && !kinds.includes(fix.kind)) continue;
      if (fix.unknown) left.push(fix);
      else apply(fix), done.push(fix);
    }
    if (!document.getElementById("fix-this-page")) {
      const css = Object.assign(document.createElement("style"), { id: "fix-this-page", textContent: ":focus-visible { outline: 3px solid #1a5fb4 !important; outline-offset: 2px !important; box-shadow: 0 0 0 6px #fff !important; }" });
      document.head.append(css);
      document.addEventListener("keydown", press);
    }
    const data = ({ element, ...rest }) => ({ ...rest, selector: selector(element), text: clean(element.textContent).slice(0, 60) });
    return { done: done.map(data), left: left.map(data), url: location.origin + location.pathname };
  };
  const revert = () => {
    observer?.disconnect();
    clearTimeout(timer);
    if (oldTitle === null) document.querySelector("title")?.remove();
    else if (oldTitle !== undefined) document.title = oldTitle;
    oldTitle = undefined;
    // Chrome only notices that style="" has to go if the attribute was read after e.style changed it.
    for (const [e, name, value] of undo.splice(0).reverse()) {
      if (e.getAttribute(name) === value) continue;
      value === null ? e.removeAttribute(name) : e.setAttribute(name, value);
    }
    document.querySelectorAll("[data-ftp-key]").forEach((e) => delete e.dataset.ftpKey);
    document.getElementById("fix-this-page")?.remove();
    document.removeEventListener("keydown", press);
  };

  const selector = (e) => {
    const parts = [];
    for (let n = e; n && n.nodeType === 1; n = n.parentElement) {
      if (n.id && /^[a-z][\w-]*$/i.test(n.id) && document.querySelectorAll(`#${n.id}`).length === 1) {
        parts.unshift(`#${n.id}`);
        break;
      }
      const same = n.parentElement ? [...n.parentElement.children].filter((s) => s.localName === n.localName) : [n];
      parts.unshift(n.localName + (same.length > 1 ? `:nth-of-type(${same.indexOf(n) + 1})` : ""));
    }
    return parts.join(" > ");
  };

  let timer, observer;
  /** Repairs again when the page adds content. */
  const watch = () => {
    repair();
    observer = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => repair(), 400);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  };

  /** Applies a fix that a person reviewed and shared. Only names, never scripts, links or styles. */
  const SAFE = new Set(["aria-label", "alt", "title", "lang"]);
  const applyShared = (list) => {
    let count = 0;
    for (const { selector: where, attributes } of Array.isArray(list) ? list : []) {
      let e = null;
      try { e = document.querySelector(where); } catch { continue; }
      if (!e) continue;
      for (const [name, value] of Object.entries(attributes ?? {})) if (SAFE.has(name) && typeof value === "string" && value.length <= 200) remember(e, name), e.setAttribute(name, value), count++;
    }
    return count;
  };
  Object.assign(FTP, { repair, revert, watch, applyShared, selector });
})();
