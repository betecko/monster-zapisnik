(() => {
  const $ = id => document.getElementById(id);

  // Co po updatu na slabém signálu nedorazí do tří vteřin, vezme se ze starší kopie (sw.js). Stránka, styly a skript by
  // se pak potkaly každý z jiné verze. Jedno načtení znovu to srovná. Číslo je i v index.html a css/style.css a zvedá se,
  // když na sobě ty tři soubory závisí.
  window.VERZE = '16';
  try {
    if (document.documentElement.dataset.verze !== window.VERZE && !sessionStorage.getItem('znovu')) {
      sessionStorage.setItem('znovu', 'ano');
      location.reload();
      return;
    }
  } catch { /* bez úložiště se jen nenačte znovu */ }

  // ---------- Pomůcky ----------

  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === null || value === undefined || value === false) continue;
      if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
      else el.setAttribute(key, value === true ? '' : value);
    }
    el.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
    return el;
  }

  const pad = n => String(n).padStart(2, '0');
  const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const dateOf = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
  const todayKey = () => keyOf(new Date());
  const yesterdayKey = () => { const now = new Date(); return keyOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)); };
  const isDateKey = key => typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) && keyOf(dateOf(key)) === key;

  const fmtDay = new Intl.DateTimeFormat('cs', { weekday: 'long', day: 'numeric', month: 'long' });
  const fmtDayYear = new Intl.DateTimeFormat('cs', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const fmtDate = new Intl.DateTimeFormat('cs', { day: 'numeric', month: 'long' });
  const fmtTime = new Intl.DateTimeFormat('cs', { hour: 'numeric', minute: '2-digit' });
  const MONTHS_IN = ['lednu', 'únoru', 'březnu', 'dubnu', 'květnu', 'červnu', 'červenci', 'srpnu', 'září', 'říjnu', 'listopadu', 'prosinci'];
  const MONTHS_SHORT = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'];
  const MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];

  const capital = s => s.charAt(0).toLocaleUpperCase('cs') + s.slice(1);
  const plural = (n, one, few, many) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);
  const money = n => new Intl.NumberFormat('cs', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n) + ' Kč';
  const round2 = n => Math.round(n * 100) / 100;
  const sum = list => round2(list.reduce((s, e) => s + (e.price ?? 0), 0));
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

  // Vrátí číslo, null (prázdné pole), nebo undefined (nejde přečíst).
  function parsePrice(text) {
    const clean = text.replace(',', '.').replace(/\.$/, '');
    if (!clean) return null;
    if (!/^\d{1,5}(\.\d{1,2})?$/.test(clean)) return undefined;
    return Number(clean);
  }

  // Nechá z textu jen to, co patří do ceny: číslice a jednu čárku, nejvýš 9999,99.
  function onlyPrice(text) {
    const digits = text.replace(text.includes(',') ? /[^\d,]/g : /[^\d.]/g, '').replace('.', ',');
    const [whole, ...rest] = digits.split(',');
    const crowns = whole.replace(/^0+(?=\d)/, '').slice(0, 4);
    return crowns && rest.length ? `${crowns},${rest.join('').replace(/\D/g, '').slice(0, 2)}` : crowns;
  }

  // Drobná nastavení. Když úložiště není k dispozici, platí jen do zavření.
  const remember = (key, value) => { try { localStorage.setItem(key, value); } catch { /* nevadí */ } };
  const recall = key => { try { return localStorage.getItem(key); } catch { return null; } };

  // ---------- Data ----------

  let entries = [];
  let saved = new Map();
  let cache = new Map();
  let view = monthOf(todayKey());

  function monthOf(key) { return { y: Number(key.slice(0, 4)), m: Number(key.slice(5, 7)) - 1 }; }
  const monthKey = (y, m) => `${y}-${pad(m + 1)}`;
  const shift = ({ y, m }, by) => { const d = new Date(y, m + by, 1); return { y: d.getFullYear(), m: d.getMonth() }; };
  const inMonth = ({ y, m }) => entries.filter(e => e.date.startsWith(monthKey(y, m) + '-'));
  const byTime = (a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt;

  function flavor(id) {
    if (!cache.has(id)) cache.set(id, Flavors.resolve(id, saved.get(id)));
    return cache.get(id);
  }

  function allFlavors() {
    const own = [...saved.values()].filter(f => !Flavors.isBuiltin(f.id)).sort((a, b) => a.createdAt - b.createdAt);
    return [...own, ...Flavors.list].map(f => flavor(f.id)).filter(f => !f.missing);
  }

  // ---------- Red Bull ----------

  // Je navíc: dokud si ho člověk v nastavení nezapne, appka o něm mlčí. Kdo už ho v zápiskách má (třeba ze zálohy
  // z jiného telefonu), má ho zapnutý sám od sebe. Vypnutí nic nemaže, Red Bully se jen přestanou nabízet.
  const BULL_KEY = 'monster-zapisnik-redbull';
  let bullChoice = recall(BULL_KEY);
  const isBull = e => flavor(e.flavorId).brand === 'redbull';
  const hasBulls = () => entries.some(isBull);
  const bullsOn = () => (bullChoice ? bullChoice === 'ano' : hasBulls());
  const offered = f => f.brand !== 'redbull' || bullsOn();

  // Jak se tomu, co je v zápisech, říká: samé Monstery, samé Red Bully, nebo obojí (js/words.js).
  // talk = totéž pro obecné texty, které nemluví o konkrétních zápisech.
  const talk = () => (bullsOn() || hasBulls() ? 'mix' : 'monster');
  function kindOf(list) {
    const bulls = list.filter(isBull).length;
    return !list.length ? talk() : !bulls ? 'monster' : bulls === list.length ? 'redbull' : 'mix';
  }
  const drinks = list => Words.count(list.length, kindOf(list));

  async function reload() {
    const [e, f] = await Promise.all([Db.all('entries'), Db.all('flavors')]);
    entries = e.sort(byTime);
    saved = new Map(f.map(x => [x.id, x]));
    cache = new Map();
  }

  async function guard(work) {
    try {
      await work();
      return true;
    } catch (err) {
      console.error(err);
      toast(err?.name === 'QuotaExceededError' ? 'Nepovedlo se uložit, v prohlížeči došlo místo.' : 'Nepovedlo se uložit. Zkus to prosím znovu.');
      return false;
    }
  }

  // ---------- Dialogy a oznámení ----------

  const isOpen = dialog => dialog.open && !dialog.classList.contains('leaving');
  const openDialogs = () => [...document.querySelectorAll('dialog[open]')].filter(isOpen);

  // Kroužek fokusu patří ke klávesnici. Jestli ho ukázat i po fokusu ze skriptu, si každý prohlížeč odhaduje po svém,
  // tak ať po zavření lednice prstem nezůstane svítit kolem plusu.
  let byKeys = false;
  ['keydown', 'pointerdown'].forEach(type => addEventListener(type, () => { byKeys = type === 'keydown'; }, true));

  // Stejný pohyb pro všechno, co přijíždí a odjíždí: rychle vyrazí a dlouze dojede.
  const GLIDE = 'cubic-bezier(.32, .72, 0, 1)';
  // Zavírané okno nejdřív odjede z obrazovky a teprve pak se doopravdy zavře. Pro appku je zavřené hned.
  const leaving = new Map();
  let atOnce = false;
  function closeDialog(dialog) {
    if (!isOpen(dialog)) return;
    if (isCalm() || atOnce) { gone(dialog); return; }
    // okno může být zrovna napůl otevřené nebo stažené prstem, odjíždí odtamtud
    const { translate, opacity } = getComputedStyle(dialog), from = translate === 'none' ? '0 0' : translate;
    const slides = dialog.matches('.sheet, .fridge'), low = slides && onPhone.matches && !dialog.matches('.handing');
    const away = dialog.matches('.card') ? '0 calc(100% + 150px)' : '0 100%';
    dialog.classList.add('leaving');
    // lednice je na telefonu průhledná a její části odjíždějí každá po svém (viz .fridge.leaving), tady se jen odměří čas
    const move = dialog.animate(low && dialog.matches('.fridge') ? [] : low ? [{ translate: from }, { translate: away }] : [{ translate: from, opacity }, { translate: slides ? '0 26px' : from, opacity: 0 }], { duration: low ? 300 : 200, easing: GLIDE, fill: 'forwards' });
    leaving.set(dialog, move);
    move.onfinish = () => gone(dialog);
    dialog.dispatchEvent(new Event('leave'));
  }
  function gone(dialog) {
    HTMLDialogElement.prototype.close.call(dialog);
    dialog.classList.remove('leaving', 'handing');
    dialog.style.translate = '';
    const move = leaving.get(dialog);
    leaving.delete(dialog);
    if (move) { move.onfinish = null; move.cancel(); }
  }

  document.querySelectorAll('dialog').forEach(dialog => {
    dialog.close = () => closeDialog(dialog);
    // Kdo klepne dřív, než okno odjede, míří na to, co je pod ním. Hned po zavření je to ale jen omylem dvojité klepnutí.
    dialog.addEventListener('click', e => {
      const move = leaving.get(dialog);
      if (!move) return;
      e.stopPropagation();
      e.preventDefault();
      if (!e.detail || move.currentTime < 180) return;
      gone(dialog);
      document.elementFromPoint(e.clientX, e.clientY)?.closest('button, a')?.click();
    }, true);
    // Escape a tlačítko zpět na Androidu; ruší se tak i výběr souboru uvnitř okna, ten ho zavřít nemá
    dialog.addEventListener('cancel', e => { if (e.target === dialog && e.cancelable) { e.preventDefault(); dialog.close(); } });
    // Klik vedle okna ho zavře. Tah, který začal uvnitř (označování textu), ne.
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', e => { pressedOutside = e.target === dialog; });
    dialog.addEventListener('click', e => {
      if ((e.target === dialog && pressedOutside) || e.target.closest('[data-close]')) dialog.close();
    });
    dialog.addEventListener('close', () => {
      placeToast();
      settleViewport();
      if (!openDialogs().length && document.activeElement === document.body) $('plus').focus({ preventScroll: true, focusVisible: byKeys });
    });
  });

  let toastTimer = 0;
  // Oznámení musí být uvnitř otevřeného okna, jinak by na něj nešlo kliknout.
  function placeToast() {
    const host = openDialogs().pop() || document.body;
    if ($('toast').parentNode !== host) host.append($('toast'));
  }
  function toast(text, action) {
    const el = $('toast');
    const [label, button] = el.children;
    placeToast();
    label.textContent = text;
    button.hidden = !action;
    if (action) {
      button.textContent = action.label;
      button.onclick = () => { el.hidden = true; action.run(); };
    }
    toastOut?.cancel();
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, action ? 8000 : 4500);
  }
  let toastOut = null;
  function hideToast() {
    const el = $('toast');
    if (el.hidden || isCalm()) { el.hidden = true; return; }
    if (toastOut?.playState === 'running') return;
    toastOut = el.animate([{}, { opacity: 0, translate: '0 10px' }], { duration: 180, easing: 'ease-in' });
    toastOut.onfinish = () => { el.hidden = true; };
  }

  // klepnutí na oznámení ho schová, ať nepřekáží
  $('toast').addEventListener('click', hideToast);

  // ---------- Obrázky plechovek ----------

  // Když se oficiální obrázek nenačte (třeba bez internetu), naskočí čistá plechovka bez potisku.
  const broken = new Set();
  function can(f, props = {}) {
    const img = h('img', { alt: '', draggable: 'false', referrerpolicy: 'no-referrer', ...props });
    img.addEventListener('error', () => {
      if (img.src === f.fallback) return;
      broken.add(f.src);
      // ať se nepovedený obrázek nedrží v paměti pro použití bez internetu
      if (onWeb && window.caches) caches.open('monster-zapisnik-obrazky').then(c => c.delete(f.src)).catch(() => {});
      img.src = f.fallback;
    });
    img.src = broken.has(f.src) ? f.fallback : f.src;
    // Než se obrázek načte, drží jeho místo obrys plechovky.
    if (!img.complete) {
      img.classList.add('loading');
      img.addEventListener('load', () => img.classList.remove('loading'), { once: true });
    }
    return img;
  }
  addEventListener('online', () => broken.clear());

  // Obrázky se stáhnou do paměti prohlížeče předem, ať je lednice hned plná.
  function warmUp() {
    allFlavors().filter(f => !f.hidden && offered(f) && f.src !== f.fallback).forEach(f => can(f));
  }

  // Nové okno schová staré oznámení, ať nezůstane viset pod ním.
  function showDialog(id) {
    $('toast').hidden = true;
    if (leaving.has($(id))) gone($(id));
    $(id).showModal();
  }

  // ---------- Hlavní obrazovka ----------

  // Rok se odemyká na Silvestra. Od té chvíle jde listovat novým rokem
  // a ze starého je hotový Wrapped. Počítá se to z data, takže to platí každý rok.
  const isEve = () => todayKey().endsWith('-12-31');
  const openYear = () => new Date().getFullYear() + (isEve() ? 1 : 0);
  const hasYear = y => entries.some(e => e.date.startsWith(`${y}-`));
  const lastMonth = () => {
    const last = entries.length ? Number(entries[entries.length - 1].date.slice(0, 4)) : 0;
    return monthKey(Math.max(openYear(), last), 11);
  };

  // Animace se řídí systémem, dokud si je člověk v nastavení nepřepne sám.
  const systemCalm = matchMedia('(prefers-reduced-motion: reduce)');
  const MOTION_KEY = 'monster-zapisnik-animace';
  let motion = recall(MOTION_KEY);
  const isCalm = () => (motion ? motion === 'ne' : systemCalm.matches);
  function applyMotion() {
    document.documentElement.classList.toggle('calm', isCalm());
    $('motion').checked = !isCalm();
    $('motion-note').hidden = !systemCalm.matches;
  }
  systemCalm.addEventListener('change', applyMotion);
  $('motion').addEventListener('change', e => {
    motion = e.target.checked ? 'ano' : 'ne';
    remember(MOTION_KEY, motion);
    applyMotion();
  });
  applyMotion();

  let justAdded = null;

  // Příchutě měsíce od nejpitější: [id, počet]
  function rankingOf(list) {
    const counts = new Map();
    list.forEach(e => counts.set(e.flavorId, (counts.get(e.flavorId) || 0) + 1));
    return [...counts].sort((a, b) => b[1] - a[1] || flavor(a[0]).name.localeCompare(flavor(b[0]).name, 'cs'));
  }

  // Všechno znovu: po změně dat, příchutí nebo dne.
  function render() {
    const focused = document.activeElement?.dataset?.date;
    renderTitle();
    $('plus').setAttribute('aria-label', Words.say('Zapsat {monster}', talk()));
    pagers.forEach(p => { p.clear(); p.show(view); p.sync(); });
    if (focused) $('days').querySelector(`[data-date="${focused}"]`)?.focus({ preventScroll: true });
    paintTone();
    renderGate();
    renderProgress();
    if (pageNow() === 'settings') renderSettings();
    if (isOpen($('day-dialog'))) renderDay();
    followFile();
    justAdded = null;
    finishLater(200);
  }

  // Celá stránka svítí barvou příchutě, která v měsíci vede.
  let toneNow = null;
  function monthTone() {
    const top = rankingOf(inMonth(view))[0];
    return top ? flavor(top[0]).tone : '#a5dc1e';
  }
  function paintTone(tone = monthTone()) {
    if (tone === toneNow) return;
    toneNow = tone;
    document.querySelectorAll('.aura').forEach(aura => crossfade(aura, tone));
  }
  // Přechod barvy: dvě vrstvy přes sebe a nová se prolne přes starou. Přelévat samotnou barvu by znamenalo
  // překreslovat všechno, co ji používá, v každém snímku.
  function crossfade(host, tone) {
    const next = host.querySelector('i:not(.on)');
    next.style.setProperty('--tone', tone);
    host.querySelector('i.on').classList.remove('on');
    next.classList.add('on');
  }

  // ---------- Listování měsíci ----------

  // Pruh s měsíci je obyčejné posouvání do strany, které se zastaví na každém měsíci. O pohyb za prstem i dojezd se
  // stará přímo telefon, a jen proto jede i na 120 Hz: co posouvá skript, překresluje Safari nejvýš 60× za vteřinu.
  // Každý měsíc má v pruhu svoje pevné místo (--at), takže se při listování nic nepřeskládává. Hotový je vždycky ten,
  // co je vidět, a oba sousedi.
  const orderOf = v => v.y * 12 + v.m, viewOf = n => ({ y: Math.floor(n / 12), m: n % 12 });
  // první místo v pruhu: Monster je z roku 2002
  const firstMonth = () => Math.min(2002 * 12, entries.length ? orderOf(monthOf(entries[0].date)) : Infinity);
  // gap = mezera mezi měsíci, ať záře jednoho nesahá do druhého
  function Pager(strip, make, gap) {
    const sheets = new Map(); // pořadí měsíce → list
    strip.style.setProperty('--gap', `${gap}px`);
    // aim = měsíc, na který pruh zrovna jede po klepnutí na šipku
    let now = null, first = 0, wide = 0, aim = null, resting = 0;
    function mark(n, el) {
      el.classList.toggle('near', n !== now);
      el.classList.toggle('next', n > now);
      if (n === now) el.inert = false;
      // id nese jen list, který je vidět
      for (const x of [el, ...el.querySelectorAll('[data-part]')]) if (n !== now) x.removeAttribute('id'); else x.id = x.dataset.part;
    }
    function sheet(n) {
      if (sheets.has(n) || n < first) return;
      const el = make(viewOf(n));
      el.style.setProperty('--at', n - first);
      mark(n, el);
      sheets.set(n, el);
      strip.append(el);
    }
    const keep = test => sheets.forEach((el, n) => { if (!test(n)) { el.remove(); sheets.delete(n); } });
    // šířka pruhu, na počítači ji pruh s přehledem nemá (je rozložený vedle kalendáře)
    const width = () => (strip.clientWidth ? strip.getBoundingClientRect().width : 0);
    // o kolik je pruh vedle: off v px, lean v měsících (0 = stojí přesně na měsíci, .5 = napůl v dalším)
    const off = () => strip.getBoundingClientRect().left - sheets.get(now).getBoundingClientRect().left;
    const lean = () => off() / (wide + gap);
    const self = {
      clear() { keep(() => false); now = null; },
      show(v) {
        const n = orderOf(v);
        if (n !== now) {
          if (now === null) first = firstMonth();
          now = n;
          keep(k => Math.abs(k - n) <= 1);
          sheet(n);
          sheets.forEach((el, k) => mark(k, el));
        }
      },
      // Postaví pruh přesně na měsíc. Je potřeba i po otočení displeje a po návratu na záložku.
      sync() {
        aim = null;
        wide = width();
        if (!wide || now === null) return;
        const by = off();
        if (Math.abs(by) > .5) strip.scrollLeft -= by;
      },
      // přejede na sousední měsíc
      glide() {
        wide = width();
        if (!wide || isCalm()) { self.sync(); return; }
        self.hold();
        aim = now;
        strip.scrollTo({ left: strip.scrollLeft - off(), behavior: 'smooth' });
      },
      // drobné naskočení, když se měsíc mění jinak než listováním
      appear(way) {
        self.sync();
        // hýbe se celý pruh, na posunutý měsíc by se posouvání zase zarovnalo
        if (wide && !isCalm()) strip.animate([{ transform: `translateX(${way > 0 ? 36 : -36}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2, .8, .2, 1)' });
      },
      moving: () => Boolean(wide && now !== null && strip.clientWidth && Math.abs(lean()) > .02),
      // kolik px ještě zbývá dojet
      rest: () => (self.moving() ? Math.abs(off()) : 0),
      // po dojezdu: na sousední nejde klepnout ani se na ně dostat klávesnicí
      tidy() { sheets.forEach((el, k) => { if (k !== now) el.inert = true; }); },
      // připraví souseda, za zamčený konec se nejde
      ready(side) { if (now !== null && (side < 0 || !atEnd())) sheet(now + side); },
      // Pruh je vysoký jako měsíc, který je vidět. Při přejíždění musí být jako ten nejvyšší, jinak by sousedovi
      // uřízl spodek. Po dojezdu se výška zase uvolní, kratší měsíc ale nesmí stránku utrhnout pod prstem.
      hold() {
        const { paddingTop, paddingBottom } = getComputedStyle(strip);
        strip.style.minHeight = `${Math.max(...[...sheets.values()].map(el => el.offsetHeight)) + parseFloat(paddingTop) + parseFloat(paddingBottom)}px`;
      },
      release() {
        if (!strip.style.minHeight || now === null) return;
        const { paddingTop, paddingBottom } = getComputedStyle(strip), high = sheets.get(now).offsetHeight + parseFloat(paddingTop) + parseFloat(paddingBottom);
        const over = Math.min(scrollY, scrollY + innerHeight - (document.documentElement.scrollHeight - strip.offsetHeight + high));
        const free = () => { if (!self.moving()) strip.style.minHeight = ''; };
        if (over <= 0 || isCalm()) { free(); return; }
        scrollBy({ top: -over, behavior: 'smooth' });
        setTimeout(free, 450);
      },
    };
    // Pruh stojí. Kdyby se zastavil mezi měsíci (drží ho prst), zkusí se to za chvíli znovu.
    function rest() {
      clearTimeout(resting);
      if (now === null || !strip.clientWidth) return;
      if (self.moving()) { resting = setTimeout(rest, 150); return; }
      aim = null;
      finish();
      // měsíc se nezměnil (nedotažený tah), dodělat zbývá jen výška
      if (!todo.length) self.release();
    }
    strip.addEventListener('scroll', () => {
      if (now === null || !strip.clientWidth) return;
      if (Math.abs(width() - wide) > .5) { self.sync(); return; }
      clearTimeout(resting);
      resting = setTimeout(rest, 120);
      const by = lean();
      if (Math.abs(by) < .004) return;
      if (!strip.style.minHeight) self.hold();
      const n = now + Math.round(by);
      if (aim === null && n !== now && sheets.has(n)) arrive(self, n);
    }, { passive: true });
    strip.addEventListener('scrollend', rest);
    // prst pruh převezme, i když zrovna jede po klepnutí na šipku
    strip.addEventListener('touchstart', () => { aim = null; }, { passive: true });
    new ResizeObserver(() => { if (now !== null && Math.abs(width() - wide) > .5) self.sync(); }).observe(strip);
    return self;
  }
  const daysPager = Pager($('days-reel'), daysOf, 32), statsPager = Pager($('stats-reel'), statsOf, 100);
  const pagers = [daysPager, statsPager];
  // Na telefonu je vidět buď kalendář, nebo přehled měsíce. Na počítači obojí a listuje se kalendářem.
  const onPhone = matchMedia('(max-width: 760px)');
  const pager = () => (pageNow() === 'stats' && onPhone.matches ? statsPager : daysPager);

  // Co při listování nemusí být hned, počká, až měsíc dojede: barva stránky, druhý pohled a noví sousedi.
  // Každé zvlášť, ať se to nesejde do jednoho snímku.
  let finishing = 0, todo = [];
  function finishLater(ms) {
    todo = [() => pagers.forEach(p => p.show(view)), paintTone, () => pager().ready(-1), () => pager().ready(1), () => pager().tidy(), () => pager().release(), drawProgress, prepareShelves];
    clearTimeout(finishing);
    finishing = setTimeout(finish, ms);
  }
  // dokud pruh jede, nedělá se nic
  function finish() {
    clearTimeout(finishing);
    if (!todo.length) return;
    if (pager().moving()) { finishing = setTimeout(finish, 250); return; }
    todo.shift()();
    finishing = setTimeout(finish, 16);
  }

  // Prst přejel na vedlejší měsíc. Další soused se staví hned, ať je hotový pro příští tah.
  function arrive(p, n) {
    if (p !== pager()) return;
    const by = n - orderOf(view);
    view = viewOf(n);
    p.show(view);
    renderTitle(by);
    if (!onPhone.matches) statsPager.show(view);
    setTimeout(() => { if (orderOf(view) === n) p.ready(Math.sign(by)); });
    finishLater(900);
  }

  // Přejde na jiný měsíc. Na sousední přejede, jinam nebo se softly jen naskočí.
  function go(to, { softly = false } = {}) {
    const by = orderOf(to) - orderOf(view), p = pager();
    if (!by || orderOf(to) < firstMonth()) return;
    p.hold();
    view = to;
    p.show(view);
    renderTitle(by);
    // na počítači je přehled vedle kalendáře, tam se mění s ním
    if (!onPhone.matches) statsPager.show(view);
    if (softly || Math.abs(by) > 1) { p.appear(by); finishLater(350); } else { p.glide(); finishLater(isCalm() ? 30 : 900); }
  }

  const atEnd = () => monthKey(view.y, view.m) >= lastMonth();
  const sayLocked = () => toast(`Rok ${view.y + 1} se odemkne na Silvestra.`);
  function turn(by) { if (by > 0 && atEnd()) sayLocked(); else go(shift(view, by)); }

  // Za zamčený konec pruh nejde, jen se natáhne a vrátí. Kdo to zkusí, dozví se proč.
  {
    let from = null;
    $('board').addEventListener('touchstart', e => { const [t] = e.touches; from = e.touches.length === 1 && atEnd() ? { x: t.clientX - pager().rest(), y: t.clientY } : null; }, { passive: true });
    $('board').addEventListener('touchend', e => {
      const t = e.changedTouches[0], by = from && from.x - t.clientX;
      if (by > 60 && by > Math.abs(t.clientY - from.y) * 1.3 && atEnd()) sayLocked();
      from = null;
    }, { passive: true });
  }

  // Tah prstem. axis = směr, onMove dostává posun v px, onEnd výsledek (-1, 0, nebo 1) a rychlost prstu v px/ms.
  // Myš se nechává být, ta má tlačítka.
  function swipe(el, { axis = 'x', onMove = () => {}, onEnd }) {
    const along = e => (axis === 'x' ? e.clientX : e.clientY), across = e => (axis === 'x' ? e.clientY : e.clientX);
    let from = null, by = 0, active = false, swiped = false, trail = [];
    el.addEventListener('pointerdown', e => {
      swiped = false;
      if (e.pointerType === 'mouse' || !e.isPrimary) return;
      // od kraje displeje se táhne systémové gesto zpět
      if (axis === 'x' && Math.min(e.clientX, innerWidth - e.clientX) < 20) return;
      from = { id: e.pointerId, a: along(e), c: across(e), t: e.timeStamp };
      by = 0;
      active = false;
      trail = [];
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerId !== from?.id) return;
      by = along(e) - from.a;
      if (!active && (Math.abs(by) < 10 || Math.abs(by) < Math.abs(across(e) - from.c) * 1.3)) return;
      active = swiped = true;
      trail = [...trail.filter(p => e.timeStamp - p.t < 90), { t: e.timeStamp, by }];
      onMove(by);
    });
    const end = cancelled => e => {
      if (e.pointerId !== from?.id) return;
      const quick = Math.abs(by) > 30 && Math.abs(by) / (e.timeStamp - from.t) > .45;
      const result = !cancelled && (quick || Math.abs(by) > 80) ? Math.sign(by) : 0;
      from = null;
      // rychlost v posledním okamžiku, prst zastavený před puštěním má nulovou
      const [a, z] = [trail[0], trail[trail.length - 1]];
      const speed = !cancelled && a && z.t > a.t && e.timeStamp - z.t < 60 ? (z.by - a.by) / (z.t - a.t) : 0;
      if (active) onEnd(result, speed);
    };
    el.addEventListener('pointerup', end(false));
    el.addEventListener('pointercancel', end(true));
    // tah není klepnutí
    el.addEventListener('click', e => { if (swiped) { e.stopPropagation(); e.preventDefault(); swiped = false; } }, true);
  }

  // Okna vysunutá zespodu jdou stáhnout dolů za horní okraj, karta odkudkoli. Když se nedotáhnou, dojedou zpátky.
  document.querySelectorAll('.sheet').forEach(sheet => {
    let start = null;
    swipe(sheet.querySelector('.card-in, .sheet-head'), {
      axis: 'y',
      onMove: px => { start ??= px; sheet.style.translate = px > start ? `0 ${(px - start).toFixed(1)}px` : ''; },
      onEnd: (way, speed) => {
        start = null;
        if (way > 0 && speed > -.25) { sheet.close(); return; }
        const from = sheet.style.translate;
        sheet.style.translate = '';
        if (from && !isCalm()) sheet.animate([{ translate: from }, { translate: '0 0' }], { duration: 340, easing: GLIDE });
      },
    });
  });

  // Klávesnice na iPhonu stránku nezmenší, jen ji zakryje. Styly podle tohohle poznají, kolik místa zbylo.
  const viewport = window.visualViewport;
  function fitKeyboard() {
    const root = document.documentElement;
    const was = root.classList.contains('kb'), is = viewport.scale < 1.05 && root.clientHeight - viewport.height > 120;
    root.classList.toggle('kb', is);
    root.style.setProperty('--vh', `${Math.round(viewport.height)}px`);
    root.style.setProperty('--vt', `${Math.round(viewport.offsetTop)}px`);
    if (is !== was) fitScreen();
  }
  if (viewport) ['resize', 'scroll'].forEach(type => viewport.addEventListener(type, fitKeyboard));

  // Po schování klávesnice si iOS 26 a 27 někdy myslí, že je displej pořád o kus menší,
  // a spodní lišta se utrhne od kraje. Posun o bod tam a zpátky ho srovná.
  function settleViewport() {
    if (!viewport) return;
    setTimeout(() => {
      const typing = document.activeElement?.matches('input:not([type="checkbox"], [type="file"])');
      const off = Math.abs(innerHeight - viewport.offsetTop - viewport.height);
      if (typing || Math.abs(viewport.scale - 1) > .01 || off <= 1 || off > 120) return;
      scrollBy(0, -1);
      scrollBy(0, 1);
    }, 350);
  }
  addEventListener('focusout', settleViewport);

  // Rozestavení plechovek v jednom dni: [posun v šířkách plechovky, natočení]
  const FAN = { 1: [[0, 0]], 2: [[-.42, -6], [.42, 6]], 3: [[-.62, -10], [0, 0], [.62, 10]] };

  // Nadpis s tlačítky a zvýrazněný den v týdnu. by = směr listování.
  function renderTitle(by = 0) {
    const { y, m } = view, today = todayKey();
    $('month-title').replaceChildren(h('span', {}, capital(MONTHS[m])), ' ', h('span', { class: 'y' }, String(y)));
    const next = $('next-month');
    const locked = monthKey(y, m) >= lastMonth();
    next.setAttribute('aria-disabled', String(locked));
    next.classList.toggle('locked', locked);
    next.title = locked ? `Rok ${y + 1} se odemkne na Silvestra` : '';
    next.setAttribute('aria-label', locked ? next.title : 'Další měsíc');
    const thisMonth = monthKey(y, m) === today.slice(0, 7);
    $('go-today').hidden = thisMonth;
    [...$('weekdays').children].forEach((x, i) => x.classList.toggle('now', thisMonth && i === (dateOf(today).getDay() + 6) % 7));
    if (by && !isCalm()) $('month-title').animate([{ transform: `translateX(${by > 0 ? 22 : -22}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  }

  // List kalendáře s jedním měsícem
  function daysOf({ y, m }) {
    const today = todayKey();
    const byDay = inMonth({ y, m }).reduce((map, e) => map.set(e.date, [...(map.get(e.date) || []), e]), new Map());
    const offset = (new Date(y, m, 1).getDay() + 6) % 7;
    const count = new Date(y, m + 1, 0).getDate();
    const cells = Array.from({ length: offset }, () => h('span', { class: 'blank' }));

    for (let d = 1; d <= count; d++) {
      const key = `${monthKey(y, m)}-${pad(d)}`;
      const drunk = byDay.get(key) || [];
      const names = drunk.map(e => flavor(e.flavorId).name).join(', ');
      const shown = drunk.slice(-3);
      const tones = shown.map(e => flavor(e.flavorId).tone);
      const glow = { 1: [tones[0], tones[0], tones[0]], 2: [tones[0], `color-mix(in oklab, ${tones[0]}, ${tones[1]})`, tones[1]], 3: tones }[shown.length];
      cells.push(h('button', {
        type: 'button',
        class: ['day', key === today && 'today', drunk.length && `has n${shown.length}`, [0, 6].includes((offset + d) % 7) && 'weekend'].filter(Boolean).join(' '),
        style: glow ? glow.map((c, i) => `--t${i + 1}:${c}`).join(';') : null,
        'data-date': key,
        disabled: key > today && !drunk.length,
        'aria-label': `${fmtDay.format(dateOf(key))}, ${drunk.length ? `${drunk.length} ${drinks(drunk)}: ${names}` : 'nic'}`,
        'aria-current': key === today ? 'date' : null,
        title: names || null,
        onclick: () => (drunk.length ? openDay(key) : openAdd({ date: key })),
      },
        h('span', { class: 'num' }, String(d)),
        drunk.length
          ? h('span', { class: 'cans' }, shown.map((e, i) => can(flavor(e.flavorId), {
            'data-entry': e.id,
            class: e.id === justAdded ? 'drop-in' : null,
            style: `--x:${FAN[shown.length][i][0]};--r:${FAN[shown.length][i][1]}deg`,
          })))
          : key <= today && h('span', { class: 'ghost', 'aria-hidden': 'true' }),
        drunk.length > 3 && h('span', { class: 'more' }, `${drunk.length}×`),
        drunk.some(e => e.id === justAdded) && h('span', { class: 'splash' }),
      ));
    }
    // podle počtu týdnů se na telefonu řídí výška políček, ať se měsíc vejde na displej
    return h('div', { class: 'days', 'data-part': 'days', style: `--weeks:${Math.ceil((offset + count) / 7)}` }, cells);
  }

  // Útrata je schovaná, dokud si ji člověk neodkryje. Platí to pro celý přehled, jinak by se dala dopočítat z roku.
  // Po odchodu z přehledu nebo z appky se zase schová.
  let sums = false;
  const eyeSays = () => (sums ? 'Skrýt útratu' : 'Ukázat útratu');
  const barSays = bar => bar.dataset.say + (sums ? bar.dataset.spent : '');
  function showSums(on) {
    if (on === sums) return;
    sums = on;
    $('board').classList.toggle('sums', on);
    $('board').querySelectorAll('.eye').forEach(eye => eye.setAttribute('aria-label', eyeSays()));
    $('board').querySelectorAll('.bars button').forEach(bar => bar.setAttribute('aria-label', barSays(bar)));
  }
  const veiled = (tag, cover, text) => h(tag, { class: 'veil' }, h('i', { class: 'cover', 'aria-hidden': 'true' }, cover), h('b', { class: 'sum' }, text));
  const eye = () => h('button', { type: 'button', class: 'eye', 'aria-label': eyeSays(), onclick: () => showSums(!sums) });
  const eyeSign = () => svg('<svg class="eye-sign" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/><path class="cut" d="M4.500 4.500l15 15"/></svg>');
  addEventListener('visibilitychange', () => { if (document.hidden) showSums(false); });

  // List přehledu: souhrn měsíce, rok a police
  function statsOf(month) {
    const list = inMonth(month), ranking = rankingOf(list);
    return h('div', { class: 'stats', 'data-part': 'stats' },
      h('div', { class: 'side' },
        h('section', { class: 'summary', 'data-part': 'summary', 'aria-label': 'Přehled měsíce' }, summaryOf(month, list, ranking)),
        h('section', { class: 'year', 'data-part': 'year', 'aria-label': 'Přehled roku' }, yearOf(month))),
      h('section', { class: 'lineup', 'data-part': 'lineup', 'aria-label': 'Vypité příchutě', hidden: !ranking.length }, lineupOf(month, list, ranking)),
    );
  }

  function summaryOf(month, list, ranking) {
    const prevMonth = shift(month, -1);
    const isNow = monthKey(month.y, month.m) === todayKey().slice(0, 7);
    const star = ranking.length ? flavor(ranking[0][0]) : null;

    const hero = h('div', { class: 'hero' + (star ? '' : ' none'), style: star ? `--tone:${star.tone}` : null },
      h('strong', { class: list.length > 99 ? 'long' : null }, String(list.length)),
      star && can(star),
      h('p', {}, `${drinks(list)} v\u00a0${MONTHS_IN[month.m]}`),
      ranking.length > 1 && ranking[0][1] > ranking[1][1] && h('p', { class: 'star' }, 'Nejvíc ', h('b', {}, star.name), ` ${ranking[0][1]}×`),
    );

    if (!list.length) {
      return [hero, h('p', { class: 'empty' }, monthKey(month.y, month.m) > todayKey().slice(0, 7)
        ? 'Tenhle měsíc teprve přijde.'
        : entries.length ? 'V tomhle měsíci nic zapsaného není.' : Words.say('První {monster} zapíšeš zeleným pluskem dole.', talk()))];
    }

    const priced = list.filter(e => e.price !== null);
    const noPrice = list.length - priced.length;
    const total = sum(priced);
    const days = new Set(list.map(e => e.date)).size;
    const daysTotal = isNow ? new Date().getDate() : new Date(month.y, month.m + 1, 0).getDate();
    const hasHistory = entries[0].date < monthKey(month.y, month.m) + '-01';
    const diff = list.length - inMonth(prevMonth).length;

    const average = () => [`průměrně ${money(round2(total / priced.length))} za kus`, noPrice ? `${noPrice}×\u00a0cena\u00a0chybí` : null].filter(Boolean).join(', ');
    const rows = [
      !priced.length && ['Utraceno', 'bez cen', 'u žádného není cena'],
      [Words.say('Dny s\u00a0{monsterem}', kindOf(list)), `${days} z ${daysTotal}`, null],
      hasHistory && [`Oproti ${MONTHS_IN[prevMonth.m]}`,
        diff === 0 ? 'stejně' : `${diff > 0 ? '+' : '−'}${Math.abs(diff)}`, isNow ? 'měsíc ještě neskončil' : null],
    ].filter(Boolean);

    return [
      hero,
      h('dl', { class: 'facts' },
        priced.length > 0 && h('div', { class: 'spent' }, h('dt', {}, 'Utraceno', eyeSign()),
          h('dd', {}, veiled('span', [0, 1, 2, 3].map(i => h('i', { style: `--i:${i}` })), money(total)), veiled('small', 'Klepni a\u00a0ukáže se', average())), eye()),
        rows.map(([label, value, note]) => h('div', {}, h('dt', {}, label), h('dd', {}, h('span', {}, value), note && h('small', {}, note))))),
      duelOf(isNow, list, ranking),
    ].filter(Boolean);
  }

  // Přetahovaná značek, když se v měsíci pilo obojí. Jeden dílek = jeden kus, z každé strany stojí ta nejpitější.
  function duelOf(isNow, list, ranking) {
    const bulls = list.filter(isBull).length, claws = list.length - bulls, by = Math.abs(claws - bulls);
    if (!bulls || !claws) return null;
    const best = brand => flavor(ranking.find(([id]) => flavor(id).brand === brand)[0]);
    const who = claws > bulls ? 'Monster' : 'Red\u00a0Bull', lead = `o\u00a0${by} ${plural(by, 'kus', 'kusy', 'kusů')}`;
    const say = !by ? (isNow ? 'Zatím je to nerozhodně.' : 'Skončilo to remízou.') : isNow ? `${who} vede ${lead}.` : `Vyhrál ${who} ${lead}.`;
    return h('section', { class: 'duel', 'aria-label': 'Monster proti Red Bullu' },
      can(best('monster')),
      h('p', {}, h('b', {}, String(claws)), ' Monster'),
      h('p', {}, 'Red\u00a0Bull ', h('b', {}, String(bulls))),
      list.length <= 24
        ? h('span', { class: 'segments', 'aria-hidden': 'true' }, list.map((_, i) => h('i', { class: i < claws ? 'on' : 'on bull' })))
        : h('span', { class: 'segments whole', 'aria-hidden': 'true', style: `--part:${claws / list.length}` }),
      h('small', {}, say),
      can(best('redbull')),
    );
  }

  // Žebříček příchutí měsíce. Jeden dílek = jeden kus jako v grafu roku, nejpitější má plnou řadu.
  function lineupOf(month, list, ranking) {
    const top = ranking.length ? ranking[0][1] : 1;
    return [
      h('header', {}, h('h2', {}, `Co se pilo v ${MONTHS_IN[month.m]}`), h('span', {}, `${ranking.length} ${plural(ranking.length, 'příchuť', 'příchutě', 'příchutí')}`)),
      h('ul', {}, ranking.map(([id, n]) => {
        const f = flavor(id);
        return h('li', {}, h('button', { type: 'button', class: 'sip', style: `--tone:${f.tone}`, onclick: e => openTaste(id, e.currentTarget.querySelector('img'), month) },
          can(f),
          h('b', {}, f.name),
          h('strong', {}, `${n}×`),
          // hodně kusů by udělalo moc tenké dílky, pak je z nich jeden pruh
          top <= 24 ? segments(n, top) : h('span', { class: 'segments whole', 'aria-hidden': 'true', style: `--part:${n / top}` }),
          h('small', {}, whenDrunk(id, list)),
        ));
      })),
    ];
  }

  // Kdy se příchuť v měsíci pila: úplně poprvé, vyjmenované dny, nebo při víc dnech jen ten poslední
  function whenDrunk(id, list) {
    const days = [...new Set(list.filter(e => e.flavorId === id).map(e => e.date))];
    if (entries.find(e => e.flavorId === id).date === days[0]) return [h('em', {}, 'Poprvé'), ` ${fmtDate.format(dateOf(days[0]))}`];
    return days.length > 3 ? `Naposledy ${fmtDate.format(dateOf(days[days.length - 1]))}` : listDays(days);
  }
  // „4., 6. a 26. prosince“
  function listDays(days) {
    const last = fmtDate.format(dateOf(days[days.length - 1])), before = days.slice(0, -1).map(d => `${Number(d.slice(8))}.`);
    return before.length ? `${before.join(', ')} a\u00a0${last}` : last;
  }


  function yearOf(month) {
    const { y } = month;
    const months = MONTHS.map((name, m) => { const list = inMonth({ y, m }); return { m, name, list, n: list.length, bulls: list.filter(isBull).length, spent: sum(list) }; });
    const max = Math.max(...months.map(x => x.n), 1);
    const all = months.flatMap(x => x.list), n = all.length, bulls = all.filter(isBull).length, both = bulls > 0 && bulls < n;
    const spent = round2(months.reduce((s, x) => s + x.spent, 0));
    // Jeden dílek sloupce = jeden kus. Když by dílky byly moc tenké, sloupec je plný. Red Bully jsou nahoře modře.
    const step = Math.min(10, 96 / max);

    return [
      h('div', { class: 'year-head' },
        h('h2', {}, `Rok ${y}`),
        h('p', {}, `${n} ${drinks(all)}`, spent > 0 && h('span', { class: 'also' }, `, ${money(spent)}`)),
        both && h('p', { class: 'legend' }, h('span', {}, h('i'), `Monster ${n - bulls}×`), h('span', {}, h('i', { class: 'bull' }), `Red\u00a0Bull ${bulls}×`))),
      h('div', { class: 'bars' + (step < 4 ? ' solid' : '') + (both ? ' both' : ''), style: `--step:${step.toFixed(2)}px` }, months.map(x => {
        const say = `${capital(x.name)}: ${x.n} ${drinks(x.list)}${x.bulls && x.bulls < x.n ? ` (Monster ${x.n - x.bulls}×, Red Bull ${x.bulls}×)` : ''}`, cost = x.spent ? `, ${money(x.spent)}` : '';
        return h('button', {
          type: 'button',
          class: x.m === month.m ? 'on' : null,
          'aria-pressed': String(x.m === month.m),
          'aria-label': say + (sums ? cost : ''),
          'data-say': say,
          'data-spent': cost,
          onclick: () => { go({ y, m: x.m }, { softly: onPhone.matches }); $('year').querySelectorAll('.bars button')[x.m].focus({ preventScroll: true }); },
        },
          h('span', { class: 'plot' }, x.n > 0 && [h('span', { class: 'val' }, String(x.n)), x.bulls > 0 && h('span', { class: 'bar bull', style: `--n:${x.bulls}` }), x.n > x.bulls && h('span', { class: 'bar', style: `--n:${x.n - x.bulls}` })]),
          h('span', { class: 'lab' }, MONTHS_SHORT[x.m]),
          x.n > 0 && h('span', { class: 'tip' }, h('b', {}, `${x.n} ${drinks(x.list)}`), h('span', { class: x.spent ? 'also' : null }, x.spent ? money(x.spent) : 'bez ceny')),
        );
      })),
    ];
  }

  // ---------- Postup ----------

  let prog = null;
  // Do sbírky patří příchutě z lednice. Co si člověk skryje, protože to u nás není, mu ve sbírce nechybí.
  // Zahraniční do ní nepatří, ty mají vlastní polici.
  const collectable = f => !f.custom && !f.from && (!f.hidden || entries.some(e => e.flavorId === f.id));
  const plus = n => `+${n}\u00a0XP`;

  const SIGNS = {
    can: 'M9 3h6l1.500 3v13L15 21H9l-1.500-2V6z', cans: 'M4 6h5l1 2v11l-1 2H4l-1-2V8zM15 3h5l1 2v11l-1 2h-5l-1-2V5z',
    star: 'M12 3l2.700 5.800 6.300.8-4.600 4.300 1.200 6.300L12 17.100 6.400 20.200l1.200-6.300L3 9.600l6.300-.8z', check: 'M4.500 12.500l5 5 10-11',
    drop: 'M12 3c4 5 6 7.800 6 11a6 6 0 0 1-12 0c0-3.200 2-6 6-11z', moon: 'M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z',
    sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400',
    heart: 'M12 20C5 15 3 11.500 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500c0 3-2 6.500-9 11.500z', cross: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
    percent: 'M18.500 5.500l-13 13M7.500 5a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM16.500 14a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z',
    coin: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM10 8v8M14.500 8L10 12.200 14.500 16', plus: 'M12 4v16M4 12h16', scale: 'M12 4v16M8 20h8M4 7h16M6 7l-3 7h6zM18 7l-3 7h6z',
    box: 'M12 3l8 4v10l-8 4-8-4V7zM4 7l8 4 8-4M12 11v10', car: 'M3.500 17v-4l2.500-6h12l2.500 6v4zM4 13h16M7 17v2.500M17 17v2.500', cup: 'M5 9.500h11V15a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 11h1.500a2.500 2.500 0 0 1 0 5H16M8.500 3.500v3M12.500 3.500v3',
    leaf: 'M5 19C5 9 11 5 20 4c0 9-4 15-12 15-1.500 0-3 0-3 0zM5 19l8-8', flag: 'M6 21V4h12l-3 4 3 4H6', bar: 'M6 3.500h12v17H6zM6 9.200h12M6 14.800h12M12 3.500v17', gem: 'M7 4.500h10l4 5L12 20 3 9.500zM3 9.500h18M9 9.500L12 20l3-10.500',
    wings: 'M12 9v8M12 11C10.500 6.500 7 4.500 2.500 5c.300 3.200 1.500 5 3.500 5.800-.900.300-1.700.400-2.500.300.700 2.400 2.500 3.600 4.800 3.600-.500.500-1 .800-1.700 1 1.900 1 3.900.700 5.400-.700M12 11c1.500-4.500 5-6.500 9.500-6-.300 3.200-1.500 5-3.500 5.800.900.300 1.700.400 2.500.300-.700 2.400-2.500 3.600-4.800 3.600.500.500 1 .800 1.700 1-1.900 1-3.900.700-5.400-.700',
    swap: 'M4 8.500h15M15 4.500l4 4-4 4M20 15.500H5M9 11.500l-4 4 4 4', feather: 'M4 20l5-5M19.500 4.500c-6-1-12 3-12 9.500v2.500H10c6.500 0 10.500-6 9.500-12zM9 15l7-7M12.500 11.500V8M11 13h4',
    brush: 'M19.500 4.500L11 13M19.500 4.500c-4 0-8 3.500-10.500 7l3.500 3.500c3.500-2.500 7-6.500 7-10.500zM9 12c-2.500 0-3.500 1.500-3.700 3.500-.100 1.500-.800 2.700-2 3.300 3.500 1.200 8.200.700 9.200-3.800',
    broken: 'M12 20C5 15 3 11.500 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500c0 3-2 6.500-9 11.500zM12 7l-2.500 3.500 4 2-2 3.500', home: 'M3.500 11.500L12 4l8.500 7.500M6 9.800V20h12V9.800M10 20v-5.500h4V20',
    case: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16', globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c4 5 4 13 0 18M12 3c-4 5-4 13 0 18',
  };
  const svg = code => { const t = document.createElement('template'); t.innerHTML = code; return t.content.firstChild; };

  // Víčko: splněné je kovové, u nesplněného obruč ukazuje, kolik zbývá.
  const lid = b => h('span', { class: 'lid' + (b.done ? ' done' : '') + (b.secret ? ' secret' : ''), style: `--c:${b.tone};--part:${Math.round(b.have / b.goal * 100)}` },
    SIGNS[b.sign] ? svg(`<svg viewBox="0 0 24 24"><path d="${SIGNS[b.sign]}"/></svg>`) : h('b', { class: b.sign.length > 2 ? 'long' : null }, b.sign));

  // Plechovka, která se plní podle toho, kolik chybí do dalšího levelu.
  let tanks = 0;
  function tank(part) {
    const id = `tank-${++tanks}`, shape = 'M20 4H80C83 4 83 9 81 11 84 22 96 24 96 38V224C96 236 84 238 80 246H20C16 238 4 236 4 224V38C4 24 16 22 19 11 17 9 17 4 20 4Z';
    return svg(`<svg class="tank" viewBox="0 0 100 250" aria-hidden="true"><defs><clipPath id="${id}"><path d="${shape}"/></clipPath></defs>
      <path class="glass" d="${shape}"/><g clip-path="url(#${id})"><g style="transform:translateY(${Math.round(240 - 212 * part)}px)"><path class="wave back" d="M-100 4q25-9 50 0t50 0 50 0 50 0 50 0V260H-100Z"/><path class="wave" d="M-100 4q25 9 50 0t50 0 50 0 50 0 50 0V260H-100Z"/></g><path class="shine" d="M14 40V220"/></g><path class="rim" d="${shape}"/><path class="rim" d="M19 11H81"/></svg>`);
  }

  const segments = (have, goal) => h('span', { class: 'segments', 'aria-hidden': 'true' }, Array.from({ length: goal }, (_, i) => h('i', { class: i < have ? 'on' : null })));
  const wanted = c => `${c.have} z\u00a0${c.goal}${c.unit ? ` ${c.unit}` : ''}`;

  const progressOf = list => Progress.of(list, allFlavors().map(f => ({ id: f.id, group: f.group, brand: f.brand, official: collectable(f), from: f.from })), todayKey(), talk());
  // Víčka za Red Bully jsou vidět, jen když je zapnutý. Získaná zůstávají vždycky.
  const shownBadges = () => prog.badges.filter(b => b.brand !== 'redbull' || b.done || bullsOn());

  let progressDrawn = null;
  function renderProgress() {
    prog = progressOf(entries);
    $('tab-progress').setAttribute('aria-label', `Postup, level ${prog.level}`);
    if (pageNow() === 'progress') drawProgress();
  }
  // Stránka Postup. Když zrovna není vidět, nakreslí se až ve volné chvíli (finishLater).
  function drawProgress() {
    if (!prog || progressDrawn === prog) return;
    progressDrawn = prog;
    const part = prog.into / prog.need;

    const now = new Date(), days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate();
    const badges = shownBadges(), known = badges.filter(b => !b.secret), done = known.filter(b => b.done).length;
    const found = badges.filter(b => b.secret && b.done), hidden = badges.filter(b => b.secret && !b.done);
    const pieces = allFlavors().filter(collectable), flavors = pieces.filter(f => f.brand !== 'redbull'), on = bullsOn();
    // vypnutý Red Bull ukáže už jen ty ochutnané
    const bulls = pieces.filter(f => f.brand === 'redbull' && (on || prog.byFlavor.has(f.id)));
    const piece = f => {
      const have = prog.byFlavor.get(f.id);
      return h('button', { type: 'button', class: have ? 'have' : null, style: `--tone:${f.tone}`, 'aria-label': `${f.name}: ${have ? `${have.n}×` : 'zatím neochutnaná'}`, onclick: e => openTaste(f.id, e.currentTarget.querySelector('img')) }, can(f));
    };
    const abroad = allFlavors().filter(f => f.from), tasted = abroad.filter(f => prog.byFlavor.has(f.id));
    $('progress').replaceChildren(h('div', { class: 'col' },
      h('section', { class: 'level' },
        tank(part),
        h('div', {},
          h('h1', {}, `Level ${prog.level}`),
          h('p', { class: 'title' }, prog.name),
          h('p', {}, `${prog.into} z\u00a0${prog.need}\u00a0XP`),
          h('p', {}, `Další: ${Progress.nameOf(prog.level + 1)}`))),

      h('section', { class: 'challenges' },
        h('header', {}, h('h2', {}, `Výzvy na ${MONTHS[now.getMonth()]}`), h('span', {}, days ? `ještě ${days} ${plural(days, 'den', 'dny', 'dní')}` : 'poslední den')),
        h('ul', {}, prog.challenges.map(c => h('li', { class: c.done ? 'done' : null },
          h('div', {}, h('b', {}, c.title), h('span', { class: 'xp' }, c.done ? 'Splněno' : plus(c.xp))),
          h('p', {}, c.text),
          h('div', { class: 'state' }, segments(c.have, c.goal), h('small', {}, wanted(c)))))))),

      h('div', { class: 'col' }, h('section', { class: 'album' },
        h('header', {}, h('h2', {}, bulls.length ? 'Sbírka Monsterů' : 'Sbírka příchutí'), h('span', {}, `${prog.collected} z\u00a0${prog.total}`)),
        h('div', { class: 'album-shelf' }, flavors.map(piece))),

      bulls.length > 0 && h('section', { class: 'album' },
        h('header', {}, h('h2', {}, 'Sbírka Red\u00a0Bullů'), h('span', {}, on ? `${prog.bulls.collected} z\u00a0${prog.bulls.total}` : `${bulls.length} ${plural(bulls.length, 'příchuť', 'příchutě', 'příchutí')}`)),
        h('div', { class: 'album-shelf' }, bulls.map(piece))),

      // o zahraničních se tu neví, dokud první nedorazí
      tasted.length > 0 && h('section', { class: 'album' },
        h('header', {}, h('h2', {}, 'Dovezeno ze světa'), h('span', {}, `${tasted.length} z\u00a0${abroad.length}`)),
        h('div', { class: 'album-shelf' }, tasted.map(piece))),

      h('section', { class: 'badges' },
        h('header', {}, h('h2', {}, 'Víčka'), h('span', {}, `${done} z\u00a0${known.length}${found.length ? ` a\u00a0${found.length} ${plural(found.length, 'tajné', 'tajná', 'tajných')}` : ''}`)),
        h('ul', {}, [...found, ...known.sort((a, b) => b.done - a.done || b.have / b.goal - a.have / a.goal)].map(b => h('li', {}, h('button', { type: 'button', class: b.done ? 'done' : null, onclick: e => openBadge(b, e.currentTarget.querySelector('.lid')) }, lid(b), h('span', {}, b.name), h('small', {}, b.done ? plus(b.xp) : wanted(b))))),
          hidden.length > 0 && h('li', {}, h('button', { type: 'button', onclick: e => openSecrets(hidden, e.currentTarget.querySelector('.lid')) }, lid(MYSTERY), h('span', {}, 'Tajná víčka'), h('small', {}, `zbývá ${hidden.length}`))))),

      h('details', { class: 'rules' }, h('summary', {}, 'Za co jsou XP'),
        h('dl', {}, [
          [Words.say('Zapsaný {monster}', talk()), `${plus(Progress.XP.entry)}, nejvýš za ${Progress.XP.perDay} denně`],
          ['První ochutnání příchutě', plus(Progress.XP.taste)],
          ['Zapsaná cena', plus(Progress.XP.price)],
          ['Každý celý týden pauzy', plus(Progress.XP.dryWeek)],
          ['Splněná výzva', plus(Progress.CHALLENGE_XP)],
          ['Víčko', 'podle obtížnosti'],
        ].map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, b)))))),
    );
  }

  // ---------- Karta nad stránkou ----------

  // Plechovky a víčka do karty přiletí z místa, na které se kleplo, a při zavření se tam vrátí. pic() = obrázek v kartě,
  // home() = jeho místo na stránce. Jsou to funkce, protože karta i stránka se mezitím můžou překreslit.
  let flown = [], carrier = null, ground = 0, homing = 0; // ground = kde má karta spodní okraj, když stojí
  // co je zrovna v kartě, není na stránce
  function borrow(card, list) {
    landed();
    if (isCalm() || !onPhone.matches) return;
    flown = list.map(x => ({ ...x, from: x.home() })).filter(x => x.from?.offsetHeight);
    carrier = card;
    flown.forEach(({ from }) => from.classList.add('flown'));
  }
  function takeOff(card, list) {
    borrow(card, list);
    // karta je teď ještě celá pod displejem a zrovna vyráží (viz @keyframes card)
    ground = card.getBoundingClientRect().bottom - sunk(card);
    const starts = flown.map(x => spot(x.from));
    flown.forEach(({ pic }, i) => inAir(pic(), img => fly(img, starts[i], 26 + i * 12, 5)));
  }
  const sunk = card => card.offsetHeight + 150; // o kolik sjede celá, viz closeDialog
  // Letící obrázek je nad vším v kartě a neodráží se na polici.
  function inAir(img, go) {
    img.classList.add('air');
    go(img).finished.then(() => img.classList.remove('air'), () => {});
  }
  function landed() {
    clearTimeout(homing);
    flown.forEach(({ from }) => from.classList.remove('flown'));
    flown = [];
    carrier = null;
  }
  document.querySelectorAll('.card').forEach(card => {
    // Cesta zpátky. Karta mezitím sjíždí pod displej, takže se cíl počítá od místa, kde skončí. Těsně před koncem se obrázek
    // prolne do toho na stránce, ať jeho záře nezmizí naráz.
    card.addEventListener('leave', () => {
      if (carrier !== card || card.matches('.handing')) return;
      const sink = ground + sunk(card) - card.getBoundingClientRect().bottom; // o kolik karta ještě sjede
      flown.forEach(({ pic, home }) => {
        const img = pic(), to = home();
        if (!img || !to?.offsetHeight) return;
        const end = spot(to), now = img.getBoundingClientRect();
        img.getAnimations().forEach(a => a.cancel());
        const { left, width, height, bottom } = img.getBoundingClientRect();
        img.classList.add('air');
        img.animate([{ transform: placed({ left, width, height, bottom }, now) }, { transform: placed({ left, width, height, bottom: bottom + sink }, end) }], { duration: 300, easing: GLIDE, fill: 'forwards' });
        img.animate([{}, { opacity: 0 }], { duration: 130, delay: 170, fill: 'forwards' });
      });
      homing = setTimeout(landed, 160);
    });
    card.addEventListener('close', () => { if (!card.open && carrier === card) landed(); });
  });

  // Jedna karta pro plechovku, víčko i zálohu. pic = obrázek, from = odkud přiletí, facts = dlaždice [popisek, hodnota],
  // go = [popisek, akce] zeleného tlačítka.
  const infoFizz = Fizz($('info-fizz'), isCalm);
  function showInfo(title, { pic = null, body = [], facts = [], go = null, tone = '#8b979d', from = null }) {
    const card = $('info-dialog');
    card.style.setProperty('--tone', tone);
    card.querySelector('.card-in').classList.toggle('plain', !pic);
    $('info-title').textContent = title;
    $('info-body').replaceChildren(...[
      pic && h('div', { class: 'info-pic' + (pic.matches('.lid') ? ' round' : ''), 'aria-hidden': 'true' }, pic),
      h('div', { class: 'info-main' }, body),
      facts.length > 0 && h('dl', { class: 'info-facts' }, facts.map(([label, value]) => h('div', {}, h('dt', {}, label), h('dd', {}, value)))),
    ].filter(Boolean));
    $('info-foot').hidden = !go;
    if (go) [$('info-add').textContent, $('info-add').onclick] = go;
    showDialog('info-dialog');
    infoFizz.stop();
    infoFizz.tint(tone);
    infoFizz.start();
    takeOff(card, [{ pic: () => pic, home: () => from }]);
  }
  $('info-dialog').addEventListener('close', () => { if (!$('info-dialog').open) infoFizz.stop(); });
  addEventListener('resize', () => { infoFizz.resize(); dayFizz.resize(); landed(); });

  // Zapsat: plechovka z karty přeletí rovnou do karty v lednici
  function handOver(id) {
    const card = $('info-dialog'), from = onPhone.matches && !isCalm() ? card.querySelector('.info-pic > *').getBoundingClientRect() : null;
    card.classList.add('handing');
    card.close();
    openAdd({ flavorId: id, from });
  }

  const xp = n => h('span', { class: 'xp' }, plus(n));
  const aboutTaste = f => [f.taste, !f.custom && !f.missing && `${f.mg}\u00a0mg kofeinu`].filter(Boolean).join(', ');
  // letošní den bez roku, starší s ním
  const ofYear = y => String(y) !== todayKey().slice(0, 4) && h('small', {}, ` ${y}`);
  const dayAndYear = key => [fmtDate.format(dateOf(key)).replace(' ', '\u00a0'), ofYear(key.slice(0, 4))];

  // Měsíc v malém: kolikrát se v něm příchuť pila a které dny
  function smallMonth(id, { y, m }) {
    const mine = inMonth({ y, m }).filter(e => e.flavorId === id), days = [...new Set(mine.map(e => e.date))], today = todayKey();
    return [
      h('p', { class: 'info-when' }, h('span', {}, `V\u00a0${MONTHS_IN[m]}`, ofYear(y)), h('b', {}, `${mine.length}×`)),
      h('div', { class: 'info-days', role: 'img', 'aria-label': listDays(days), style: `--first:${(new Date(y, m, 1).getDay() + 6) % 7 + 1}` }, Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => {
        const key = `${monthKey(y, m)}-${pad(i + 1)}`, n = days.indexOf(key);
        return h('i', { class: [n >= 0 ? 'on' : key > today && 'off', key === today && 'now'].filter(Boolean).join(' ') || null, 'data-day': n >= 0 && i + 1, style: n > 0 && `--wait:${Math.round(n * Math.min(50, 400 / days.length))}ms` }, String(i + 1));
      })),
    ];
  }

  // month = měsíc, ze kterého se na plechovku kleplo. Ze sbírky je to ten, kdy se pila naposledy.
  function openTaste(id, from, month = null) {
    const f = flavor(id), have = prog.byFlavor.get(id), about = aboutTaste(f);
    const top = [about && h('p', {}, about), f.from && h('p', { class: 'info-from' }, svg(`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SIGNS.globe}"/></svg>`), h('span', {}, f.from))];
    const go = f.missing ? null : ['Zapsat', () => handOver(id)];
    if (!have) {
      showInfo(f.name, { pic: can(f, { class: 'untasted' }), from, body: [...top, h('p', { class: 'info-say' }, 'Tuhle ve sbírce ještě nemáš.')], facts: [['Za první ochutnání', xp(Progress.XP.taste)]], go });
      return;
    }
    const prices = entries.filter(e => e.flavorId === id && e.price !== null).map(e => e.price), more = have.n > 1;
    const price = prices.length > 0 && [prices.length > 1 ? 'Průměrná cena' : 'Cena', money(round2(prices.reduce((a, b) => a + b, 0) / prices.length))], first = ['Poprvé', dayAndYear(have.first)];
    showInfo(f.name, {
      pic: can(f), from, tone: f.tone, go, body: [...top, ...smallMonth(id, month || monthOf(have.last))],
      facts: (more ? [['Celkem', `${have.n}×`], price, first, ['Naposledy', dayAndYear(have.last)]] : [first, price]).filter(Boolean),
    });
  }
  function openBadge(b, from) {
    const part = b.goal > 14 ? 10 / b.goal : 1;
    showInfo(b.name, {
      pic: lid(b), from, tone: b.done ? b.tone : undefined,
      body: [h('p', {}, b.text), !b.done && segments(Math.floor(b.have * part), Math.round(b.goal * part))],
      facts: b.done ? [[b.secret ? 'Tajné víčko' : 'Hotovo', xp(b.xp)]] : [['Zatím', wanted(b)], ['Odměna', xp(b.xp)]],
    });
  }

  // Tajná víčka se neprozradí, jen napoví. Při každém otevření je nápověda k jinému.
  const MYSTERY = { secret: true, sign: '?', tone: '#8b979d', have: 0, goal: 1 };
  let hint = 0;
  function openSecrets(hidden, from) {
    const b = hidden[hint++ % hidden.length];
    showInfo('Tajná víčka', {
      pic: lid(MYSTERY), from,
      body: [h('p', {}, `${plural(hidden.length, 'Zbývá', 'Zbývají', 'Zbývá')} ${hidden.length}. Každé se odemkne samo, až na něj narazíš.`)],
      facts: [['Nápověda', h('span', { class: 'hint' }, b.hint)]],
    });
  }

  // Odměny, které už člověk viděl. Nové se oslaví jednou, při prvním spuštění se jen potichu zapamatují.
  const SEEN_KEY = 'monster-zapisnik-odmeny';
  let seen = null;
  try { seen = JSON.parse(recall(SEEN_KEY)); } catch { /* začne se znovu */ }
  function takeRewards() {
    const had = seen;
    seen = { level: prog.level, ids: [...prog.badges.filter(b => b.done).map(b => b.id), ...prog.doneChallenges] };
    remember(SEEN_KEY, JSON.stringify(seen));
    if (!Array.isArray(had?.ids)) return null;
    const badges = prog.badges.filter(b => b.done && !had.ids.includes(b.id)).sort((a, b) => Boolean(b.secret) - Boolean(a.secret));
    const challenges = prog.challenges.filter(c => c.done && !had.ids.includes(c.key));
    const level = prog.level > had.level;
    return badges.length || challenges.length || level ? { badges, challenges, level } : null;
  }

  const rewardFizz = Fizz($('reward-fizz'), isCalm);
  let afterReward = null;
  function showReward({ badges, challenges, level }, then = null) {
    afterReward = then;
    $('reward-show').replaceChildren(...(level ? [h('div', { class: 'reward-tank' }, tank(prog.into / prog.need), h('b', {}, String(prog.level)))] : []),
      ...(badges.length ? [h('div', { class: 'reward-lids' }, badges.slice(0, 3).map(lid))] : []),
      ...(!level && !badges.length ? [h('div', { class: 'reward-lids' }, lid({ done: true, tone: '#a5dc1e', sign: 'check', have: 1, goal: 1 }))] : []));
    const secrets = badges.filter(b => b.secret).length;
    $('reward-title').textContent = secrets ? plural(secrets, 'Tajné víčko!', 'Tajná víčka!', 'Tajná víčka!') : level ? `Level ${prog.level}: ${prog.name}` : badges.length ? plural(badges.length, 'Nové víčko', 'Nová víčka', 'Nová víčka') : plural(challenges.length, 'Splněná výzva', 'Splněné výzvy', 'Splněné výzvy');
    $('reward-list').replaceChildren(...[...badges.map(b => [b.secret ? 'Tajné víčko' : 'Víčko', b.name, b.xp]), ...(secrets && level ? [[`Level ${prog.level}`, prog.name]] : []), ...challenges.map(c => ['Výzva', c.title, c.xp])].map(([kind, name, xp]) => h('li', {}, h('small', {}, kind), h('b', {}, name), xp && h('span', { class: 'xp' }, plus(xp)))));
    showDialog('reward-dialog');
    rewardFizz.tint(badges[0]?.tone || '#a5dc1e');
    rewardFizz.start();
    setTimeout(() => { const box = $('reward-show').getBoundingClientRect(); rewardFizz.spray(box.left + box.width / 2, box.top + box.height * .4); }, 420);
  }
  $('reward-dialog').addEventListener('close', () => { rewardFizz.stop(); const then = afterReward; afterReward = null; then?.(); });
  // Něco se splní i samo, třeba pauza. To se oslaví při otevření appky.
  function greetRewards() {
    if (openDialogs().length) return;
    const got = takeRewards();
    if (got) showReward(got);
  }

  // Stránky ve spodní liště. Kalendář je základ, z ostatních na něj vrátí tlačítko nebo gesto zpět.
  const NEWS_KEY = 'monster-zapisnik-postup';
  const PAGES = ['home', 'progress', 'stats', 'settings'];
  const pageNow = () => document.body.dataset.page;
  // Postup je dlouhý. Nejdřív se postaví jen to, co je na displeji, ať je hned vidět, a zbytek dole po dojezdu.
  let unfolding = 0;
  function arriveProgress(fresh) {
    clearTimeout(unfolding);
    $('progress').classList.toggle('arriving', fresh && !isCalm());
    unfolding = setTimeout(() => $('progress').classList.remove('arriving'), 420);
  }
  // Zvýraznění se přelije jako kapka: přední okraj vyrazí, zadní ho dohání a po dojezdu se kapka o kousek
  // zmáčkne. Okraje jezdí každý zvlášť a nikdy nepřestřelí cíl, takže z lišty nemůže vyletět.
  // from a to = okraje { l, r }, from.n = šířka v klidu. Vrací kroky { l, r, n, thin } (thin = zúžení na výšku) a délku.
  function pourSteps(from, to) {
    const wide = to.r - to.l, way = (to.l + to.r - from.l - from.r) / 2;
    const far = Math.min(5, Math.abs(way) / wide), run = .8, pull = .2 + far * .06, lag = run * pull / (pull + 1.8 * far);
    const ease = t => { const u = 1 - (1 - Math.min(1, Math.max(0, t))) ** 1.7; return u * u * (3 - 2 * u); };
    const mix = (a, b, t) => a + (b - a) * t, steps = [];
    for (let i = 0; i <= 30; i++) {
      const t = i / 30, head = ease(t / (run - lag)), tail = ease((t - lag) / (run - lag));
      const squash = t > run - .12 ? Math.sin((t - run + .12) / (1.12 - run) * Math.PI) * wide * .07 : 0;
      const l = mix(from.l, to.l, way > 0 ? tail : head) + (way > 0 ? squash : 0);
      const r = mix(from.r, to.r, way > 0 ? head : tail) - (way > 0 ? 0 : squash);
      const n = mix(from.n, wide, ease(t / run));
      steps.push({ l, r, n, thin: Math.max(.84, 1 - ((r - l) / n - 1) * .3) });
    }
    return { steps, time: 420 + far * 30 };
  }

  // Bublinka ve spodní liště je sklíčko s kulatými konci v každé šířce: levý konec dělá okénko pill, pravý okénko end
  // v něm. Uvnitř (lens) je obarvená kopie všech záložek, která jede proti nim, takže stojí na místě a zabarví se jen
  // to, kam bublinka zrovna sahá. Hýbe se jen s transform a opacity.
  const dock = $('tab-home').parentElement;
  const lens = h('i', { class: 'dock-lens', id: 'dock-lens' }, PAGES.map(p => $(`tab-${p}`).firstElementChild.cloneNode(true)));
  const lights = [0, 1].map(() => h('i', { class: 'dock-lit' }));
  const pillEnd = h('i', { class: 'dock-end', id: 'dock-end' }, lights[0], lens), shade = h('i', { class: 'dock-shade', 'aria-hidden': 'true' });
  const pill = h('i', { class: 'dock-pill', id: 'dock-pill', 'aria-hidden': 'true' }, pillEnd, lights[1]);
  dock.append(shade, pill);
  const clamp = (x, min, max) => Math.min(max, Math.max(min, x)), blend = (a, b, t) => a + (b - a) * t;
  const slotWide = () => (parseFloat(getComputedStyle(pill).width) || 0) / PAGES.length;
  const slotAt = (x, wide) => clamp(Math.floor(x / wide), 0, PAGES.length - 1);

  // Podoba bublinky: okraje l a r, výška thin, zvětšení obsahu zoom a nadzvednutí lift (0 leží, 1 drží ji prst),
  // wide je šířka jedné záložky. Vrací styly všech částí, stejné pro animaci i pro tažení prstem.
  function dockLook({ l, r, thin, zoom, lift }, wide) {
    const full = wide * PAGES.length, n = x => x.toFixed(4), opacity = n(clamp(lift, 0, 1));
    return [
      [pill, { transform: `translateX(${n(l)}px) scale(${n(thin)})` }],
      [pillEnd, { transform: `translateX(${n((r - l) / thin - full)}px)` }],
      [lens, { transform: `translateX(${n(full + ((l + r) / 2 * (1 - zoom) - r) / thin)}px) scale(${n(zoom / thin)})` }],
      [shade, { transform: `translateX(${n(l)}px) scale(${n((r - l) / wide)}, ${n(thin)})`, opacity }],
      ...lights.map(el => [el, { opacity }]),
    ];
  }
  const lying = (i, wide) => ({ l: i * wide, r: (i + 1) * wide, thin: 1, zoom: 1, lift: 0 });
  const middle = s => (s.l + s.r) / 2;

  let slot = -1; // záložka, na které bublinka leží nebo kam zrovna teče
  const putSlot = i => { slot = i; pill.style.setProperty('--slot', i); };
  let flow = null; // pohyb, který právě běží: { steps, time, moves }
  const stopFlow = () => { flow?.moves.forEach(m => m.cancel()); flow = null; };
  // Kde je bublinka právě teď, i uprostřed pohybu, a jak rychle jede (v bodech za sekundu)
  function dockNow(at, wide) {
    if (!flow) return { ...lying(at, wide), speed: 0 };
    const k = clamp((flow.moves[0].currentTime || 0) / flow.time, 0, 1) * (flow.steps.length - 1), a = flow.steps[Math.floor(k)], b = flow.steps[Math.ceil(k)];
    return { ...Object.fromEntries(Object.keys(a).map(x => [x, blend(a[x], b[x], k % 1)])), speed: (middle(b) - middle(a)) * (flow.steps.length - 1) / flow.time * 1000 };
  }
  function startFlow(steps, time, wide) {
    stopFlow();
    const looks = steps.map(s => dockLook(s, wide));
    const moves = looks[0].map(([el], i) => el.animate(looks.map(l => l[i][1]), { duration: time }));
    const mine = flow = { steps, time, moves };
    moves[0].onfinish = () => { if (flow === mine) flow = null; };
  }
  // Ikona se pod bublinkou krátce ozve: kalendář nadskočí, pohár se zakývá, sloupce vyrostou a ozubené kolo se pootočí
  // (o šestinu otáčky, takže na konci vypadá stejně jako na začátku).
  const WAKE = {
    home: ['scale(1)', 'scale(.9)', 'scale(1.12)', 'scale(1)'],
    progress: ['rotate(0deg)', 'rotate(-11deg) scale(1.06)', 'rotate(8deg) scale(1.08)', 'rotate(0deg)'],
    stats: ['scale(1, 1)', 'scale(1, .6)', 'scale(1, 1.13)', 'scale(1, 1)'],
    settings: ['rotate(0deg)', 'rotate(24deg) scale(1.03)', 'rotate(66deg) scale(1.05)', 'rotate(60deg)'],
  };
  function wakeIcon(i, delay) {
    const icon = lens.children[i].firstElementChild;
    icon.getAnimations().forEach(a => a.cancel());
    icon.animate(WAKE[PAGES[i]].map(transform => ({ transform, easing: 'ease-in-out' })), { duration: 440, delay });
  }

  // Klepnutí: bublinka se na novou záložku přelije.
  function pourPill(to) {
    const was = slot, wide = was < 0 || to === was || isCalm() ? 0 : slotWide();
    if (to === was) return;
    const now = wide && dockNow(was, wide);
    putSlot(to);
    if (!wide) { stopFlow(); return; }
    const { steps, time } = pourSteps({ l: now.l, r: now.r, n: wide }, { l: to * wide, r: (to + 1) * wide });
    // z držené nebo ještě dobíhající podoby se přejde plynule a sklo se cestou rozsvítí
    startFlow(steps.map(({ l, r, thin }, i) => {
      const t = i / (steps.length - 1), q = clamp(t / .4, 0, 1);
      return { l, r, thin: blend(now.thin, thin, q), zoom: blend(now.zoom, 1, q), lift: Math.max(blend(now.lift, 0, q), Math.sin(Math.PI * clamp(t / .85, 0, 1)) * .7) };
    }), time, wide);
    wakeIcon(to, time * .4);
  }

  // Přetažení: kdo na liště podrží prst nebo jím táhne do strany, nadzvedne bublinku a ta jede za ním, ať je prst
  // kdekoliv na obrazovce. Počítá se jen vlevo a vpravo. Po puštění doskočí na záložku, u které zrovna je, a otevře ji.
  // Krátké klepnutí zůstává obyčejným klepnutím.
  const HOLD = 130; // ms
  const spring = (s, goal, speed, damp, dt) => { s.v += ((goal - s.p) * speed * speed - 2 * damp * speed * s.v) * dt; s.p += s.v * dt; };
  // V ruce je větší než záložka, v pohybu se protáhne a ztenčí. Přes okraj lišty smí jen o pár bodů, pak se zmáčkne.
  function heldShape(pos, lift, wide) {
    const pull = Math.min(.26, Math.abs(pos.v) / 5200), half = wide * (1 + .2 * lift + pull) / 2, slack = Math.max(0, 7.5 * lift);
    return {
      l: Math.max(-slack, pos.p - half), r: Math.min(PAGES.length * wide + slack, pos.p + half),
      thin: (1 + .27 * lift) * (1 - pull * .45), zoom: 1 + .13 * lift, lift,
    };
  }
  let hand = null, swallow = false; // hand = prst na liště, swallow = zahodit klepnutí dopočítané po tažení
  const dropLook = () => [pill, pillEnd, lens, shade, ...lights].forEach(el => { el.style.transform = ''; el.style.opacity = ''; });

  function liftPill() {
    clearTimeout(hand.timer);
    const wide = slotWide(), now = dockNow(slot, wide), pos = { p: middle(now), v: now.speed }, held = heldShape(pos, now.lift, wide);
    Object.assign(hand, {
      on: true, wide, pos, up: { p: now.lift, v: 0 }, over: slotAt(hand.x - hand.left, wide), time: 0,
      // chycená uprostřed přelévání nesmí poskočit: rozdíl tvarů se vytratí až během pár snímků
      rest: { l: now.l - held.l, r: now.r - held.r, thin: now.thin - held.thin, zoom: now.zoom - held.zoom }, fade: 1,
    });
    dock.classList.add('held');
    try { dock.setPointerCapture(hand.id); } catch { /* prst už je pryč */ }
    followFinger(0);
    stopFlow();
  }
  function followFinger(now) {
    const { wide, pos, up } = hand, x = hand.x - hand.left;
    const over = slotAt(x, wide), goal = clamp(x, wide / 2, (PAGES.length - .5) * wide);
    if (isCalm()) { Object.assign(pos, { p: goal, v: 0 }); up.p = 1; } else {
      const dt = hand.time ? Math.min(.034, (now - hand.time) / 1000) : 1 / 60;
      for (let i = 0; i < 6; i++) { spring(pos, goal, 46, .84, dt / 6); spring(up, 1, 19, .6, dt / 6); }
      hand.fade *= Math.exp(-dt * 20);
    }
    hand.time = now;
    const shape = heldShape(pos, up.p, wide);
    if (!isCalm()) for (const x in hand.rest) shape[x] += hand.rest[x] * hand.fade;
    dockLook(shape, wide).forEach(([el, style]) => Object.assign(el.style, style));
    if (over !== hand.over) {
      hand.over = over;
      if (!isCalm()) wakeIcon(over, 40);
      if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(6);
    }
    hand.frame = requestAnimationFrame(followFinger);
  }
  // Doskok se spočítá dopředu a pustí jako animace, takže neškubne, i když se zrovna kreslí nová stránka.
  function dropPill(cancelled) {
    const { on, timer, frame, wide, pos, up, over, moved, since } = hand, was = slot;
    hand = null;
    clearTimeout(timer);
    if (!on) return;
    cancelAnimationFrame(frame);
    dock.classList.remove('held');
    swallow = true;
    if (!cancelled) putSlot(over);
    if (!isCalm()) {
      const steps = [];
      for (let i = 0; i < 46; i++) {
        steps.push(heldShape(pos, up.p, wide));
        for (let k = 0; k < 4; k++) { spring(pos, (slot + .5) * wide, 23, .8, 1 / 240); spring(up, 0, 21, .58, 1 / 240); }
      }
      startFlow([...steps, lying(slot, wide)], steps.length * 1000 / 60, wide);
    }
    dropLook();
    // pomalejší klepnutí na otevřenou záložku vyjede nahoru stejně jako rychlé
    if (slot !== was || (!cancelled && !moved && performance.now() - since < 400)) openPage(PAGES[slot]);
  }

  // První prst na obrazovce znamená, že předchozí už je pryč, i kdyby telefon jeho konec neohlásil.
  addEventListener('pointerdown', e => {
    if (hand && e.isPrimary) dropPill(true);
    swallow = false;
  }, true);
  dock.addEventListener('pointerdown', e => {
    if (hand || !e.isPrimary || e.button || !onPhone.matches) return;
    const box = dock.getBoundingClientRect();
    hand = { id: e.pointerId, from: { x: e.clientX, y: e.clientY }, x: e.clientX, left: box.left + 4, since: performance.now(), timer: setTimeout(liftPill, HOLD) };
  });
  addEventListener('pointermove', e => {
    if (e.pointerId !== hand?.id) return;
    const dx = Math.abs(e.clientX - hand.from.x), dy = Math.abs(e.clientY - hand.from.y);
    hand.x = e.clientX;
    if (Math.max(dx, dy) < 8) return;
    hand.moved = true;
    if (hand.on) return;
    if (dx >= dy) liftPill();
    else { clearTimeout(hand.timer); hand.from = { x: e.clientX, y: e.clientY }; } // nahoru nebo dolů nic, čeká se, jestli prst zahne do strany
  });
  // Bez tohohle si Chrome puštění ve švihu vyloží jako dojíždějící stránku a další klepnutí použije jen na její zastavení.
  dock.addEventListener('touchmove', e => { if (hand?.on && e.cancelable) e.preventDefault(); }, { passive: false });
  addEventListener('pointerup', e => { if (e.pointerId === hand?.id) dropPill(false); });
  addEventListener('pointercancel', e => { if (e.pointerId === hand?.id) dropPill(true); });
  ['blur', 'resize', 'visibilitychange'].forEach(type => addEventListener(type, () => { if (hand) dropPill(true); }));
  // platí pro celou stránku: prst může pustit bublinku nad čímkoliv a druhý prst při tažení nic nemačká
  addEventListener('click', e => { if ((swallow || hand?.on) && e.detail) { e.stopPropagation(); e.preventDefault(); } swallow = false; }, true);

  function showPage(page) {
    if (!PAGES.includes(page)) page = 'home';
    const was = pageNow();
    pourPill(PAGES.indexOf(page));
    if (was !== page) showSums(false);
    document.body.dataset.page = page;
    $('board').hidden = page === 'progress' || page === 'settings';
    $('progress').hidden = page !== 'progress';
    $('settings').hidden = page !== 'settings';
    PAGES.forEach(p => (p === page ? $(`tab-${p}`).setAttribute('aria-current', 'page') : $(`tab-${p}`).removeAttribute('aria-current')));
    if (page === 'progress') remember(NEWS_KEY, 'ano');
    $('tab-progress').classList.toggle('news', !recall(NEWS_KEY));
    if (page === 'settings') { $('import-error').textContent = ''; $('import').value = ''; renderSettings(); }
    if (page === 'progress') { drawProgress(); arriveProgress(was !== page); }
    // druhý pohled mohl být ještě u minulého měsíce
    if (prog) { pager().show(view); pager().sync(); finishLater(500); }
    scrollTo(0, 0);
    if (was && was !== page && prog && !isCalm() && !atOnce) {
      // mezi kalendářem a přehledem zůstává nadpis měsíce na místě
      const both = onPhone.matches && ['home', 'stats'].includes(was) && ['home', 'stats'].includes(page), way = PAGES.indexOf(page) - PAGES.indexOf(was);
      (both ? page === 'home' ? [$('gate'), document.querySelector('.calendar')] : [$('stats-reel')] : [$(['home', 'stats'].includes(page) ? 'board' : page)])
        .forEach(el => el.animate([{ opacity: 0, translate: `${way > 0 ? 14 : -14}px 0` }, { opacity: 1, translate: '0 0' }], { duration: 300, easing: GLIDE }));
    }
  }
  let ownBack = false;
  function openPage(page) {
    if (page === pageNow()) { scrollTo({ top: 0, behavior: isCalm() ? 'auto' : 'smooth' }); return; }
    if (page === 'home') {
      if (history.state?.page) { ownBack = true; history.back(); } else showPage(page);
      return;
    }
    if (history.state?.page) history.replaceState({ page }, ''); else history.pushState({ page }, '');
    showPage(page);
  }
  addEventListener('popstate', () => {
    // Na iPhonu gesto zpět okno samo nezavře. Přechod při něm kreslí už sám telefon, druhý by se s ním pral.
    atOnce = !ownBack;
    if (!ownBack) [...leaving.keys(), ...openDialogs()].forEach(gone);
    ownBack = false;
    showPage(history.state?.page);
    atOnce = false;
  });
  PAGES.forEach(page => $(`tab-${page}`).addEventListener('click', () => openPage(page)));

  // ---------- Silvestr: Wrapped a nový rok ----------

  // Wrapped je k vidění jen na konci roku: na Silvestra a pak ještě do tohohle dne v lednu.
  const WRAPPED_UNTIL = 7;
  // Rok, který má zrovna Wrapped. Mimo konec roku null.
  const wrappedYear = () => {
    const now = new Date();
    return isEve() || (now.getMonth() === 0 && now.getDate() <= WRAPPED_UNTIL) ? openYear() - 1 : null;
  };

  const wrapped = Wrapped({
    h, can, flavor, money, drinks, kindOf, isBull, plural, round2, dateOf, isCalm, swipe, svg, MONTHS, MONTHS_SHORT,
    dialog: $('wrapped-dialog'), open: () => showDialog('wrapped-dialog'),
  });
  function playWrapped(year) {
    const next = year + 1;
    wrapped.play(entries, year, {
      live: isEve() && next === openYear(),
      next: next === openYear() && monthKey(view.y, view.m) < monthKey(next, 0) ? { label: `Otevřít rok ${next}`, run: () => { openPage('home'); go({ y: next, m: 0 }); } } : null,
    });
  }

  // Kartička u kalendáře, kterou se Wrapped pouští.
  function renderGate() {
    const year = wrappedYear();
    $('gate').hidden = !year || !hasYear(year);
    if ($('gate').hidden) return;
    const top = rankingOf(entries.filter(e => e.date.startsWith(`${year}-`))).slice(0, 5);
    $('gate').replaceChildren(h('button', { type: 'button', class: 'gate-card', onclick: () => playWrapped(year) },
      h('b', {}, `Wrapped ${year}`),
      h('span', {}, `Tvůj rok v\u00a0plechovkách.\nJen do\u00a0${WRAPPED_UNTIL}.\u00a0ledna!`),
      h('span', { class: 'peek', 'aria-hidden': 'true' }, top.map(([id]) => can(flavor(id)))),
    ));
  }

  // Oslava odemčení. Ukáže se jednou za rok: na Silvestra, nebo při prvním otevření začátkem ledna.
  const YEAR_KEY = 'monster-zapisnik-rok';
  const unlockFizz = Fizz($('unlock-fizz'), isCalm);
  let celebrated = Number(recall(YEAR_KEY)) || 0;
  let burst = 0;
  function celebrate() {
    const year = openYear();
    if (!wrappedYear() || celebrated >= year || openDialogs().length) return;
    if (!entries.some(e => Number(e.date.slice(0, 4)) < year)) return;
    celebrated = year;
    remember(YEAR_KEY, String(year));

    const before = String(year - 1), after = String(year);
    $('unlock-year').replaceChildren(...[...after].map((digit, i) => (digit === before[i]
      ? h('span', {}, digit)
      : h('span', { class: 'roll' }, h('i', {}, before[i]), h('i', {}, digit)))));
    $('unlock-title').textContent = `Rok ${year} je odemčený`;
    const ready = hasYear(year - 1);
    $('unlock-text').textContent = ready ? `A z roku ${year - 1} je hotový Wrapped.` : 'Kalendář na celý nový rok je připravený.';
    $('unlock-quip').textContent = Quips.unlock;
    $('unlock-wrapped').hidden = !ready;
    $('unlock-wrapped').textContent = `Přehrát Wrapped ${year - 1}`;
    $('unlock-open').textContent = `Otevřít rok ${year}`;
    $('unlock-open').classList.toggle('go', !ready);
    showDialog('unlock-dialog');
    unlockFizz.tint('#a5dc1e');
    unlockFizz.start();
    burst = setTimeout(() => {
      const box = $('unlock-year').getBoundingClientRect();
      for (const x of [.2, .5, .85]) unlockFizz.spray(box.left + box.width * x, box.top + box.height * .35);
    }, 1500);
  }
  $('unlock-dialog').addEventListener('close', () => { clearTimeout(burst); unlockFizz.stop(); });
  $('unlock-wrapped').addEventListener('click', () => { $('unlock-dialog').close(); playWrapped(openYear() - 1); });
  $('unlock-open').addEventListener('click', () => {
    $('unlock-dialog').close();
    openPage('home');
    const now = monthOf(todayKey());
    go(now.y === openYear() ? now : { y: openYear(), m: 0 });
  });

  // ---------- Zápis monsteru ----------

  let draft = null, filling = 0;
  let shelfFilter = 'all';
  const fizz = Fizz($('fizz'), isCalm);
  const TABS = { all: 'Vše', recent: 'Naposledy', own: 'Moje', classic: 'Klasika', ultra: 'Ultra', juiced: 'Juiced', redbull: 'Red\u00a0Bull', older: 'Starší', world: 'Svět' };
  // zkratka země na plechovce, která se u nás neprodává
  const COUNTRY = { USA: 'USA', Polsko: 'PL', Německo: 'DE', Británie: 'UK', Japonsko: 'JP', Brazílie: 'BR' };
  delete TABS.recent; // naposledy pité jsou vždycky nahoře, vlastní záložku nepotřebují

  // from = odkud vybraná plechovka přiletí, když se lednice otevírá z její karty
  function openAdd({ date = todayKey(), entry = null, flavorId = null, from = null } = {}) {
    draft = entry
      ? { id: entry.id, date: entry.date, flavorId: entry.flavorId, createdAt: entry.createdAt }
      : { id: null, date, flavorId, createdAt: null };
    $('add-title').textContent = entry ? 'Upravit záznam' : 'Který to byl?';
    $('price').value = entry && entry.price !== null ? String(entry.price).replace('.', ',') : '';
    $('price-error').textContent = '';
    shelfFilter = 'all';
    setDraftDate(draft.date);
    endTabPour();
    renderShelves();
    pick(draft.flavorId, false);
    // dokud police přijíždějí, stačí ty, které jsou vidět; zbytek dole se postaví hned po dojezdu
    clearTimeout(filling);
    $('shelves').classList.toggle('arriving', !draft.flavorId && !isCalm());
    $('add-dialog').classList.toggle('handed', Boolean(from));
    dayFizz.stop();
    showDialog('add-dialog');
    if (from) fly($('show').firstChild, from, 12);
    fitTabs();
    fizz.start();
    filling = setTimeout(() => $('shelves').classList.remove('arriving'), 560);
    $('shelves').scrollTop = 0;
    $('shelves').querySelectorAll('.recent .shelf').forEach(row => { row.scrollLeft = 0; });
    $('tabs').scrollLeft = 0;
    if (draft.flavorId) $('shelves').querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'center' });
  }
  // Na telefonu je za lednicí záře stránky. Přebarví se podle vybrané plechovky, ale až plechovka dosedne do karty: tak
  // velká plocha by se jinak překreslovala zrovna při jejím letu. Barva měsíce se vrátí po zavření.
  let glowing = 0;
  function glow(tone, wait) {
    clearTimeout(glowing);
    if (onPhone.matches) glowing = setTimeout(() => paintTone(tone), isCalm() ? 0 : wait);
  }
  $('add-dialog').addEventListener('close', () => {
    fizz.stop();
    if (isOpen($('day-dialog'))) dayFizz.start();
    $('show').classList.remove('opened');
    clearTimeout(glowing);
    paintTone();
  });
  addEventListener('resize', () => { fizz.resize(); unlockFizz.resize(); });

  function setDraftDate(key) {
    draft.date = key;
    const today = todayKey();
    const text = (key.slice(0, 4) === today.slice(0, 4) ? fmtDay : fmtDayYear).format(dateOf(key));
    $('add-date').value = key;
    $('add-date').max = today;
    $('add-date-text').textContent = key === today ? `Dnes, ${text}` : capital(text);
    renderGain();
  }

  // Kolik XP za zápis bude. U úprav se nic neslibuje a tajné víčko se neprozradí, jen naznačí.
  function renderGain() {
    const id = draft.flavorId;
    const isNew = id && !entries.some(e => e.flavorId === id);
    const xp = (isNew ? Progress.XP.taste : 0) + (entries.filter(e => e.date === draft.date).length < Progress.XP.perDay ? Progress.XP.entry : 0);
    const surprise = id && !draft.id && ((isNew && flavor(id).from) || talk() === 'mix') && progressOf([...entries, { id: 'zkouska', date: draft.date, flavorId: id, price: null, createdAt: Date.now() }]).badges.some((b, i) => b.secret && b.done && !prog.badges[i].done);
    const more = surprise ? '… a\u00a0ještě\u00a0něco' : '';
    $('gain').textContent = !id || draft.id ? '' : isNew ? `První ochutnání, ${plus(xp)}${more}` : xp ? plus(xp) + more : 'Za třetí a další v\u00a0jeden den XP nejsou.';
  }

  // Záložky polic. Tlačítka zůstávají stejná, mění se jen to, které je vybrané, ať se má bublinka odkud přelít.
  let tabKeys = '';
  function renderTabs(keys) {
    if (keys.join() !== tabKeys) {
      tabKeys = keys.join();
      endTabPour();
      $('tabs').classList.toggle('many', keys.length > 6);
      $('tabs').replaceChildren(...keys.map(key => h('button', { type: 'button', 'data-key': key, onclick: () => openShelf(key) }, h('span', {}, TABS[key]))));
      fitTabs();
    }
    [...$('tabs').children].forEach(b => b.dataset.key && b.setAttribute('aria-pressed', String(b.dataset.key === shelfFilter)));
  }
  // Když se záložky nevejdou, jede se do strany a u kraje se ztrácejí, ať je poznat, že tam ještě něco je.
  function fitTabs() {
    const tabs = $('tabs');
    if (!tabs.offsetWidth) return;
    tabs.classList.remove('over');
    tabs.classList.toggle('over', tabs.scrollWidth > tabs.clientWidth + 1);
  }
  addEventListener('resize', fitTabs);
  function openShelf(key) {
    const picked = () => $('tabs').querySelector('[aria-pressed="true"]'), was = picked(), order = [...$('tabs').children];
    shelfFilter = key;
    $('shelves').classList.remove('arriving');
    renderShelves();
    $('shelves').scrollTop = 0;
    pourTab(was, picked());
    // u Red Bullů svítí v lednici modře, dokud barvu neurčí vybraná plechovka
    if (!draft.flavorId) glow(key === 'redbull' ? '#2f6bff' : undefined, 260);
    stock(Math.sign(order.indexOf(picked()) - order.indexOf(was)));
    picked().scrollIntoView({ block: 'nearest', inline: 'center', behavior: isCalm() ? 'auto' : 'smooth' });
  }

  // Jiná polička přijede z té strany, kam se přelila bublinka, a plechovky na ni jedna po druhé dosednou.
  function stock(way) {
    if (!way || isCalm()) return;
    const box = $('shelves').getBoundingClientRect(), pace = { duration: 340, easing: GLIDE, fill: 'backwards' };
    [...$('shelves').children].slice(0, 3).forEach((el, i) => el.animate([{ opacity: 0, translate: `${way * 34}px 0` }, { opacity: 1, translate: '0 0' }], { ...pace, delay: i * 50 }));
    [...$('shelves').querySelectorAll('.can')].slice(0, 16).forEach(el => {
      const at = el.getBoundingClientRect();
      if (at.top > box.bottom || at.left > box.right) return;
      const from = way > 0 ? at.left - box.left : box.right - at.right;
      el.querySelector('img').animate([{ translate: '0 -22px' }, { translate: '0 0' }], { duration: 420, delay: from * .32 + (at.top - box.top) * .12, easing: 'cubic-bezier(.3, 1.7, .5, 1)', fill: 'backwards' });
    });
  }

  // Bublinka se mezi záložkami přelévá stejně jako zvýraznění ve spodní liště. Názvy jsou ale různě dlouhé, proto se
  // nenatahuje: jsou to dvě okna v sobě, vnější drží levý okraj a vnitřní pravý, a v nich leží druhá, zelená vrstva názvů,
  // která stojí na místě. V klidu nic z toho není, svítí samo vybrané tlačítko.
  let tabPour = null;
  function endTabPour() {
    tabPour?.box.remove();
    tabPour = null;
    $('tabs').classList.remove('pouring');
  }
  function pourTab(was, tab) {
    const tabs = $('tabs');
    if (was === tab || isCalm() || !tab.offsetWidth) return;
    const zero = tabs.getBoundingClientRect().left + tabs.clientLeft - tabs.scrollLeft;
    // okraje na celých pixelech displeje, tak je kreslí i samo tlačítko
    const snap = x => Math.round(x * devicePixelRatio) / devicePixelRatio;
    const at = el => { const q = el.getBoundingClientRect(), l = snap(q.left), r = snap(q.right); return { l: l - zero, r: r - zero, n: r - l }; };
    let from = at(was);
    if (tabPour) {
      // další klepnutí uprostřed pohybu: pokračuje se odtamtud, kde bublinka právě je
      const { steps, time, moves } = tabPour, k = Math.min(1, (moves[0].currentTime || 0) / time) * (steps.length - 1), a = steps[Math.floor(k)], b = steps[Math.ceil(k)];
      from = Object.fromEntries(['l', 'r', 'n'].map(x => [x, a[x] + (b[x] - a[x]) * (k % 1)]));
      endTabPour();
    }
    const { steps, time } = pourSteps(from, at(tab)), look = getComputedStyle(tab);
    // okna jsou širší než řádek, ať jejich zadní rohy nikdy nezasáhnou do bublinky
    const row = tabs.scrollWidth, wide = row + 80;
    // písmena musí ležet přesně na těch pod nimi, i když je tlačítko zrovna zmáčknuté
    const words = h('span', {}, [...tabs.children].map(el => {
      const text = el.firstChild, r = text.getBoundingClientRect(), k = parseFloat(getComputedStyle(text).scale) || 1, w = r.width / k, high = r.height / k;
      return h('b', { style: `left:${r.left + r.width / 2 - w / 2 - zero}px;top:${r.top + r.height / 2 - high / 2 - tab.getBoundingClientRect().top}px;height:${high}px` }, el.textContent);
    }));
    const right = h('i', {}, words), left = h('i', {}, right);
    const box = h('div', { class: 'pour', 'aria-hidden': 'true' }, left);
    box.style.width = `${row - 1}px`; // širší by řádek o zlomek pixelu natáhla
    Object.assign(left.style, { top: `${tab.offsetTop}px`, width: `${wide}px`, height: `${tab.offsetHeight}px`, borderRadius: look.borderRadius, font: look.font });
    tabs.append(box);
    tabs.classList.add('pouring');
    const moves = [
      [left, s => `translateX(${s.l.toFixed(2)}px) scaleY(${s.thin.toFixed(4)})`],
      [right, s => `translateX(${(s.r - s.l - wide).toFixed(2)}px)`],
      [words, s => `translateX(${(wide - s.r).toFixed(2)}px) scaleY(${(1 / s.thin).toFixed(4)})`],
    ].map(([el, place]) => {
      el.style.transform = place(steps[30]);
      return el.animate(steps.map(s => ({ transform: place(s) })), { duration: time });
    });
    tabPour = { box, steps, time, moves };
    moves[0].onfinish = () => { if (tabPour?.box === box) endTabPour(); };
  }

  // vedle Red Bullů je potřeba říct, čí ty starší a zahraniční jsou
  const groupTitle = key => (bullsOn() && { older: 'Starší Monstery', world: 'Monstery ze světa' }[key]) || Flavors.GROUPS[key];

  // Police se staví dopředu ve volné chvíli, takže se lednice otevře hned. Znovu se staví, jen když se v nich něco změní.
  let shelved = '';
  function prepareShelves() {
    if ($('add-dialog').open) return;
    shelfFilter = 'all';
    renderShelves(null);
  }
  function renderShelves(chosen = draft.flavorId) {
    const visible = allFlavors().filter(f => (!f.hidden && offered(f)) || f.id === chosen);
    const recent = [...new Set([...entries].sort((a, b) => b.createdAt - a.createdAt).map(e => e.flavorId))]
      .map(flavor).filter(f => !f.hidden && !f.missing && offered(f)).slice(0, 8);
    const groups = [['recent', 'Naposledy', recent], ...Object.keys(Flavors.GROUPS).map(key => [key, groupTitle(key), visible.filter(f => f.group === key)])]
      .filter(([, , list]) => list.length);
    if (!groups.some(([key]) => key === shelfFilter)) shelfFilter = 'all';
    const drunk = new Map(rankingOf(entries));

    renderTabs(['all', ...groups.map(([key]) => key).filter(key => TABS[key])]);
    const look = JSON.stringify([shelfFilter, [...broken], groups.map(([key, title, list]) => [key, title, list.map(f => [f.id, f.name, f.tone, f.src.length, f.src.slice(-60), f.from, drunk.get(f.id)])])]);
    if (look === shelved) return;
    shelved = look;

    $('shelves').replaceChildren(
      ...groups.filter(([key]) => shelfFilter === 'all' || key === shelfFilter).map(([key, title, list]) => h('section', { class: key === 'recent' ? 'recent' : null },
        h('header', {}, h('h3', {}, title), !['recent', 'own'].includes(key) && h('small', {}, `ochutnáno ${list.filter(f => drunk.has(f.id)).length} z\u00a0${list.length}`)),
        h('div', { class: 'shelf' }, list.map(f => h('button', {
          type: 'button', class: 'can', 'data-id': f.id, style: `--tone:${f.tone}`,
          'aria-pressed': String(f.id === chosen), onclick: e => {
            pick(f.id, true, e.currentTarget.querySelector('img'));
            // na mobilu vyjede spodní panel, tak ať vybranou plechovku nezakryje; když je místa málo, přednost má popisek
            const el = e.currentTarget, low = el.getBoundingClientRect().bottom + parseFloat(getComputedStyle(el).scrollMarginBottom) > $('shelves').getBoundingClientRect().bottom - parseFloat(getComputedStyle($('shelves')).scrollPaddingBottom);
            el.scrollIntoView({ block: low ? 'end' : 'nearest', behavior: isCalm() ? 'auto' : 'smooth' });
          },
        },
          h('span', { class: 'stand' }, can(f), h('span', { class: 'shelf-tag' }, f.from && h('span', { class: 'from', 'aria-hidden': 'true' }, COUNTRY[f.from.split(',')[0]]), key !== 'recent' && drunk.has(f.id) && h('span', { class: 'times' }, `${drunk.get(f.id)}×`))),
          h('span', { class: 'tag' }, h('span', { class: f.name.length > 19 ? 'long' : null }, f.name)),
        ))),
      )),
      h('p', { class: 'missing' }, 'Chybí ti tu nějaká? ', h('button', { type: 'button', class: 'link', onclick: () => openFlavor(null, id => { shelfFilter = 'all'; renderShelves(); pick(id); }) }, 'Přidej ji')),
    );
  }

  // Vybraná plechovka přeletí z police obloukem do karty. Karta se při první volbě sama teprve vysouvá, tak se její cesta
  // od letu odečte a obojí dosedne najednou.
  function fly(img, from, lift, tilt = 8) {
    const to = img.getBoundingClientRect();
    img.animate([{ transform: placed(to, from) }, { transform: 'none' }], { duration: 440, easing: GLIDE });
    return img.animate([{ translate: '0 0', rotate: '0deg' }, { translate: `0 ${-lift}px`, rotate: `${from.left + from.width / 2 > to.left + to.width / 2 ? tilt : -tilt}deg`, offset: .34 }, { translate: '0 0', rotate: '0deg', offset: .8 }, { translate: '0 0', rotate: '0deg' }], { duration: 480, easing: 'ease-in-out' });
  }
  // Kde obrázek stojí, jako by nebyl natočený, a o kolik natočený je
  function spot(el) {
    const box = el.getBoundingClientRect(), width = el.offsetWidth, height = el.offsetHeight, m = new DOMMatrix(getComputedStyle(el).transform);
    return { left: box.left + (box.width - width) / 2, bottom: box.bottom - (box.height - height) / 2, width, height, turn: Math.atan2(m.b, m.a) * 180 / Math.PI };
  }
  // Posun, natočení a zvětšení, po kterých bude to, co leží v a, vypadat, že stojí v b. Počítá se od středu spodní hrany.
  function placed(a, b) {
    const turn = b.turn || 0, rad = turn * Math.PI / 180, half = b.height / 2;
    return `translate(${b.left + b.width / 2 - a.left - a.width / 2 - Math.sin(rad) * half}px, ${b.bottom - a.bottom - half + Math.cos(rad) * half}px) rotate(${turn}deg) scale(${b.height / a.height})`;
  }

  function pick(id, animate = true, origin = null) {
    const changed = draft.flavorId !== id, from = origin?.getBoundingClientRect();
    draft.flavorId = id;
    $('shelves').querySelectorAll('.can').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
    const f = id && flavor(id);

    const first = f && !$('add-dialog').classList.contains('chosen');
    $('add-dialog').classList.toggle('chosen', Boolean(f));
    if (changed || !animate) {
      const tone = f ? f.tone : '#a5dc1e';
      // barvu kolem celého okna má jen lednice na počítači, na telefonu by se kvůli ní zbytečně počítaly všechny police
      (onPhone.matches ? $('show') : $('add-dialog')).style.setProperty('--tone', tone);
      crossfade(document.querySelector('.backdrop'), tone);
    }
    if (f) glow(f.tone, animate ? 430 : 0);
    fizz.tint(f ? f.tone : '#a5dc1e');
    // na mobilu je panel s bublinkami do první volby schovaný, takže ještě nezná svou velikost
    if (first && $('add-dialog').open) { fizz.stop(); fizz.start(); }
    const about = f ? aboutTaste(f) : '';
    $('picked').replaceChildren(f ? f.name : 'Vyber plechovku z lednice', ...(about ? [' ', h('small', {}, about)] : []));
    renderGain();
    $('add-save').disabled = !f;
    $('add-save').classList.remove('done');
    $('add-save').textContent = f ? (draft.id ? 'Uložit změny' : 'Zapsat') : 'Zapsat';
    fitPanel();
    if (f && (changed || !animate)) {
      const img = can(f);
      $('show').replaceChildren(img);
      const moves = animate && !isCalm();
      // v kartě, která už je otevřená, se vymění i popis
      if (moves && !first) [$('picked'), $('gain')].forEach((el, i) => el.animate([{ opacity: 0, translate: '14px 0' }, { opacity: 1, translate: '0 0' }], { duration: 320, delay: 40 * i, easing: GLIDE, fill: 'backwards' }));
      if (moves && from?.height && img.offsetHeight) fly(img, from, first ? 26 : 34);
      else if (moves) {
        img.animate([
          { transform: 'translateY(46px) scale(.72) rotate(-9deg)', opacity: 0 },
          { transform: 'translateY(-10px) scale(1.04) rotate(2deg)', opacity: 1, offset: .6 },
          { transform: 'none', opacity: 1 },
        ], { duration: 420, easing: 'cubic-bezier(.2, .8, .3, 1)' });
      }
    } else if (!f) $('show').replaceChildren();

    // Nabídka posledních cen: nejdřív u téhle příchutě, pak u ostatních.
    const priced = entries.filter(e => e.price !== null).sort((a, b) => b.createdAt - a.createdAt);
    const prices = [...new Set([...priced.filter(e => e.flavorId === id), ...priced].map(e => e.price))].slice(0, 3);
    $('price-chips').replaceChildren(...prices.map(p => h('button', {
      type: 'button', class: 'chip', onclick: () => { $('price').value = String(p).replace('.', ','); $('price-error').textContent = ''; },
    }, money(p))));
  }

  // Na telefonu leží panel s cenou přes police, tak aby za něj šlo dojet: police mají dole o jeho výšku víc místa.
  function fitPanel() {
    const stage = document.querySelector('.stage');
    $('shelves').style.setProperty('--covered', `${onPhone.matches && stage.offsetHeight ? $('add-form').offsetHeight - stage.offsetTop : 0}px`);
  }
  new ResizeObserver(fitPanel).observe(document.querySelector('.stage'));

  // Plechovka se lehce natáčí za myší.
  $('add-form').addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || isCalm()) return;
    const box = $('show').getBoundingClientRect();
    const x = Math.max(-1, Math.min(1, (e.clientX - box.left - box.width / 2) / 500));
    const y = Math.max(-1, Math.min(1, (e.clientY - box.top - box.height / 2) / 500));
    $('show').style.setProperty('--ry', `${(x * 16).toFixed(1)}deg`);
    $('show').style.setProperty('--rx', `${(-y * 9).toFixed(1)}deg`);
  });

  // Otevření plechovky po uložení. Data už jsou v tu chvíli zapsaná.
  async function popOpen() {
    const img = $('show').querySelector('img');
    if (!img || isCalm()) return;
    const box = img.getBoundingClientRect();
    $('show').classList.add('opened');
    fizz.spray(box.left + box.width / 2, box.top + 8);
    await new Promise(r => setTimeout(r, 620));
  }

  $('add-date').addEventListener('change', e => {
    const key = e.target.value;
    if (isDateKey(key) && key <= todayKey()) { setDraftDate(key); return; }
    setDraftDate(draft.date);
    if (key) toast('Dopředu zapisovat nejde, vyber dnešek nebo dřívější den.');
  });
  // Do ceny jdou napsat jen čísla. Cokoli jiného zmizí hned při psaní i po vložení ze schránky.
  $('price').addEventListener('input', e => {
    const input = e.target;
    const typed = input.value;
    const clean = onlyPrice(typed);
    $('price-error').textContent = /[^\d\s.,]/.test(typed.replace(/kč/gi, '')) ? 'Sem jdou jen čísla, třeba 39,90.' : '';
    if (clean === typed) return;
    const caret = onlyPrice(typed.slice(0, input.selectionStart)).length;
    input.value = clean;
    input.setSelectionRange(caret, caret);
  });

  $('add-form').addEventListener('submit', async e => {
    e.preventDefault();
    if (!draft.flavorId || $('add-save').disabled) return;
    const price = parsePrice($('price').value);
    if (price === undefined) {
      $('price-error').textContent = 'Cenu napiš číslem, třeba 39,90.';
      $('price').focus();
      return;
    }
    const isNew = !draft.id;
    const entry = { id: draft.id || newId(), date: draft.date, flavorId: draft.flavorId, price, createdAt: draft.createdAt || Date.now() };
    $('add-save').disabled = true;
    const ok = await guard(async () => { await Db.put('entries', entry); await reload(); });
    if (!ok) { $('add-save').disabled = false; return; }
    if (isNew) {
      $('add-save').classList.add('done');
      $('add-save').textContent = 'Zapsáno';
      await popOpen();
    }
    openDialogs().forEach(d => d.close());
    justAdded = isNew ? entry.id : null;
    const xp = prog.xp;
    if (isNew) openPage('home');
    const by = orderOf(monthOf(entry.date)) - orderOf(view);
    view = monthOf(entry.date);
    render();
    if (by) pager().appear(by);
    const what = flavor(entry.flavorId).name + (price !== null ? `, ${money(price)}` : '');
    const say = () => {
      if (isNew) toast(`${what}${prog.xp > xp ? ` (${plus(prog.xp - xp)})` : ''}`, { label: 'Vrátit zpět', run: () => removeEntry(entry, true) });
      else toast(`Upraveno: ${what}`);
    };
    say();
    const got = takeRewards();
    // nejdřív ať plechovka dopadne do kalendáře
    if (got) setTimeout(() => { if (!openDialogs().length) showReward(got, say); }, isCalm() ? 0 : 750);
    navigator.storage?.persist?.().catch(() => {});
  });

  // ---------- Karta dne ----------

  // Jedna plechovka stojí ve velké kartě jako v přehledu, víc jich stojí vedle sebe na polici jako v lednici.
  let openDayKey = null;
  const dayFizz = Fizz($('day-fizz'), isCalm);
  const sign = d => svg(`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`);
  // hrnek, ouško s párou
  const CUP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9.500h11V15a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M16 11h1.500a2.500 2.500 0 0 1 0 5H16M8.500 3.500v3M12.500 3.500v3"/></svg>';
  const PEN = 'M4.500 19.500l1-4.500L16 4.500l3.500 3.500L9 18.500zM13.500 7l3.500 3.500', BIN = 'M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 12.500h9l1-12.500M10.300 10.500v5.500M13.700 10.500v5.500';
  const dayCan = id => $('day-body').querySelector(`[data-entry="${id}"]`);

  function openDay(key) {
    openDayKey = key;
    renderDay();
    showDialog('day-dialog');
    dayFizz.start();
    const shelf = $('day-body').querySelector('.day-shelf'), list = dayEntries();
    takeOff($('day-dialog'), dayFlights(list));
    if (list.length < 4) return;
    // Na delší polici jsou vidět ty poslední, stejné jako v kalendáři. Nepřiletí, police by je za letu ořízla, jen dosednou.
    shelf.scrollLeft = shelf.scrollWidth;
    if (!isCalm()) [...shelf.querySelectorAll('img')].slice(-4).forEach((img, i) => land(img, 130 + i * 55));
  }
  const dayEntries = () => entries.filter(e => e.date === openDayKey);
  const dayFlights = list => (list.length > 3 ? [] : list.map(({ id }) => ({ pic: () => dayCan(id), home: () => $('days').querySelector(`.cans [data-entry="${id}"]`) })));
  const land = (img, delay) => img.animate([{ translate: '0 -24px', opacity: 0 }, { opacity: 1, offset: .3 }, { translate: '0 0' }], { duration: 420, delay, easing: 'cubic-bezier(.3, 1.7, .5, 1)', fill: 'backwards' });

  // Dnešek a včerejšek mají jméno, jinak je velkým písmem den v týdnu. Rok je u data, jen když není letošní.
  function dayName(key) {
    const name = { [todayKey()]: 'Dnes', [yesterdayKey()]: 'Včera' }[key], long = (name || key.slice(0, 4) === todayKey().slice(0, 4) ? fmtDay : fmtDayYear).format(dateOf(key));
    return name ? [name, long] : [capital(long.slice(0, long.indexOf(' '))), long.slice(long.indexOf(' ') + 1)];
  }

  function renderDay() {
    const card = $('day-dialog'), list = dayEntries(), tones = list.map(e => flavor(e.flavorId).tone);
    const [name, date] = dayName(openDayKey);
    $('day-title').replaceChildren(name, ' ', h('small', {}, date));
    $('day-add').textContent = list.length ? 'Přidat další' : Words.say('Zapsat {monster}', talk());
    card.classList.toggle('several', list.length > 1);
    Object.entries({ '--tone': tones[0] || '#8b979d', '--t1': tones[0], '--t2': tones[tones.length >> 1], '--t3': tones.at(-1) }).forEach(([key, tone]) => card.style.setProperty(key, tone || ''));
    $('day-body').replaceChildren(...(
      list.length > 1 ? [h('ul', { class: 'day-shelf shelf' + (list.length > 3 ? ' long' : '') }, list.map(dayItem)), dayCaffeine(list)]
        : list.length ? [h('div', { class: 'info-pic', 'aria-hidden': 'true' }, dayPic(list[0])), dayOnly(list[0]), dayCaffeine(list)]
          : [h('div', { class: 'info-pic', 'aria-hidden': 'true' }, h('i', { class: 'day-none' })), h('div', { class: 'info-main day-only' }, h('p', {}, 'Tenhle den je prázdný.')), dayCaffeine(list)]));
    dayFizz.tint(tones);
    dayFizz.resize();
    if (!isOpen(card)) return;
    borrow(card, dayFlights(list));
    // tlačítko, které mělo fokus, po překreslení zmizelo
    if (document.activeElement === document.body) $('day-title').focus({ preventScroll: true });
  }
  const dayPic = e => can(flavor(e.flavorId), { 'data-entry': e.id });
  const isFirst = e => entries.find(x => x.flavorId === e.flavorId).id === e.id;
  function dayFacts(e, full) {
    const created = new Date(e.createdAt);
    return [e.price !== null ? money(e.price).replace(' ', '\u00a0') : 'bez\u00a0ceny', keyOf(created) === e.date && `${full ? 'zapsáno v\u00a0' : ''}${fmtTime.format(created)}`].filter(Boolean).join(', ');
  }
  function dayActs(e, full) {
    const { name } = flavor(e.flavorId);
    return h('div', { class: 'day-acts' },
      h('button', { type: 'button', class: 'btn', 'aria-label': `Upravit ${name}`, onclick: () => editEntry(e) }, sign(PEN), full && 'Upravit'),
      h('button', { type: 'button', class: 'btn danger', 'aria-label': `Smazat ${name}`, onclick: () => removeEntry(e) }, sign(BIN), full && 'Smazat'));
  }
  const dayOnly = e => h('div', { class: 'info-main day-only' }, h('b', {}, flavor(e.flavorId).name), h('p', {}, dayFacts(e, true)), isFirst(e) && h('p', { class: 'day-first' }, 'Poprvé'), dayActs(e, true));
  const dayItem = e => h('li', { class: 'can', style: `--tone:${flavor(e.flavorId).tone}` },
    h('span', { class: 'stand' }, dayPic(e), isFirst(e) && h('span', { class: 'shelf-tag' }, h('span', { class: 'times' }, 'poprvé'))),
    h('div', { class: 'day-tag' }, h('b', {}, flavor(e.flavorId).name), h('small', {}, dayFacts(e)), dayActs(e)));

  // Kofein za den v hrncích espressa po 80 mg. Každý hrnek má barvu plechovky, na kterou vychází.
  function dayCaffeine(list) {
    const flavors = list.map(e => flavor(e.flavorId)), total = flavors.reduce((sum, f) => sum + f.mg, 0), cups = total && Math.max(1, Math.round(total / 80));
    const ofCup = i => { let mg = (i + .5) / cups * total; return flavors.find(f => (mg -= f.mg) < 0) || flavors.at(-1); };
    return h('dl', { class: 'info-facts day-caffeine' }, h('div', {},
      h('dt', {}, 'Kofein za den'),
      h('dd', {}, `${flavors.some(f => f.custom || f.missing) ? 'asi ' : ''}${new Intl.NumberFormat('cs').format(total)}\u00a0mg`),
      h('dd', { class: 'cups' },
        h('span', { 'aria-hidden': 'true' }, Array.from({ length: cups }, (_, i) => { const cup = svg(CUP); cup.style.cssText = `--tone:${ofCup(i).tone};--wait:${Math.round(i * Math.min(60, 420 / cups))}ms`; return cup; })),
        cups ? `${cups * 80 === total ? '' : 'asi '}jako ${cups === 1 ? 'jedno' : cups} ${plural(cups, 'espresso', 'espressa', 'espress')}` : 'ani jedno espresso')));
  }

  // Upravit: plechovka přeletí z karty rovnou do lednice. Den pod ní zůstane otevřený.
  function editEntry(entry) {
    const img = dayCan(entry.id), from = onPhone.matches && !isCalm() ? img.getBoundingClientRect() : null;
    if (from) img.animate([{ opacity: 0 }, { opacity: 0 }], 300);
    openAdd({ entry, from });
  }

  async function removeEntry(entry, undoOfAdd = false) {
    const ok = await guard(async () => { await Db.remove('entries', entry.id); await reload(); });
    if (!ok) return;
    const settle = watchDay();
    render();
    settle();
    takeRewards();
    if (undoOfAdd) { toast('Zápis zrušen.'); return; }
    toast(`Smazáno: ${flavor(entry.flavorId).name}`, {
      label: 'Vrátit zpět',
      run: async () => {
        if (!await guard(async () => { await Db.put('entries', entry); await reload(); })) return;
        const settle = watchDay();
        render();
        settle();
      },
    });
  }

  // Zapamatuje si, jak karta vypadá, a po překreslení z toho vyjede: smazaná plechovka se zmáčkne, ostatní přejedou na nová
  // místa a vrácená dosedne. Když se přitom mění celá karta, stará podoba se prolne do nové. Nejdřív se všechno změří a teprve
  // pak mění, jinak by prohlížeč počítal rozvržení několikrát za sebou a první snímek by se opozdil.
  function watchDay() {
    const card = $('day-dialog'), body = $('day-body'), now = card.querySelector('.card-in');
    if (!isOpen(card) || isCalm()) return () => {};
    const box = el => el.getBoundingClientRect(), shelfOf = () => body.querySelector('.day-shelf');
    const look = () => ({
      card: box(card), head: box(card.querySelector('.sheet-head')), host: box(shelfOf() || now), slid: shelfOf()?.scrollLeft || 0,
      cans: new Map([...body.querySelectorAll('[data-entry]')].map(img => { const li = img.closest('li'); return [img.dataset.entry, { img, li, box: box(img), place: li && box(li) }]; })),
    });
    const was = look(), wasShelf = Boolean(shelfOf());
    was.cans.forEach(({ img, li }) => (li || img).getAnimations({ subtree: true }).forEach(a => a.cancel()));
    const old = h('div', { class: 'day-was' + (wasShelf ? ' several' : ''), style: card.getAttribute('style'), inert: true }), copy = now.cloneNode(true);
    copy.querySelector('canvas').remove();
    copy.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));

    return () => {
      const shelf = shelfOf(), back = [...(shelf?.children || [])].find(li => !was.cans.has(li.querySelector('img').dataset.entry));
      // posunutá police zůstane, kde byla, jen vrácená plechovka musí být vidět
      if (shelf) shelf.scrollLeft = back ? Math.min(Math.max(was.slid, back.offsetLeft + back.offsetWidth - shelf.clientWidth), back.offsetLeft) : was.slid;
      const is = look(), same = wasShelf === Boolean(shelf) && was.cans.size > 0 === is.cans.size > 0;
      const by = is.card.height - was.card.height, grown = same || Math.abs(by) < 4 ? 0 : by, up = Math.max(0, grown), edge = up ? 'top' : 'bottom';
      const moved = Math.abs(is.head.left - was.head.left) + Math.abs(is.head.top - is.card[edge] - was.head.top + was.card[edge]) > 6;
      // ostatní počkají, až se smazaná zmáčkne
      const time = { duration: 340, delay: is.cans.size < was.cans.size ? 130 : 0, easing: GLIDE, fill: 'backwards' };

      // vyšší karta se vysune zespodu, z nižší stará podoba jen vybledne
      if (up) card.animate([{ translate: `0 ${up}px` }, { translate: '0 0' }], time);
      old.style.cssText += `;translate:none;${edge}:0;height:${was.card.height}px`;
      if (!same) {
        copy.querySelectorAll('[data-entry]' + (moved ? '' : ', .sheet-head')).forEach(el => el.classList.add('gone'));
        old.append(copy);
        now.querySelectorAll((moved ? '.sheet-head, ' : '') + '.info-main, .day-tag, .shelf-tag, .info-facts, .day-none').forEach(el => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: 60, fill: 'backwards' }));
        // stín na zemi až pod plechovkou, která dosedá
        now.querySelector('.info-pic')?.animate([{ opacity: 0 }, { opacity: 1 }], { ...time, pseudoElement: '::before' });
      }
      now.before(old);
      old.animate([{}, { opacity: 0 }], { duration: up ? 140 : 240, easing: 'ease-out', fill: 'forwards' }).onfinish = () => old.remove();

      is.cans.forEach(({ img, li, box, place }, id) => {
        const from = was.cans.get(id);
        if (!from) land(img, 110);
        else if (!same) inAir(img, () => img.animate([{ transform: `translateY(${-up}px) ${placed(box, from.box)}` }, { transform: 'none' }], time));
        else if (Math.abs(from.place.left - place.left) + Math.abs(from.place.width - place.width) > .5) li.animate([{ translate: `${from.place.left + from.place.width / 2 - place.left - place.width / 2}px 0` }, { translate: '0 0' }], time);
      });
      was.cans.forEach(({ img, li, box, place }, id) => { if (!is.cans.has(id)) crush(img, same ? li : img, same ? place : box, shelf || now, is); });
      // dvojité klepnutí nesmí smazat i plechovku, která se zrovna posunula pod prst
      body.inert = true;
      setTimeout(() => { body.inert = false; }, 420);
    };
  }

  // Smazaná plechovka zůstane chvíli stát, kde stála (na polici i s cedulkou), a zmáčkne se na placku.
  function crush(img, el, { left, top, width, height }, host, is) {
    el.classList.add('crushed');
    el.inert = true;
    el.style.cssText += `;left:${left - is.host.left + is.slid}px;top:${top - is.host.top}px;width:${width}px;height:${height}px`;
    el.querySelectorAll('.day-tag, .shelf-tag').forEach(tag => tag.animate([{}, { opacity: 0 }], { duration: 130, fill: 'forwards' }));
    host.prepend(el);
    img.animate([{ scale: '1 1' }, { scale: '.97 1.03', offset: .16, easing: 'cubic-bezier(.5, 0, .9, .4)' }, { scale: '1.16 .1', offset: .62 }, { scale: '1.12 .13', offset: .74 }, { scale: '1.2 .08' }], { duration: 330, fill: 'forwards' });
    el.animate([{ opacity: 1, offset: .74 }, { opacity: 0 }], { duration: 330, fill: 'forwards' }).onfinish = () => el.remove();
  }

  $('day-dialog').addEventListener('close', () => { if (!$('day-dialog').open) dayFizz.stop(); });
  $('day-add').addEventListener('click', () => openAdd({ date: openDayKey }));

  // ---------- Příchutě ----------

  function renderFlavorList() {
    const all = allFlavors().filter(offered);
    $('flavor-list').replaceChildren(...Object.keys(Flavors.GROUPS)
      .map(key => [groupTitle(key), all.filter(f => f.group === key)])
      .filter(([, list]) => list.length)
      .map(([title, list]) => h('section', {},
        h('h3', {}, title),
        h('div', { class: 'tiles' }, list.map(f => h('button', { type: 'button', class: 'tile' + (f.hidden ? ' off' : ''), style: `--tone:${f.tone}`, onclick: () => openFlavor(f.id) },
          can(f),
          h('span', {}, f.name),
          f.hidden && h('small', {}, 'skrytá'),
        ))))));
  }

  let editing = null;

  function openFlavor(id, onSaved = null) {
    const f = id ? flavor(id) : null;
    editing = {
      id, onSaved, file: null,
      custom: !f || f.custom,
      image: f?.image || null,
      tone: saved.get(id)?.tone || null,
      brand: f ? f.brand : shelfFilter === 'redbull' && $('add-dialog').open ? 'redbull' : 'monster',
      color: f?.color || Flavors.SWATCHES[Math.floor(Math.random() * Flavors.SWATCHES.length)],
    };
    const used = id ? entries.filter(e => e.flavorId === id).length : 0;
    $('flavor-title').textContent = f ? 'Upravit příchuť' : 'Nová příchuť';
    $('flavor-name').value = f ? f.name : '';
    $('flavor-visible').checked = !f?.hidden;
    $('visible-row').hidden = !f;
    $('flavor-delete').hidden = !(f && f.custom && !used);
    $('flavor-photo').value = '';
    $('cut-row').hidden = true;
    $('flavor-cut').checked = true;
    // značka jde vybrat u vlastní příchutě, a jen když se pije obojí
    $('brand-row').hidden = !editing.custom || (!bullsOn() && editing.brand !== 'redbull');
    document.querySelectorAll('[name="flavor-brand"]').forEach(x => { x.checked = x.value === editing.brand; });
    ['flavor-name-error', 'flavor-photo-error'].forEach(x => { $(x).textContent = ''; });
    $('swatches').replaceChildren(...Flavors.SWATCHES.map((c, i) => h('button', {
      type: 'button', style: `--c:${c}`, 'data-color': c, 'aria-label': `Barva ${i + 1}`,
      onclick: () => { editing.color = c; renderFlavorPreview(); },
    })));
    renderFlavorPreview();
    showDialog('flavor-dialog');
    // na dotyku by hned vyskočila klávesnice přes půl obrazovky
    if (!f && matchMedia('(hover: hover)').matches) $('flavor-name').focus();
  }

  function renderFlavorPreview() {
    const base = editing.custom ? null : Flavors.resolve(editing.id);
    const img = $('flavor-preview');
    const plain = base ? base.fallback : Flavors.blank(editing.color);
    const src = editing.image || (base && !broken.has(base.src) ? base.src : plain);
    img.onerror = () => { if (img.src !== plain) img.src = plain; };
    if (img.src !== src) img.src = src;
    $('flavor-photo-remove').hidden = !editing.image;
    $('color-row').hidden = !editing.custom || Boolean(editing.image);
    $('swatches').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.color === editing.color)));
  }

  async function loadPhoto() {
    const target = editing;
    try {
      const { src, tone, hasPlainBackground } = await Photo.prepare(target.file, $('flavor-cut').checked);
      if (editing !== target) return;
      target.image = src;
      target.tone = tone;
      $('cut-row').hidden = !hasPlainBackground;
      $('flavor-photo-error').textContent = '';
    } catch (err) {
      if (editing !== target) return;
      console.warn(err);
      $('flavor-photo-error').textContent = 'Tenhle soubor nejde otevřít jako obrázek. Zkus JPG, PNG nebo WebP.';
    }
    renderFlavorPreview();
  }

  document.querySelectorAll('[name="flavor-brand"]').forEach(x => x.addEventListener('change', () => { editing.brand = x.value; }));
  $('flavor-name').addEventListener('input', () => { $('flavor-name-error').textContent = ''; });
  $('flavor-photo').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    editing.file = file;
    $('flavor-cut').checked = true;
    loadPhoto();
  });
  $('flavor-cut').addEventListener('change', () => { if (editing.file) loadPhoto(); });
  $('flavor-photo-remove').addEventListener('click', () => {
    editing.image = null;
    editing.tone = null;
    editing.file = null;
    $('flavor-photo').value = '';
    $('cut-row').hidden = true;
    renderFlavorPreview();
  });

  $('flavor-form').addEventListener('submit', async e => {
    e.preventDefault();
    const name = $('flavor-name').value.trim().replace(/\s+/g, ' ');
    if (!name) {
      $('flavor-name-error').textContent = 'Napiš název příchutě.';
      $('flavor-name').focus();
      return;
    }
    const { id, onSaved, custom, image, tone, color, brand } = editing;
    const record = {
      id: id || 'own-' + newId(),
      name, image, tone,
      color: custom ? color : null,
      hidden: id ? !$('flavor-visible').checked : false,
      createdAt: saved.get(id)?.createdAt || Date.now(),
      ...(custom && brand === 'redbull' && { brand }),
    };
    // U vestavěné příchutě si pamatujeme jen to, co se liší.
    if (!custom && name === Flavors.resolve(id).name) record.name = null;
    if (!await guard(async () => { await Db.put('flavors', record); await reload(); })) return;
    $('flavor-dialog').close();
    afterFlavorChange();
    if (onSaved) onSaved(record.id);
    else toast(`Uloženo: ${name}`);
  });

  $('flavor-delete').addEventListener('click', async () => {
    const record = saved.get(editing.id);
    if (!await guard(async () => { await Db.remove('flavors', record.id); await reload(); })) return;
    $('flavor-dialog').close();
    afterFlavorChange();
    toast(`Smazáno: ${record.name}`, {
      label: 'Vrátit zpět',
      run: async () => { if (await guard(async () => { await Db.put('flavors', record); await reload(); })) afterFlavorChange(); },
    });
  });

  function afterFlavorChange() {
    if ($('flavors-dialog').open) renderFlavorList();
    render();
  }

  $('open-flavors').addEventListener('click', () => { renderFlavorList(); showDialog('flavors-dialog'); $('flavor-list').scrollTop = 0; });
  $('new-flavor').addEventListener('click', () => openFlavor(null));

  // ---------- Nastavení ----------

  $('redbull').addEventListener('change', e => {
    bullChoice = e.target.checked ? 'ano' : 'ne';
    remember(BULL_KEY, bullChoice);
    renderSettings();
    // zbytek appky se překreslí, až přepínač dojede
    setTimeout(render, isCalm() ? 0 : 280);
    if (e.target.checked) warmUp();
  });

  function bullNote(on, count) {
    if (!on) return hasBulls() ? 'V\u00a0lednici se nenabízí. Co už je zapsané, zůstává.' : 'Piješ i\u00a0Red\u00a0Bull? Zapni ho a\u00a0přibude do lednice.';
    if (!count) return 'Red\u00a0Bully máš všechny skryté. Zase je ukážeš v\u00a0Příchutích.';
    return `V\u00a0lednici ${plural(count, 'je', 'jsou', 'je')} i\u00a0${count} ${Words.count(count, 'redbull')} a\u00a0${plural(count, 'počítá', 'počítají', 'počítají')} se všude.`;
  }

  let setCans = null;
  function renderSettings() {
    const all = allFlavors().filter(offered), own = all.filter(f => f.custom).length, off = all.filter(f => f.hidden).length;
    $('set-flavors').textContent = [`${all.length - off} v\u00a0lednici`, own && `${own} ${plural(own, 'vlastní', 'vlastní', 'vlastních')}`, off && `${off} ${plural(off, 'skrytá', 'skryté', 'skrytých')}`].filter(Boolean).join(', ');
    // tři nejčastěji pité, a kdo ještě nic nezapsal, uvidí první tři z lednice
    const top = [...new Set([...rankingOf(entries).map(([id]) => flavor(id)), ...all.filter(f => !f.hidden)])].filter(f => !f.missing && offered(f)).slice(0, 3);
    const pictures = top.map(f => f.src).join();
    if (pictures !== setCans) { setCans = pictures; $('set-cans').replaceChildren(...top.map(f => can(f))); }
    const count = all.filter(f => f.brand === 'redbull' && !f.hidden).length, on = bullsOn();
    $('redbull').checked = on;
    $('redbull-can').classList.toggle('off', !on);
    $('redbull-note').textContent = bullNote(on, count);
    if (!$('redbull-can').firstChild) $('redbull-can').append(...[1, 2].map(() => can(flavor('redbull-original'))));
    renderInstall();
    renderBackup();
  }

  // ---------- Telefon ----------

  const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const onWeb = location.protocol.startsWith('http');
  const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  let installer = null;

  // Appka z plochy na iPhonu dostane plochu kratší o proužek s hodinami a zbytek displeje jí systém přidá, jen když
  // je na něj stránka dost dlouhá (chyba iOS, bugs.webkit.org/show_bug.cgi?id=313800). Spodní lišta proto na krátkém
  // kalendáři stála výš než v dlouhém nastavení a pod ní zbyl holý pruh. Stránka je tu tak vždycky vysoká aspoň
  // jako displej (--whole). Kdyby to systém přesto nepochopil, po chvíli se zapne .short, viz style.css.
  // Výška se měří na pozadí, to je natažené přes celou plochu. Jednotky dvh tu počítají i s tím, co chybí.
  const backdrop = document.querySelector('.aura');
  let patience = 0;
  function fitScreen(tries = 0) {
    const root = document.documentElement, { style, classList } = root;
    const set = (name, px) => (px ? style.setProperty(name, `${px}px`) : style.removeProperty(name));
    const tall = installed() && backdrop.offsetHeight || 0;
    clearTimeout(patience);
    // s klávesnicí se plocha může dočasně zmenšit, okna pak potřebují vědět, kolik jí je doopravdy
    if (classList.contains('kb')) { set('--tall', tall); return; }
    const top = parseFloat(getComputedStyle(root).getPropertyValue('--safe-t')) || 0, missing = screen.height - tall;
    const whole = navigator.standalone === true && tall > innerWidth && top > 0 && missing > -3 && missing < top + 30;
    const cut = whole && missing >= top - 3;
    set('--whole', whole && screen.height);
    if (!cut || tries > 13) classList.toggle('short', cut);
    else patience = setTimeout(fitScreen, 50, tries + 1);
    const full = whole && !classList.contains('short');
    set('--tall', full ? screen.height : tall);
    set('--lack', full && cut && missing);
  }
  fitScreen();
  ['resize', 'pageshow'].forEach(type => addEventListener(type, () => fitScreen()));
  // přidání zbytku displeje iPhone jako změnu velikosti okna neohlásí
  if (navigator.standalone === true) new ResizeObserver(() => fitScreen()).observe(backdrop);

  // Návod, jak si appku dát na plochu. Má smysl jen na telefonu a dokud tam není.
  function renderInstall() {
    $('install').hidden = !onWeb || installed() || !matchMedia('(pointer: coarse)').matches;
    $('install-go').hidden = !installer;
    $('install-text').textContent = (isApple
      ? 'V\u00a0Safari klepni na Sdílet a\u00a0pak na Přidat na plochu. Safari samotné může zápisky po čase smazat, appka na ploše si je nechá. '
      : installer ? '' : 'V\u00a0nabídce prohlížeče (tři tečky) vyber Přidat na plochu. ')
      + 'Z\u00a0plochy běží přes celou obrazovku a\u00a0funguje i\u00a0bez internetu.';
  }
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; renderInstall(); });
  addEventListener('appinstalled', () => { installer = null; renderInstall(); });
  $('install-go').addEventListener('click', async () => { await installer?.prompt(); installer = null; renderInstall(); });

  // Díky tomuhle appka na telefonu funguje i bez signálu. Ze souboru na disku to nejde a není to potřeba.
  function goOffline() {
    if (!onWeb || !navigator.serviceWorker) return;
    document.head.append(h('link', { rel: 'manifest', href: 'manifest.webmanifest' }));
    navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(reg => {
      reg.active.postMessage({ pictures: Flavors.list.map(f => Flavors.resolve(f.id)).filter(f => f.src !== f.fallback).map(f => new URL(f.src, location.href).href) });
    }).catch(err => console.warn(err));
  }

  // ---------- Záloha ----------

  // Zapnutím se hned uloží soubor a pak se zápisky každý den ve 3 ráno samy odloží (js/backup.js). Zavřená appka na
  // telefonu nic spustit nemůže, takže se noc dohání při otevření. Mezitím nikdo nic zapsat nemohl, kopie je tedy stejná.
  // Soubor na Androidu a na počítači appka přepisuje sama, iPhone pustí zálohu do Souborů jen na klepnutí.
  const AUTO_KEY = 'monster-zapisnik-zaloha';
  const HOUR = 3;
  // Den, ke kterému patří poslední zálohovací noc: do tří ráno je to ještě ten včerejší.
  const nightKey = () => { const d = new Date(); return d.getHours() < HOUR ? keyOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1)) : todayKey(); };
  // copy = kopie z poslední noci, file = soubor, do kterého se smí psát, sent = co je venku v souboru, trouble = proč zápis nejde
  const night = { on: recall(AUTO_KEY) === 'ano', copy: null, file: null, sent: null, trouble: null, busy: false };
  const isDue = () => night.on && (night.copy?.night ?? night.copy?.day) !== nightKey();
  const packed = (list = entries, flavors = own(), auto = night.on) => Backup.pack(list, flavors, { redbull: bullChoice, rok: celebrated, zaloha: auto });
  const own = () => [...saved.values()];
  const records = n => `${n} ${plural(n, 'zápisek', 'zápisky', 'zápisků')}`;
  const sinceDay = key => {
    return key === todayKey() ? 'z\u00a0dneška' : key === yesterdayKey() ? 'ze včerejška' : `z\u00a0${fmtDate.format(dateOf(key))}`;
  };
  const keep = (key, value) => Backup.put(key, value).catch(err => console.warn(err));
  function markSent(mark) { night.sent = { day: todayKey(), night: nightKey(), mark }; keep('soubor-stav', night.sent); }

  // Kopie z noci. Vrátí true, když vznikla nová. Prázdný zápisník nesmí přepsat zálohu, ve které něco je.
  async function nightly(force = false) {
    if (!night.on || night.busy || !entries.length || (!force && !isDue())) return false;
    night.busy = true;
    try {
      const [list, flavors] = await Promise.all([Db.all('entries'), Db.all('flavors')]);
      if (!list.length) return false;
      const copy = { day: todayKey(), night: nightKey(), count: list.length, text: packed(list, flavors) };
      await Backup.put('kopie', copy);
      night.copy = copy;
      return true;
    } catch (err) {
      console.warn(err);
      return false;
    } finally {
      night.busy = false;
    }
  }

  // Soubor drží krok se zápisky: přepíše se ve 3 ráno a krátce po každé změně, ať v něm po zavření appky nic nechybí.
  let writing = Promise.resolve(), following = 0;
  const toFile = () => (writing = writing.then(async () => {
    if (!night.on || !night.file || !entries.length) return;
    const mark = Backup.mark(entries, own());
    if (!night.trouble && night.sent?.mark === mark && night.sent.night === nightKey()) return;
    const done = await Backup.write(night.file, packed());
    night.trouble = done === 'ok' ? null : done;
    if (done === 'ok') markSent(mark);
    renderBackup();
  }).catch(err => console.warn(err)));
  function followFile() {
    if (!night.file) return;
    clearTimeout(following);
    following = setTimeout(toFile, 1200);
  }

  // Po noci se ozve, jen když je potřeba klepnout: na iPhonu pro uložení do Souborů, jinde když chybí povolení.
  async function dailyBackup() {
    const fresh = await nightly();
    await toFile();
    if (pageNow() === 'settings') renderBackup();
    if (!fresh || openDialogs().length || !$('toast').hidden) return;
    if (night.file) { if (night.trouble) toast('Záloha teď nemůže do souboru.', { label: night.trouble === 'ask' ? 'Povolit' : 'Vybrat soubor', run: fixFile }); }
    else if (night.sent?.mark !== Backup.mark(entries, own())) toast('Dnešní záloha je připravená.', { label: isApple ? 'Uložit do Souborů' : 'Uložit', run: () => saveBackup() });
  }
  async function wakeBackup() {
    try { [night.copy, night.file, night.sent] = (await Promise.all(['kopie', 'soubor', 'soubor-stav'].map(Backup.get))).map(x => x || null); } catch (err) { console.warn(err); }
    if (pageNow() === 'settings') renderBackup();
    await dailyBackup();
  }

  async function fixFile() {
    try {
      if (night.trouble === 'ask') {
        if (await night.file.requestPermission({ mode: 'readwrite' }) !== 'granted') return;
      } else {
        night.file = await Backup.pick();
        keep('soubor', night.file);
      }
    } catch { return; }
    night.trouble = null;
    night.sent = null;
    await toFile();
    if (!night.trouble) toast(`Záloha je zase v\u00a0souboru ${night.file.name}.`);
  }

  $('auto').addEventListener('change', async e => {
    const on = e.target.checked;
    let file = null;
    if (on) {
      // prázdná záloha by mohla přepsat starší plnou, proto ne, dokud není co uložit
      if (!entries.length) { e.target.checked = false; toast('Zatím není co ukládat. Nejdřív něco zapiš, nebo načti starší zálohu.'); return; }
      // Soubor vznikne hned tímhle klepnutím. Bez něj by po ztrátě dat nebylo co načíst, takže se záloha nezapne.
      let saved = true;
      if (Backup.canPick()) try { file = await Backup.pick(); } catch (err) { saved = err.name !== 'AbortError'; if (saved) console.warn(err); }
      if (saved && !file) saved = await saveBackup(true);
      if (!saved) { e.target.checked = false; toast('Soubor se neuložil, záloha zůstává vypnutá.'); return; }
    }
    Object.assign(night, { on, file, trouble: null });
    if (file) night.sent = null;
    remember(AUTO_KEY, on ? 'ano' : 'ne');
    if (on) { await nightly(true); navigator.storage?.persist?.().catch(() => {}); }
    // iPhone ještě zasouvá nabídku na uložení, tak ať je východ měsíce vidět celý
    renderBackup(true, on && !file && isApple ? 400 : 0);
    if (file) keep('soubor', file); else Backup.remove('soubor').catch(() => {});
    toFile();
  });

  // Uložení klepnutím. Musí začít hned v klepnutí, jinak ho iPhone odmítne.
  // turningOn = ukládá se zapnutím zálohy. Vrátí false, když si to člověk rozmyslel.
  async function saveBackup(turningOn = false) {
    const name = night.on || turningOn ? Backup.FILE : `monster-zapisnik-${todayKey()}.json`;
    const file = new File([packed(entries, own(), night.on || turningOn)], name, { type: 'application/json' }), mark = Backup.mark(entries, own());
    const done = () => { if (!night.file) markSent(mark); if (!turningOn) renderBackup(); return true; };
    // Appka na ploše iPhonu soubory stahovat neumí, nabídne místo toho „Uložit do Souborů“.
    if (isApple && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return done(); } catch (err) { if (err.name === 'AbortError') return false; }
    }
    const url = URL.createObjectURL(file);
    h('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast(`Záloha uložena: ${entries.length} ${plural(entries.length, 'záznam', 'záznamy', 'záznamů')}.`);
    return done();
  }
  $('export').addEventListener('click', () => saveBackup());

  function openRestore() {
    const { day, count, text } = night.copy;
    showInfo(`Záloha ${sinceDay(day)}`, {
      tone: '#7f95f0', body: [h('p', {}, `Je v\u00a0ní ${records(count)}. Vrátí zápisky, které se od té doby smazaly nebo změnily. Co přibylo potom, zůstane.`)],
      go: ['Načíst zálohu', () => { $('info-dialog').close(); loadBackup(JSON.parse(text)); }],
    });
  }
  $('auto-go').addEventListener('click', () => (night.trouble ? fixFile() : openRestore()));

  // Hvězdy na kartě: kde leží (v procentech), jak jsou velké a co umí. Rozsvítí se, až k nim noc od měsíce doputuje.
  $('night-sky').append(...[
    [24, 8, 1.6], [33, 5, 1.1], [45, 10, 1.5, 'blink'], [57, 5, 1.1], [66, 11, 2, 'blink'], [76.5, 8, 12, 'big'], [88, 12, 1.3], [96.5, 6, 1.6, 'blink'],
    [97, 45, 1.3], [78, 52, 8, 'big blink'], [91, 55, 1.2], [61, 53, 1.5], [48, 55, 1.1, 'blink'], [33, 53, 1.6], [4, 10, 1.2], [3, 57, 1.5, 'blink'],
    [12, 93, 1.2], [30, 95, 1.6, 'blink'], [52, 94, 1.2], [70, 92, 1.8, 'blink'], [97, 92, 1.3],
  ].map(([x, y, size, kind], i) => h('i', { class: kind, style: `left:${x}%;top:${y}%;--s:${size}px;--o:${[.95, .7, .85][i % 3]};--d:${Math.round(60 + 1.35 * Math.hypot((x - 12) * 3.7, (y - 29) * 1.5))}ms;--t:${1.7 + i * .37 % 1.6}s` })), h('b'));

  // moving = právě se přepnul přepínač, karta se má plynule roztáhnout nebo stáhnout. Při zapnutí z měsíce nejdřív
  // sjede stín (.rising) a noc se od něj rozlije, až když je skoro v úplňku.
  let rising = 0;
  function renderBackup(moving = false, wait = 0) {
    const { on, copy, file, sent, trouble } = night, card = $('night'), foot = $('auto-foot'), glide = moving && !isCalm();
    if (moving === true) {
      clearTimeout(rising);
      rising = 0;
      card.classList.remove('rising');
      if (on && glide) rising = setTimeout(() => {
        card.classList.add('rising');
        rising = setTimeout(() => { rising = 0; renderBackup('night'); }, 640);
      }, wait);
    }
    if (rising) return;
    const row = card.querySelector('.set-row'), words = card.querySelector('.set-text'), high = words.offsetTop;
    // popis se zapnutím zkrátí, tak ať řádek drží výšku a měsíc neposkočí
    if (glide) row.style.minHeight = on ? `${row.offsetHeight}px` : '';
    const below = glide ? [...$('settings').children].slice([...$('settings').children].indexOf(card) + 1).filter(el => el.offsetParent) : [];
    card.style.paddingBottom = card.style.marginBottom = '';
    foot.classList.remove('leaving');
    const was = below.map(el => el.offsetTop), tall = card.offsetHeight;
    $('auto').checked = on;
    card.classList.toggle('on', on);
    card.classList.remove('rising');
    if (moving === 'night') card.querySelector('.moon-ring').animate([{ opacity: 1, scale: .94 }, { opacity: 0, scale: 2.7 }], { duration: 720, easing: 'cubic-bezier(.2, .6, .4, 1)' });
    $('auto-note').textContent = !on ? `Hned uloží soubor a\u00a0každý den ve\u00a03\u00a0ráno ${isApple ? 'připraví nový' : 'ho obnoví'}.` : file ? `Každý den ve\u00a03\u00a0ráno do ${file.name}` : 'Každý den ve\u00a03\u00a0ráno.';
    foot.hidden = !on;
    $('auto-last').textContent = trouble === 'ask' ? 'Do souboru teď nesmím psát, povol to prosím znovu.' : trouble ? 'Do souboru se nepovedlo zapsat. Vyber ho prosím znovu.'
      : copy ? `Poslední je ${sinceDay(copy.day)}, ${records(copy.count)}.` : 'Zatím není co ukládat.';
    $('auto-go').textContent = trouble === 'ask' ? 'Povolit' : trouble ? 'Vybrat' : 'Načíst';
    $('auto-go').hidden = !trouble && !copy;
    const fresh = sent?.mark === Backup.mark(entries, own());
    $('export-title').textContent = isApple ? 'Uložit do Souborů' : 'Uložit zálohu';
    $('export-note').textContent = file ? 'Navíc do dalšího souboru.' : !sent ? (on ? 'Zatím žádná uložená není.' : 'Jeden soubor se vším, co tu máš.') : fresh ? 'Poslední uložená má všechno.' : `Uložená je ${sinceDay(sent.day)}, už v\u00a0ní něco chybí.`;
    $('export').classList.toggle('due', on && !file && !fresh && entries.length > 0);
    $('backup-note').textContent = !on ? 'Zápisky jsou uložené jen v\u00a0tomhle zařízení. Zálohou je zachráníš, když o\u00a0ně přijdeš, a\u00a0přeneseš i\u00a0do jiného telefonu.'
      : `Když je appka ve\u00a03\u00a0ráno zavřená, záloha se udělá hned, jak ji otevřeš.${file ? '' : isApple ? ' Soubor v\u00a0telefonu pak obnovíš jedním klepnutím, bez něj to iPhone nedovolí.' : ' Soubor pak obnovíš jedním klepnutím, bez něj to tenhle prohlížeč nedovolí.'} Kdybys o\u00a0zápisky přišel/a, soubor tady načti a\u00a0pokračuješ dál.`;
    $('import-note').textContent = entries.length ? 'Přidá se k\u00a0tomu, co tu už máš.' : 'Vrátí všechno, co v\u00a0ní je.';
    if (!glide) return;
    const by = card.offsetHeight - tall, pace = { duration: 320, easing: GLIDE };
    const open = { clipPath: 'inset(0 0 0 round 22px)' }, shut = { clipPath: `inset(0 0 ${Math.abs(by)}px round 22px)` };
    if (by > 0) { card.animate([shut, open], pace); foot.animate([{ opacity: 0 }, { opacity: 1 }], pace); }
    if (by < 0) {
      // o kolik je karta nižší, o to zůstane dole natažená, než ji stáhne ořez; okolí s tím už nepočítá
      Object.assign(card.style, { paddingBottom: `${-by}px`, marginBottom: `${by}px` });
      foot.style.setProperty('--foot', `${row.offsetHeight}px`);
      foot.classList.add('leaving');
      foot.hidden = false;
      foot.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, fill: 'forwards' });
      card.animate([open, shut], pace).onfinish = () => {
        if (!foot.classList.contains('leaving')) return;
        card.style.paddingBottom = card.style.marginBottom = '';
        foot.classList.remove('leaving');
        foot.hidden = true;
        foot.getAnimations().forEach(a => a.cancel());
      };
    }
    const sunk = high - words.offsetTop;
    if (sunk) words.animate([{ translate: `0 ${sunk}px` }, { translate: '0 0' }], pace);
    $('auto-note').animate([{ opacity: 0 }, { opacity: 1 }], pace);
    below.forEach((el, i) => { const from = was[i] - el.offsetTop; if (from) el.animate([{ translate: `0 ${from}px` }, { translate: '0 0' }], pace); });
  }

  const text = (v, max) => (typeof v === 'string' && v.trim() ? v.slice(0, max) : null);
  const cleanEntry = e => (e && text(e.id, 80) && text(e.flavorId, 80) && isDateKey(e.date) ? {
    id: e.id, date: e.date, flavorId: e.flavorId,
    price: typeof e.price === 'number' && e.price >= 0 && Number.isFinite(e.price) ? e.price : null,
    createdAt: Number.isFinite(e.createdAt) ? e.createdAt : dateOf(e.date).getTime(),
  } : null);
  const cleanFlavor = f => (f && text(f.id, 80) && (Flavors.isBuiltin(f.id) || text(f.name, 40)) ? {
    id: f.id, name: text(f.name, 40),
    image: typeof f.image === 'string' && /^data:image\/(webp|png|jpeg);base64,/.test(f.image) ? f.image : null,
    color: /^#[0-9a-f]{6}$/i.test(f.color) ? f.color : null,
    tone: /^#[0-9a-f]{6}$/i.test(f.tone) ? f.tone : null,
    hidden: f.hidden === true,
    ...(f.brand === 'redbull' && !Flavors.isBuiltin(f.id) && { brand: 'redbull' }),
    createdAt: Number.isFinite(f.createdAt) ? f.createdAt : Date.now(),
  } : null);

  $('import').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    $('import-error').textContent = '';
    let data = null;
    try { data = JSON.parse(await file.text()); } catch { /* řeší se níž */ }
    e.target.value = '';
    loadBackup(data);
  });

  async function loadBackup(data) {
    if (data?.app !== 'monster-zapisnik' || !Array.isArray(data.entries) || !Array.isArray(data.flavors)) {
      $('import-error').textContent = 'Tohle není záloha z Monster zápisníku. Vyber soubor, který začíná na monster-zapisnik.';
      return;
    }
    const good = data.entries.map(cleanEntry).filter(Boolean);
    let flavors = data.flavors.map(cleanFlavor).filter(Boolean);
    // Balíček obrázků jen doplní kopie plechovek. Vlastní názvy, fotky a skrytí nechá být.
    const isPictures = data.kind === 'pictures';
    if (isPictures) flavors = flavors.filter(f => f.image && !saved.get(f.id)?.image).map(f => ({ ...f, ...saved.get(f.id), image: f.image }));
    const known = new Set(entries.map(x => x.id)), prefs = !isPictures && !entries.length && data.prefs;
    const added = good.filter(x => !known.has(x.id)).length;
    if (!await guard(async () => { await Db.putMany(good, flavors); await reload(); })) return;
    // Prázdný zápisník = zápisky se ztratily. Vrátí se i nastavení, ať se dá pokračovat přesně tam, kde se skončilo.
    if (['ano', 'ne'].includes(prefs?.redbull) && !bullChoice) remember(BULL_KEY, bullChoice = prefs.redbull);
    if (Number.isInteger(prefs?.rok) && prefs.rok > celebrated && prefs.rok <= openYear()) remember(YEAR_KEY, String(celebrated = prefs.rok));
    openPage('home');
    render();
    takeRewards();
    if (isPictures) {
      toast(flavors.length ? `Uložených obrázků: ${flavors.length}.` : 'Tyhle obrázky už tu máš.');
      return;
    }
    const skipped = data.entries.length - good.length;
    toast(`Záloha načtena, nových záznamů: ${added}.${skipped ? ` Poškozených přeskočeno: ${skipped}.` : ''}`,
      prefs?.zaloha && !night.on ? { label: 'Zapnout zálohu', run: () => { openPage('settings'); $('auto').click(); } } : undefined);
  }

  // ---------- Start ----------

  $('plus').addEventListener('click', () => openAdd());
  $('prev-month').addEventListener('click', () => turn(-1));
  $('next-month').addEventListener('click', () => turn(1));
  $('go-today').addEventListener('click', () => go(monthOf(todayKey())));

  // Po návratu do okna načteme změny z jiných panelů a případný nový den.
  let seenDay = todayKey();
  function checkDay() {
    if (seenDay === todayKey()) return false;
    if (monthKey(view.y, view.m) === seenDay.slice(0, 7)) view = monthOf(todayKey());
    seenDay = todayKey();
    if ($('add-dialog').open) setDraftDate(draft.date);
    return true;
  }
  const stamp = () => JSON.stringify([entries, [...saved.values()].map(f => ({ ...f, image: f.image && [f.image.length, f.image.slice?.(-60)] }))]);
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return;
    const was = stamp();
    try { await reload(); } catch { return; }
    // když se mezitím nic nezměnilo, nekreslí se a appka je hned připravená
    if (checkDay() || stamp() !== was || broken.size) render();
    celebrate();
    greetRewards();
    dailyBackup();
  });
  // Půlnoc může přijít i do otevřené appky, hlavně ta silvestrovská.
  setInterval(() => { if (!document.hidden && checkDay()) { render(); celebrate(); } if (isDue()) dailyBackup(); }, 15000);

  // Ikona appky na Androidu nabízí po podržení rovnou zápis.
  function openShortcut() {
    if (location.search !== '?zapsat') return;
    history.replaceState(null, '', location.pathname);
    if (!openDialogs().length) openAdd();
  }

  showPage(history.state?.page);
  reload().then(() => { render(); celebrate(); greetRewards(); openShortcut(); wakeBackup(); setTimeout(warmUp, 600); goOffline(); }, err => {
    console.error(err);
    $('storage-alert').hidden = false;
    $('storage-alert').textContent = 'Prohlížeč tady nedovolí ukládat data, takže by se zápisky ztratily. Otevři appku v běžném (ne anonymním) okně.';
    render();
  });
})();
