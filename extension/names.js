(() => {
  const clean = (s) => (s ?? "").replace(/\s+/g, " ").trim();
  const visible = (e) => e.checkVisibility?.({ visibilityProperty: true }) ?? e.offsetParent !== null;

  /** A short version of the accessible name rules: enough to know whether a control has one. */
  const nameOf = (e) => {
    const by = e.getAttribute("aria-labelledby");
    if (by) {
      const text = clean(by.split(/\s+/).map((id) => e.getRootNode().getElementById?.(id)?.textContent ?? "").join(" "));
      if (text) return text;
    }
    if (clean(e.getAttribute("aria-label"))) return clean(e.getAttribute("aria-label"));
    if (e.labels?.length) {
      const text = clean([...e.labels].map(contents).join(" "));
      if (text) return text;
    }
    if (e.matches("img, area, input[type=image]") && clean(e.getAttribute("alt"))) return clean(e.alt);
    if (e.matches("input[type=submit], input[type=reset]")) return clean(e.value) || (e.hasAttribute("value") ? "" : "Submit");
    if (e.matches("input[type=button]")) return clean(e.value);
    if (!e.matches("input, select, textarea, img, iframe")) {
      const text = clean(contents(e));
      if (text) return text;
    }
    return clean(e.getAttribute("title")) || (e.matches("input, textarea") ? clean(e.getAttribute("placeholder")) : "");
  };
  const contents = (e) => {
    let text = "";
    for (const n of e.childNodes) {
      if (n.nodeType === 3) text += n.data;
      else if (n.nodeType === 1 && n.getAttribute("aria-hidden") !== "true" && !n.matches("style, script, select, input, textarea") && visible(n))
        text += " " + (clean(n.getAttribute("aria-label")) || (n.matches("img") ? clean(n.alt) : n.localName === "svg" ? clean(n.querySelector(":scope > title")?.textContent) : contents(n))) + " ";
    }
    return text;
  };

  const ICONS = [
    [/\b(close|dismiss|times|xmark|cross|cerrar)\b/, "Close"], [/\b(search|magnif\w*|buscar|lupa)\b/, "Search"], [/\b(menu|hamburger|bars|nav-?toggle|burger)\b/, "Menu"],
    [/\b(cart|basket|bag|carrito)\b/, "Cart"], [/\b(user|account|profile|avatar|login|cuenta)\b/, "Account"], [/\b(trash|delete|remove|bin|eliminar|borrar)\b/, "Delete"],
    [/\b(edit|pencil|editar)\b/, "Edit"], [/\b(share|compartir)\b/, "Share"], [/\b(heart|like|fav\w*|wishlist)\b/, "Favorite"], [/\b(next|chevron-?right|arrow-?right|siguiente)\b/, "Next"],
    [/\b(prev\w*|chevron-?left|arrow-?left|anterior)\b/, "Previous"], [/\b(back|volver)\b/, "Back"], [/\b(play)\b/, "Play"], [/\b(pause)\b/, "Pause"], [/\b(mute|volume|sound)\b/, "Sound"],
    [/\b(download|descargar)\b/, "Download"], [/\b(upload|attach|paperclip|subir)\b/, "Upload"], [/\b(settings|gear|cog|ajustes)\b/, "Settings"], [/\b(home|house|inicio)\b/, "Home"],
    [/\b(help|question|ayuda)\b/, "Help"], [/\b(info)\b/, "Information"], [/\b(mail|email|envelope|correo)\b/, "Email"], [/\b(phone|call|telefono)\b/, "Phone"], [/\b(plus|add|agregar)\b/, "Add"],
    [/\b(minus)\b/, "Remove"], [/\b(copy|clipboard|copiar)\b/, "Copy"], [/\b(refresh|reload|sync)\b/, "Refresh"], [/\b(filter|filtro)\b/, "Filter"], [/\b(sort|orden)\b/, "Sort"], [/\b(print|printer)\b/, "Print"],
    [/\b(calendar|date-?picker|fecha)\b/, "Calendar"], [/\b(bell|notif\w*)\b/, "Notifications"], [/\b(send|paper-?plane|enviar)\b/, "Send"], [/\b(save|guardar)\b/, "Save"], [/\b(expand|chevron-?down|caret-?down|arrow-?down)\b/, "Expand"],
    [/\b(collapse|chevron-?up|arrow-?up|to-?top|scroll-?top)\b/, "Up"], [/\b(facebook|fb)\b/, "Facebook"], [/\b(twitter|x-twitter)\b/, "X"], [/\b(instagram)\b/, "Instagram"], [/\b(linkedin)\b/, "LinkedIn"],
    [/\b(youtube)\b/, "YouTube"], [/\b(github)\b/, "GitHub"], [/\b(whatsapp|wa\.me)\b/, "WhatsApp"], [/\b(tiktok)\b/, "TikTok"], [/\b(rss)\b/, "RSS"], [/\b(translate|language|globe|idioma)\b/, "Language"], [/\b(more|ellipsis|kebab|dots)\b/, "More options"],
    [/\b(dropdown\w*)\b/, "Open menu"], [/\b(submit)\b/, "Submit"], [/\b(logout|sign-?out|salir)\b/, "Log out"], [/\b(map|location|marker|pin)\b/, "Map"], [/\b(star|rating)\b/, "Star"], [/\b(check|tick|ok)\b/, "Confirm"], [/\b(zoom)\b/, "Zoom"], [/\b(fullscreen)\b/, "Full screen"],
  ];
  const words = (s) => (s ?? "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_./#?=&]+/g, " ").toLowerCase();
  /** Old sites write addresses in other encodings, and then the browser refuses to decode them. */
  const decode = (s) => {
    try { return decodeURIComponent(s); } catch { return s.replace(/%[0-9a-f]{0,2}/gi, " "); }
  };
  const human = (s) => {
    const text = clean(decode(s ?? "").replace(/\.(html?|php|aspx?|png|jpe?g|gif|svg|webp|avif)$/i, "").replace(/[-_+.]+/g, " ").replace(/\b[0-9a-f]{8,}\b|\b\d{3,}\b/gi, ""));
    return /\p{L}{3}/u.test(text) && text.length < 60 ? text.charAt(0).toUpperCase() + text.slice(1) : "";
  };

  /** A name for something that has none, from what its author left around it: icons, addresses, ids. */
  const guessName = (e) => {
    const inner = [e, ...e.querySelectorAll("svg, use, i, span, img, path")].slice(0, 12);
    const clues = inner.flatMap((n) => [n.getAttribute("class"), n.id, (n.getAttribute("href") ?? n.getAttribute("xlink:href"))?.split(/[/#]/).filter(Boolean).at(-1), n.getAttribute("name"), n.getAttribute("data-icon"), n.getAttribute("data-testid"), n.getAttribute("data-action"), n.getAttribute("onclick"), n.getAttribute("src")]);
    const text = clean(e.textContent), bag = clues.map(words).join(" ");
    if (/^[×✕✖xX]$/.test(text)) return "Close";
    for (const [pattern, name] of ICONS) if (pattern.test(bag.replace(/[^\p{L}\p{N}-]+/gu, " "))) return name;
    const icon = /\b(?:fa|bi|icon|mdi|ti|glyphicon|ri|feather)-(?!(?:solid|regular|brands|lg|xs|sm|fw|spin|\d)\b|[1-9]x)([a-z][a-z-]{2,})/.exec(inner.map((n) => n.getAttribute("class")).join(" "));
    if (icon) return human(icon[1]);
    if (e.matches("a[href]") && URL.canParse(e.href, location.href)) {
      const url = new URL(e.href, location.href);
      const last = human(url.pathname.split("/").filter(Boolean).at(-1));
      return last || (url.origin === location.origin ? (url.pathname === "/" ? "Home" : "") : url.hostname.replace(/^www\./, ""));
    }
    const picture = e.querySelector("img[src]");
    return picture ? human(picture.src.split("/").at(-1).split("?")[0]) : human(e.getAttribute("name")) || (/[a-z][-_A-Z]/.test(e.id) ? human(words(e.id)) : "");
  };

  /** The visible text that labels a field, when nobody connected them. */
  const labelNear = (field) => {
    const box = field.getBoundingClientRect(), mark = /checkbox|radio/.test(field.type);
    let best = "", distance = 90;
    for (let up = field.parentElement, level = 0; up && level < 4; up = up.parentElement, level++) {
      const walker = document.createTreeWalker(up, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let n; (n = walker.nextNode()); ) {
        const text = clean(n.data);
        if (!/\p{L}{2}/u.test(text) || text.length > 80 || n.parentElement.closest("option, button, script, style, a, [aria-hidden=true]") || (n.parentElement.closest("label")?.control ?? field) !== field) continue;
        range.selectNodeContents(n);
        const r = range.getBoundingClientRect();
        if (!r.width) continue;
        const middle = Math.abs((r.top + r.bottom) / 2 - (box.top + box.bottom) / 2);
        const beside = middle < 14 ? (mark ? r.left - box.right : box.left - r.right) : Infinity;
        const above = Math.abs(r.left - box.left) < 40 ? box.top - r.bottom : Infinity;
        const d = Math.min(beside >= -2 ? beside : Infinity, above >= -2 && !mark ? above : Infinity);
        if (d < distance) [best, distance] = [text.replace(/\s*[:*]+\s*$/, ""), d];
      }
      if (best) return best;
    }
    return clean(field.getAttribute("placeholder")) || human(field.name || field.id);
  };
  Object.assign(FTP, { clean, visible, nameOf, guessName, labelNear, human });
})();
