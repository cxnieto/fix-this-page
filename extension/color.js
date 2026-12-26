globalThis.FTP = globalThis.FTP ?? {};
(() => {
  const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const cache = new Map();
  /** Any CSS color as [r, g, b, a], a from 0 to 1. */
  const parse = (text) => {
    if (!cache.has(text)) {
      const m = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/.exec(text);
      if (m) cache.set(text, [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]]);
      else {
        canvas.clearRect(0, 0, 1, 1);
        canvas.fillStyle = text;
        canvas.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
        cache.set(text, [r, g, b, a / 255]);
      }
    }
    return cache.get(text);
  };
  const over = ([r, g, b, a], [R, G, B]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1];
  const channel = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const luminance = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  const contrast = (a, b) => {
    const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const hex = (c) => "#" + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

  /** The closest color to `text` that can be read on `back`, keeping its hue. */
  const readable = (text, back, needed) => {
    const goals = contrast([0, 0, 0], back) >= contrast([255, 255, 255], back) ? [[0, 0, 0], [255, 255, 255]] : [[255, 255, 255], [0, 0, 0]];
    for (const goal of goals) {
      if (contrast(goal, back) < needed) continue;
      let low = 0, high = 1;
      for (let i = 0; i < 12; i++) {
        const mid = (low + high) / 2, mixed = text.slice(0, 3).map((v, k) => Math.round(v + (goal[k] - v) * mid));
        if (contrast(mixed, back) >= needed) high = mid;
        else low = mid;
      }
      return text.slice(0, 3).map((v, k) => Math.round(v + (goal[k] - v) * high));
    }
    return goals[0];
  };
  Object.assign(FTP, { parse, over, contrast, hex, readable });
})();
