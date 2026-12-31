// Proměna (morph) jedné obrazovky Wrappedu v druhou.
// Co mají obě společné, to se přesune, zvětší a přebarví: písmena nadpisu, plechovky, pruhy, políčka kalendáře.
// Létají kopie ve dvou průhledných vrstvách a mění se jen transform a opacity, takže to telefon zvládne plynule.
// Kopie se vyrobí předem a čekají schované, při klepnutí se už jen rozjedou.
const Morph = (() => {
  const TIME = 900; // ms
  const EASE = [.6, 0, .18, 1], SOFT = [.35, 0, .65, 1];
  const create = (tag, name) => { const el = document.createElement(tag); if (name) el.className = name; return el; };

  // ---------- Kde co leží: střed, velikost a natočení ----------

  const rect = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, r: 0 }; };
  const tilted = el => ({ ...rect(el), w: el.offsetWidth, h: el.offsetHeight, r: parseFloat(getComputedStyle(el).rotate) || 0 });
  // samotná plechovka, bez prázdného místa, které kolem ní v obrázku je
  function pic(img) {
    const box = tilted(img), ratio = (img.naturalWidth || 2) / (img.naturalHeight || 5), tall = Math.min(box.h, box.w / ratio);
    return { ...box, w: tall * ratio, h: tall };
  }
  // k-tý z n stejných dílů, buď vedle sebe, nebo nad sebou (down)
  function part(box, k, n, down = false) {
    const off = (k + .5) / n - .5, dx = down ? 0 : off * box.w, dy = down ? off * box.h : 0, a = box.r * Math.PI / 180;
    return { x: box.x + dx * Math.cos(a) - dy * Math.sin(a), y: box.y + dx * Math.sin(a) + dy * Math.cos(a), w: down ? box.w : box.w / n, h: down ? box.h / n : box.h, r: box.r };
  }

  // ---------- Písmena ----------

  function letters(el) {
    const out = [], range = document.createRange(), walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode, css = getComputedStyle(node.parentElement), size = parseFloat(css.fontSize);
      const look = { size, color: css.color, family: css.fontFamily, weight: css.fontWeight, stretch: css.fontStretch, digits: css.fontVariantNumeric, space: parseFloat(css.letterSpacing) || 0 };
      let at = 0;
      for (const ch of node.data) {
        range.setStart(node, at);
        range.setEnd(node, at += ch.length);
        if (!ch.trim()) continue;
        const r = range.getBoundingClientRect();
        out.push({ ...look, ch, x: r.left, y: r.top + r.height / 2, w: r.width, h: r.height });
      }
    }
    return out;
  }
  function glyph(l, size) {
    const el = create('span', 'glyph'), k = size / l.size;
    el.textContent = l.ch;
    Object.assign(el.style, { fontFamily: l.family, fontWeight: l.weight, fontStretch: l.stretch, fontVariantNumeric: l.digits, fontSize: `${size}px`, lineHeight: `${l.h * k}px`, letterSpacing: `${l.space * k}px`, color: l.color });
    return el;
  }
  // Které písmeno se promění v které. Stejná zůstanou stejná, ostatní se rozdělí mezi ně, takže žádné nezbyde.
  function pairUp(a, b) {
    const n = a.length, m = b.length, best = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i][j] = a[i].ch === b[j].ch ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
    const out = [];
    let i = 0, j = 0, fromI = 0, fromJ = 0;
    const fill = () => {
      const x = i - fromI, y = j - fromJ, count = Math.max(x, y);
      for (let k = 0; k < count; k++) out.push([x ? fromI + Math.floor(k * x / count) : Math.min(fromI, n - 1), y ? fromJ + Math.floor(k * y / count) : Math.min(fromJ, m - 1), false]);
    };
    while (i < n && j < m) {
      if (a[i].ch === b[j].ch) { fill(); out.push([i, j, true]); fromI = ++i; fromJ = ++j; }
      else if (best[i + 1][j] >= best[i][j + 1]) i++;
      else j++;
    }
    i = n; j = m;
    fill();
    return out;
  }

  // ---------- Časová osa ----------
  // Časy jsou části celku od 0 do 1. flip = cesta zpátky, přehraje se zrcadlově.
  // isOld(el) = věc patří obrazovce, na kterou se ještě kouká, takže se na ni sáhne až ve chvíli startu.

  return function morph(stage, flip, isOld) {
    const low = create('div', 'low'), sky = create('div', 'sky'), clock = create('i');
    const jobs = [];
    let moves = [];
    low.append(clock);

    function prepare([el, a, b, t0, t1, c]) {
      const [from, to, s, e, ease] = flip ? [b, a, 1 - t1, 1 - t0, [1 - c[2], 1 - c[3], 1 - c[0], 1 - c[1]]] : [a, b, t0, t1, c];
      const move = el.animate([{ ...from, easing: `cubic-bezier(${ease.map(x => x.toFixed(3)).join()})` }, to], { delay: s * TIME, duration: Math.max(1, (e - s) * TIME), fill: 'both' });
      move.pause();
      return { move, end: e * TIME };
    }

    const m = {
      low, sky, rect, tilted, pic, part,

      track(el, a, b, t0 = 0, t1 = 1, ease = EASE) { jobs.push([el, a, b, t0, t1, ease]); return el; },
      fade: (el, a, b, t0, t1) => m.track(el, { opacity: a }, { opacity: b }, t0, t1, SOFT),
      hide: el => m.fade(el, 0, 0, 0, 1),

      // Kopie přeletí z jednoho místa na druhé. Vždycky má tu větší velikost, ať není rozmazaná.
      fly(el, a, b, { t0 = 0, t1 = 1, ease = EASE, into = sky, max = 1e4 } = {}) {
        const w = Math.min(max, Math.max(a.w, b.w)), h = Math.min(max, Math.max(a.h, b.h));
        const at = s => ({ transform: `translate(${s.x - w / 2}px, ${s.y - h / 2}px) rotate(${s.r}deg) scale(${s.w / w}, ${s.h / h})` });
        el.style.width = `${w}px`;
        el.style.height = `${h}px`;
        into.append(el);
        return m.track(el, at(a), at(b), t0, t1, ease);
      },
      tile(color) { const el = create('div'); el.style.background = color; return el; },
      copy(img) { const el = new Image(); el.decoding = 'sync'; el.referrerPolicy = 'no-referrer'; el.alt = ''; el.src = img.currentSrc || img.src; return el; },

      // Nadpis se promění po písmenkách.
      words(a, b, t0 = 0, t1 = .86) {
        const from = letters(a), to = letters(b);
        if (!from.length || !to.length || Math.max(from.length, to.length) > 34) { m.swap(a, b, t0, t1); return; }
        const list = pairUp(from, to), usedA = new Set(), usedB = new Set(), lag = (t1 - t0) * .24, len = t1 - t0 - lag;
        list.forEach(([i, j, twins]) => { if (twins) { usedA.add(i); usedB.add(j); } });
        m.hide(a);
        m.hide(b);
        list.forEach(([i, j, twins], n) => {
          const x = from[i], y = to[j], s = t0 + lag * n / list.length, size = Math.max(x.size, y.size);
          const put = (l, place) => ({ transform: `translate(${place.x + (place.w - l.w * place.size / l.size) / 2}px, ${place.y - l.h * size / l.size / 2}px) scale(${place.size / size})` });
          const send = l => { const el = glyph(l, size); sky.append(el); return m.track(el, put(l, x), put(l, y), s, s + len); };
          if (twins && x.family === y.family) {
            send(x);
            if (x.color !== y.color) m.fade(send(y), 0, 1, s + len * .15, s + len * .75);
            return;
          }
          if (twins || !usedA.has(i)) m.fade(send(x), 1, 0, s + len * .08, s + len * .55);
          if (twins || !usedB.has(j)) m.fade(send(y), 0, 1, s + len * .32, s + len * .78);
          usedA.add(i);
          usedB.add(j);
        });
      },

      // Celý text se přesune a cestou se prolne s druhým.
      swap(a, b, t0 = 0, t1 = .8) {
        const from = rect(a), to = rect(b), k = parseFloat(getComputedStyle(b).fontSize) / parseFloat(getComputedStyle(a).fontSize), len = t1 - t0;
        const dx = to.x - to.w / 2 - from.x + from.w / 2, dy = to.y - from.y;
        m.track(a, { transform: 'none' }, { transform: `translate(${dx + (k - 1) * from.w / 2}px, ${dy}px) scale(${k})` }, t0, t1);
        m.track(b, { transform: `translate(${-dx + (1 / k - 1) * to.w / 2}px, ${-dy}px) scale(${1 / k})` }, { transform: 'none' }, t0, t1);
        m.fade(a, 1, 0, t0, t0 + len * .5);
        m.fade(b, 0, 1, t0 + len * .3, t0 + len * .85);
      },

      // Odstavce jsou pokaždé o něčem jiném: staré ustoupí směrem k novým a ty odtamtud přijdou.
      notes(a, b) {
        const y = list => rect(list[0]).y, way = a.length && b.length ? Math.max(-46, Math.min(46, (y(b) - y(a)) * .4)) : 18;
        a.forEach(el => { m.track(el, { transform: 'none' }, { transform: `translate(0px, ${way}px)` }, 0, .5); m.fade(el, 1, 0, 0, .3); });
        b.forEach((el, i) => { m.track(el, { transform: `translate(0px, ${-way}px)` }, { transform: 'none' }, .32 + i * .04, .92 + i * .04); m.fade(el, 0, 1, .5 + i * .04, .88 + i * .04); });
      },

      // Samolepka s hláškou se přelepí a přebarví, text se v ní vymění.
      sticker(a, b) {
        if (!a || !b) {
          if (a) { m.track(a, { transform: 'none' }, { transform: 'scale(.7)' }, 0, .4); m.fade(a, 1, 0, 0, .22); }
          if (b) { m.track(b, { transform: 'scale(.2)' }, { transform: 'none' }, .5, 1); m.fade(b, 0, 1, .5, .75); }
          return;
        }
        const from = tilted(a), to = tilted(b);
        const shape = el => { const c = m.tile(getComputedStyle(el).backgroundColor); c.style.borderRadius = getComputedStyle(el).borderRadius; return c; };
        const text = el => {
          const css = getComputedStyle(el), c = create('div');
          c.textContent = el.textContent;
          Object.assign(c.style, { boxSizing: 'border-box', minWidth: `${Math.ceil(parseFloat(css.width)) + 1}px`, padding: css.padding, font: css.font, lineHeight: css.lineHeight, fontFamily: css.fontFamily, fontSize: css.fontSize, fontWeight: css.fontWeight, color: css.color, textWrap: css.textWrap });
          return c;
        };
        m.hide(a);
        m.hide(b);
        m.fly(shape(a), from, to, { t0: .04, t1: .82 });
        m.fade(m.fly(shape(b), from, to, { t0: .04, t1: .82 }), 0, 1, .14, .6);
        const [old, fresh] = [text(a), text(b)];
        // text se nenatahuje, jen se veze se samolepkou
        m.fade(m.fly(old, from, { ...from, x: to.x - to.w / 2 + from.w / 2, y: to.y, r: to.r }, { t0: .04, t1: .82 }), 1, 0, 0, .26);
        m.fade(m.fly(fresh, { ...to, x: from.x - from.w / 2 + to.w / 2, y: from.y, r: from.r }, to, { t0: .04, t1: .82 }), 0, 1, .52, .86);
      },

      // ---------- Ovládání ----------

      build() {
        stage.append(low, sky);
        moves = jobs.filter(([el]) => !isOld(el)).map(prepare);
        return m;
      },
      start() { moves.push(...jobs.filter(([el]) => isOld(el)).map(prepare)); },
      // za prstem
      seek(t) { moves.forEach(({ move }) => { move.currentTime = t * TIME; }); },
      // doběhne do konce; co už cestou za prstem doběhlo, by se jinak spustilo znovu od začátku
      play(t, done) {
        if (t >= 1) { done(); return; }
        moves.forEach(({ move, end }) => { if (t * TIME < end) move.play(); });
        moves.find(({ end }) => end === TIME).move.onfinish = done;
      },
      // vrátí se na začátek
      back(t, done) {
        const began = performance.now(), took = 120 + 180 * t;
        const step = now => {
          const k = Math.min(1, Math.max(0, now - began) / took);
          if (!moves.length) return;
          m.seek(t * (1 - k) ** 2);
          if (k < 1) requestAnimationFrame(step); else done();
        };
        requestAnimationFrame(step);
      },
      stop() {
        moves.forEach(({ move }) => move.cancel());
        moves = [];
        low.remove();
        sky.remove();
      },
    };
    // hodiny celé proměny, podle nich se pozná konec
    m.hide(clock);
    return m;
  };
})();
