// Příprava nahrané fotky: zmenšení, oříznutí okrajů a odstranění jednobarevného pozadí.
const Photo = (() => {
  const MAX_W = 300;
  const MAX_H = 630;

  function load(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('not-an-image')); };
      img.src = url;
    });
  }

  function canvasOf(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  // Barva pozadí, pokud mají všechny čtyři rohy (skoro) stejnou barvu.
  function plainBackground(px, w, h) {
    const corners = [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]].map(([x, y]) => {
      const i = (Math.max(0, y) * w + Math.max(0, x)) * 4;
      return [px[i], px[i + 1], px[i + 2], px[i + 3]];
    });
    if (corners.every(c => c[3] < 16)) return 'transparent';
    const spread = [0, 1, 2, 3].map(k => Math.max(...corners.map(c => c[k])) - Math.min(...corners.map(c => c[k])));
    if (Math.max(...spread) > 14) return null;
    return [0, 1, 2].map(k => corners.reduce((s, c) => s + c[k], 0) / 4);
  }

  // Zprůhlední pozadí směrem od okrajů, takže stejná barva uvnitř plechovky zůstane.
  function cutOut(px, w, h, bg) {
    const TOLERANCE = 20;
    const near = i => Math.max(Math.abs(px[i] - bg[0]), Math.abs(px[i + 1] - bg[1]), Math.abs(px[i + 2] - bg[2])) <= TOLERANCE;
    const seen = new Uint8Array(w * h);
    const stack = [];
    const visit = p => { if (!seen[p] && near(p * 4)) { seen[p] = 1; stack.push(p); } };
    for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1); }
    while (stack.length) {
      const p = stack.pop();
      const x = p % w;
      px[p * 4 + 3] = 0;
      if (x > 0) visit(p - 1);
      if (x < w - 1) visit(p + 1);
      if (p >= w) visit(p - w);
      if (p < w * (h - 1)) visit(p + w);
    }
  }

  function contentBox(px, w, h) {
    let left = w, top = h, right = -1, bottom = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (px[(y * w + x) * 4 + 3] < 16) continue;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
    return { left, top, width: right - left + 1, height: bottom - top + 1 };
  }

  // Nejvýraznější barva fotky. Tou pak plechovka v appce svítí.
  function vividTone(ctx, w, h) {
    const px = ctx.getImageData(0, 0, w, h).data;
    const bins = Array.from({ length: 24 }, () => [0, 0, 0, 0]);
    for (let i = 0; i < px.length; i += 16) {
      if (px[i + 3] < 128) continue;
      const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
      const max = Math.max(r, g, b), diff = max - Math.min(r, g, b);
      if (diff < 40) continue;
      const hue = max === r ? ((g - b) / diff + 6) % 6 : max === g ? (b - r) / diff + 2 : (r - g) / diff + 4;
      const weight = (diff / max) * (max / 255);
      const bin = bins[Math.floor(hue * 4) % 24];
      bin[0] += weight; bin[1] += r * weight; bin[2] += g * weight; bin[3] += b * weight;
    }
    const best = bins.reduce((a, b) => (b[0] > a[0] ? b : a));
    if (best[0] < 20) return '#cfe6f2';
    const rgb = best.slice(1).map(v => v / best[0]);
    const lift = 235 / Math.max(...rgb);
    return '#' + rgb.map(v => Math.round(Math.min(255, v * lift)).toString(16).padStart(2, '0')).join('');
  }

  async function prepare(file, removeBackground = true) {
    const img = await load(file);
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('not-an-image');
    const scale = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
    const work = canvasOf(img.naturalWidth * scale, img.naturalHeight * scale);
    const ctx = work.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, work.width, work.height);

    const { width: w, height: h } = work;
    const data = ctx.getImageData(0, 0, w, h);
    const bg = plainBackground(data.data, w, h);
    const hasPlainBackground = Array.isArray(bg);
    let box = { left: 0, top: 0, width: w, height: h };

    if (bg === 'transparent' || (hasPlainBackground && removeBackground)) {
      if (hasPlainBackground) cutOut(data.data, w, h, bg);
      const found = contentBox(data.data, w, h);
      // Kdyby po odstranění pozadí skoro nic nezbylo, necháme fotku, jak je.
      if (found.width * found.height > w * h * 0.02) {
        box = found;
        ctx.putImageData(data, 0, 0);
      }
    }

    const fit = Math.min(1, MAX_W / box.width, MAX_H / box.height);
    const out = canvasOf(box.width * fit, box.height * fit);
    const outCtx = out.getContext('2d');
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(work, box.left, box.top, box.width, box.height, 0, 0, out.width, out.height);
    return { src: out.toDataURL('image/webp', 0.9), tone: vividTone(outCtx, out.width, out.height), hasPlainBackground };
  }

  return { prepare };
})();
