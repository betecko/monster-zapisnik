// Wrapped: celý rok jako série obrazovek na celou plochu.
// Všechno se počítá ze zápisků, takže se s každou změnou samo přepočítá.
const Wrapped = tools => {
  const { h, can, flavor, money, drinks, kindOf, isBull, plural, round2, dateOf, isCalm, swipe, svg, MONTHS, MONTHS_SHORT, dialog, open } = tools;

  const WEEKDAYS = ['po', 'út', 'st', 'čt', 'pá', 'so', 'ne'];
  const WEEKDAYS_ON = ['v\u00a0pondělí', 'v\u00a0úterý', 've\u00a0středu', 've\u00a0čtvrtek', 'v\u00a0pátek', 'v\u00a0sobotu', 'v\u00a0neděli'];
  const GREEN = '#a5dc1e', NIGHT = '#0a0d0e', MONITOR = '#06130c', TRACE = '#b9ee35', PAPER = '#eef2ee', DARK = '#0b0f0c';

  const fmtDay = new Intl.DateTimeFormat('cs', { day: 'numeric', month: 'long' });
  const fmtNum = new Intl.NumberFormat('cs', { maximumFractionDigits: 1 });
  const fmtList = new Intl.ListFormat('cs');
  const capital = s => s.charAt(0).toLocaleUpperCase('cs') + s.slice(1);
  const days = n => `${n} ${plural(n, 'den', 'dny', 'dní')}`;
  const mg = n => `${fmtNum.format(n)}\u00a0mg`;

  // ---------- Výpočty ----------

  const dayNumber = key => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const nearDay = (key, by) => { const d = dateOf(key); d.setDate(d.getDate() + by); return d; };
  function range(from, to) {
    if (from.getTime() === to.getTime()) return fmtDay.format(to);
    const start = from.getMonth() === to.getMonth() ? `${from.getDate()}.` : fmtDay.format(from);
    return `${start} až ${fmtDay.format(to)}`;
  }

  function stats(all, year) {
    const list = all.filter(e => e.date.startsWith(`${year}-`));
    const byMonth = Array(12).fill(0), byWeekday = Array(7).fill(0), byDay = new Map(), byFlavor = new Map();
    for (const e of list) {
      byMonth[Number(e.date.slice(5, 7)) - 1]++;
      byWeekday[(dateOf(e.date).getDay() + 6) % 7]++;
      byDay.set(e.date, [...(byDay.get(e.date) || []), e]);
      const f = byFlavor.get(e.flavorId) || { id: e.flavorId, n: 0, priced: 0, spent: 0 };
      f.n++;
      if (e.price !== null) { f.priced++; f.spent = round2(f.spent + e.price); }
      byFlavor.set(e.flavorId, f);
    }
    const ranking = [...byFlavor.values()].sort((a, b) => b.n - a.n || flavor(a.id).name.localeCompare(flavor(b.id).name, 'cs'));

    // nejdelší řada dní za sebou a nejdelší pauza mezi dvěma plechovkami
    const keys = [...byDay.keys()].sort();
    let run = { n: 1, from: keys[0], to: keys[0] }, streak = run, pause = null;
    for (let i = 1; i < keys.length; i++) {
      const gap = dayNumber(keys[i]) - dayNumber(keys[i - 1]) - 1;
      run = gap ? { n: 1, from: keys[i], to: keys[i] } : { ...run, n: run.n + 1, to: keys[i] };
      if (gap && gap > (pause?.n || 0)) pause = { n: gap, from: nearDay(keys[i - 1], 1), to: nearDay(keys[i], -1) };
      if (run.n > streak.n) streak = run;
    }

    const priced = list.filter(e => e.price !== null);
    const mgByMonth = Array(12).fill(0);
    list.forEach(e => { mgByMonth[Number(e.date.slice(5, 7)) - 1] += flavor(e.flavorId).mg; });
    return {
      year, list, n: list.length, kind: kindOf(list), bulls: list.filter(isBull).length, byMonth, byWeekday, byDay, ranking, streak, pause,
      before: all.filter(e => e.date.startsWith(`${year - 1}-`)).length,
      topDay: keys.reduce((best, k) => (byDay.get(k).length > byDay.get(best).length ? k : best), keys[0]),
      priced: priced.length,
      spent: round2(priced.reduce((s, e) => s + e.price, 0)),
      prices: priced.map(e => e.price),
      mgByMonth, mg: mgByMonth.reduce((a, b) => a + b, 0),
      guessed: list.some(e => { const f = flavor(e.flavorId); return f.custom || f.missing; }),
    };
  }

  // Tmavé, nebo bílé písmo podle toho, co je na dané barvě líp čitelné.
  function inkOn(hex) {
    const [r, g, b] = [1, 3, 5].map(i => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
    return .2126 * r + .7152 * g + .0722 * b > .179 ? DARK : '#ffffff';
  }

  const indexesOfMax = list => { const max = Math.max(...list); return list.map((n, i) => (n === max ? i : -1)).filter(i => i >= 0); };
  const also = names => (names.length ? ` Stejně ${plural(names.length, 'je na tom', 'jsou na tom', 'jsou na tom')} ${fmtList.format(names)}.` : '');

  const joke = text => h('p', { class: 'quip' }, text);

  // ---------- Obrazovky ----------
  // Každá vrací: bg = barva pozadí, el = obsah, say = text pro čtečku.
  // mount = co má běžet, dokud obrazovka existuje, begin = co se děje už během proměny, enter = co se má stát
  // po ní. Všechny vrací, jak to zase vypnout. data-m = co se při proměně mění v co: big, title nebo note.

  const intro = s => () => ({
    bg: GREEN, name: 'intro', say: `Tvůj rok ${s.year} v plechovkách. ${Quips.intro(s)}`,
    el: [
      h('div', { class: 'words' }, h('h2', { 'data-m': 'title' }, 'Tvůj rok v\u00a0plechovkách'), joke(Quips.intro(s))),
      h('p', { class: 'digits', 'data-m': 'big', 'aria-hidden': 'true' }, h('span', {}, String(s.year).slice(0, 2)), h('span', {}, String(s.year).slice(2))),
      h('div', { class: 'parade' }, s.ranking.slice(0, 7).map((f, i) => can(flavor(f.id), { style: `--i:${i}` }))),
    ],
  });

  const wall = s => () => {
    // plechovka Monsteru má půl litru, Red Bullu čtvrt
    const size = { monster: 'Při půllitrových plechovkách', redbull: 'Při čtvrtlitrových plechovkách', mix: 'Po půl litru Monsteru a\u00a0čtvrt litru Red\u00a0Bullu' }[s.kind];
    const facts = [
      `${size} to dělá ${fmtNum.format((s.n - s.bulls) / 2 + s.bulls / 4)}\u00a0l.`,
      Quips.stack(s),
      s.before > 0 && `V\u00a0roce ${s.year - 1} to bylo ${s.before}.`,
    ].filter(Boolean);
    const rolls = !isCalm() && s.n > 4;
    const number = h('b', { class: 'count' + (rolls ? ' rolls' : ''), 'data-m': 'big' }, String(s.n));
    const box = h('div', { class: 'wall', 'aria-hidden': 'true' }, s.list.map((e, i) => can(flavor(e.flavorId), { style: `--d:${Math.round(i * Math.min(24, 1300 / s.n))}ms` })));
    // Každá plechovka je jeden zápis. Zeď se přizpůsobí místu i počtu.
    const fit = () => {
      const w = box.clientWidth, height = box.clientHeight;
      if (!w || !height) return;
      let cols = 1;
      while (cols < s.n && Math.ceil(s.n / cols) * (w / cols) * 2.5 > height) cols++;
      box.style.setProperty('--w', `${Math.floor(Math.min(w / cols, height * .26) * 100) / 100}px`);
    };
    return {
      bg: NIGHT, name: 'total', say: `${s.n} ${drinks(s.list)} v roce ${s.year}. ${facts.join(' ')} ${Quips.total(s)}`,
      el: [
        h('div', { class: 'words', style: `--len:${String(s.n).length}` },
          h('h2', {}, number, h('span', { 'data-m': 'title' }, `${drinks(s.list)} v\u00a0roce ${s.year}`)),
          facts.map(f => h('p', { 'data-m': 'note' }, f)),
          joke(Quips.total(s))),
        box,
      ],
      mount() {
        fit();
        const watch = new ResizeObserver(fit);
        watch.observe(box);
        return () => watch.disconnect();
      },
      // číslo nabíhá, zatímco plechovky přilétají na zeď
      begin: rolls && (() => {
        let frame = 0;
        const t0 = performance.now();
        const tick = now => {
          const p = Math.min(1, Math.max(0, now - t0 - 260) / 1300);
          number.textContent = String(Math.round(s.n * (1 - (1 - p) ** 3)));
          if (p < 1) frame = requestAnimationFrame(tick);
        };
        number.textContent = '0';
        frame = requestAnimationFrame(tick);
        return () => { cancelAnimationFrame(frame); number.textContent = String(s.n); };
      }),
    };
  };

  const favourite = s => () => {
    const top = s.ranking[0], f = flavor(top.id);
    // co slovo, to řádek, jen Red Bull zůstane pohromadě
    const words = f.name.replace(/^Red Bull /, 'Red\u00a0Bull ').split(/ +/);
    const tied = s.ranking.slice(1).filter(x => x.n === top.n).map(x => flavor(x.id).name);
    const share = Math.round(top.n / s.n * 100);
    const canvas = h('canvas', { 'aria-hidden': 'true' });
    const note = s.n === 1 ? Words.say(`Jediný zapsaný {monster} roku ${s.year}.`, s.kind) : `${top.n}× z\u00a0${s.n}, to je ${share}\u00a0%.${tied.length > 3 ? ` Stejně je na tom dalších ${tied.length} příchutí.` : also(tied)}`;
    return {
      bg: f.tone, name: 'favourite', say: `Nejčastější příchuť: ${f.name}. ${note} ${Quips.favourite(s)}`,
      el: [
        canvas,
        h('div', { class: 'words', style: `--len:${Math.max(...words.map(w => w.length))};--lines:${words.length}` },
          h('p', { class: 'lead', 'data-m': 'title' }, 'Nejčastější příchuť'),
          h('h2', { 'data-m': 'big' }, words.map(w => h('span', {}, w))),
          h('p', { 'data-m': 'note' }, note),
          joke(Quips.favourite(s))),
        h('div', { class: 'big' }, can(f)),
      ],
      enter() {
        const fizz = Fizz(canvas, isCalm);
        fizz.tint('#ffffff');
        fizz.start();
        return () => fizz.stop();
      },
    };
  };

  const podium = s => () => {
    const top = s.ranking.slice(0, 5), max = top[0].n;
    const rest = s.ranking.length - top.length;
    return {
      bg: PAPER, name: 'podium', say: `Pořadí příchutí: ${top.map(x => `${flavor(x.id).name} ${x.n}`).join(', ')}. ${Quips.podium(s)}`,
      el: [
        h('div', { class: 'words' },
          h('h2', { 'data-m': 'big' }, 'Pořadí příchutí'),
          h('p', { 'data-m': 'note' }, rest ? `Pět nejčastějších z\u00a0celkem ${s.ranking.length}.` : `Jiné se v\u00a0roce ${s.year} nepily.`),
          joke(Quips.podium(s))),
        h('ol', { class: 'steps' }, top.map((x, i) => {
          const f = flavor(x.id);
          return h('li', { style: `--i:${i};--v:${(x.n / max).toFixed(3)};--c:${f.tone};--k:${inkOn(f.tone)}` },
            can(f), h('span', { class: 'step' }, h('b', {}, String(x.n))), h('span', { class: 'who' }, f.name));
        })),
      ],
    };
  };

  // Monster proti Red Bullu: jeden plakát, dvě strany. Šířka podle toho, kdo má kolik, ale i poražený se musí vejít.
  const isBullish = id => flavor(id).brand === 'redbull';
  const duel = s => () => {
    const claws = s.n - s.bulls, top = bull => flavor(s.ranking.find(x => isBullish(x.id) === bull).id);
    const title = claws === s.bulls ? 'Remíza' : `Vyhrál ${claws > s.bulls ? 'Monster' : 'Red\u00a0Bull'}`;
    const note = claws === s.bulls ? 'Rok rozdělený přesně napůl.' : `${Math.round(Math.max(claws, s.bulls) / s.n * 100)}\u00a0% roku patřilo ${claws > s.bulls ? 'Monsteru' : 'Red\u00a0Bullu'}.`;
    const side = (name, n, f) => h('div', { class: n * 2 > s.n ? 'win' : n * 2 < s.n ? 'lose' : null, style: `--len:${Math.max(2, String(n).length)}` }, h('p', {}, h('b', {}, String(n)), name), can(f));
    return {
      bg: NIGHT, name: 'duel', say: `Monster proti Red Bullu: ${claws} ku ${s.bulls}. ${title}. ${note} ${Quips.duel(s)}`,
      el: [
        h('div', { class: 'words' }, h('p', { class: 'lead', 'data-m': 'title' }, 'Monster proti Red\u00a0Bullu'), h('h2', { 'data-m': 'big' }, title), h('p', { 'data-m': 'note' }, note), joke(Quips.duel(s))),
        h('div', { class: 'versus', 'aria-hidden': 'true', style: `--a:${Math.min(.66, Math.max(.34, claws / s.n)).toFixed(3)}` }, side('Monster', claws, top(false)), side('Red\u00a0Bull', s.bulls, top(true))),
      ],
    };
  };

  const calendar = s => () => {
    const best = indexesOfMax(s.byMonth), most = s.byMonth[best[0]];
    const note = `${most} ${drinks(s.list.filter(e => Number(e.date.slice(5, 7)) - 1 === best[0]))} za jeden měsíc.${also(best.slice(1).map(m => MONTHS[m]))}`;
    const cells = MONTHS.map((name, m) => {
      const count = new Date(s.year, m + 1, 0).getDate();
      return h('div', { class: 'row' + (m === best[0] ? ' best' : ''), style: `--i:${m}` },
        h('span', { class: 'lab' }, name),
        h('span', { class: 'strip' }, Array.from({ length: count }, (_, d) => {
          const list = s.byDay.get(`${s.year}-${String(m + 1).padStart(2, '0')}-${String(d + 1).padStart(2, '0')}`);
          if (!list) return h('i', {});
          // Víc plechovek za den: políčko se rozdělí na barvy
          const tones = list.slice(0, 4).map(e => flavor(e.flavorId).tone);
          const stops = tones.map((c, i) => `${c} ${Math.round(i / tones.length * 100)}% ${Math.round((i + 1) / tones.length * 100)}%`);
          return h('i', { class: 'on', style: `background:${tones.length > 1 ? `linear-gradient(${stops.join(',')})` : tones[0]}`, title: `${fmtDay.format(new Date(s.year, m, d + 1))}: ${list.map(e => flavor(e.flavorId).name).join(', ')}` });
        })),
        h('b', {}, s.byMonth[m] ? String(s.byMonth[m]) : ''));
    });
    return {
      bg: NIGHT, name: 'calendar', say: `Nejsilnější měsíc: ${MONTHS[best[0]]}. ${note} ${Quips.calendar(s, best[0])}`,
      el: [
        h('div', { class: 'words' }, h('p', { class: 'lead', 'data-m': 'title' }, 'Nejsilnější měsíc'), h('h2', { 'data-m': 'big' }, capital(MONTHS[best[0]])), h('p', { 'data-m': 'note' }, note), joke(Quips.calendar(s, best[0]))),
        h('div', { class: 'grid', 'aria-hidden': 'true' }, cells),
      ],
    };
  };

  const rhythm = (s, bg) => () => {
    const best = indexesOfMax(s.byWeekday), max = s.byWeekday[best[0]];
    const most = s.byDay.get(s.topDay), top = most.length;
    const facts = [
      s.streak.n > 1 && ['Nejdelší řada', `${days(s.streak.n)} za sebou`, range(dateOf(s.streak.from), dateOf(s.streak.to))],
      s.pause && ['Nejdelší pauza', days(s.pause.n), range(s.pause.from, s.pause.to)],
      top > 1 && ['Nejvíc za den', `${top} ${drinks(most)}`, fmtDay.format(dateOf(s.topDay))],
    ].filter(Boolean);
    const title = `Nejčastěji ${WEEKDAYS_ON[best[0]]}`;
    return {
      bg, name: 'rhythm', say: `${title}. ${facts.map(f => f.join(' ')).join(', ')}. ${Quips.rhythm(s, best[0])}`,
      el: [
        h('div', { class: 'words' }, h('h2', { 'data-m': 'big' }, title), best.length > 1 && h('p', { 'data-m': 'note' }, `Stejně často i ${fmtList.format(best.slice(1).map(i => WEEKDAYS_ON[i]))}.`), joke(Quips.rhythm(s, best[0]))),
        h('div', { class: 'week', 'aria-hidden': 'true' }, s.byWeekday.map((n, i) => h('div', { class: i === best[0] ? 'best' : null, style: `--v:${(n / max).toFixed(3)};--i:${i}` }, h('b', {}, String(n)), h('i', {}), h('span', {}, WEEKDAYS[i])))),
        facts.length > 0 && h('dl', {}, facts.map(([label, value, when]) => h('div', {}, h('dt', {}, label), h('dd', {}, h('b', {}, value), when)))),
      ],
    };
  };

  const receipt = (s, bg) => () => {
    const lines = s.ranking.filter(x => x.priced).sort((a, b) => b.spent - a.spent);
    const shown = lines.length > 7 ? lines.slice(0, 6) : lines;
    const others = lines.slice(shown.length);
    const missing = s.n - s.priced;
    const low = Math.min(...s.prices), high = Math.max(...s.prices);
    const notes = [
      `Průměrně ${money(round2(s.spent / s.priced))} za kus.`,
      low !== high && `Nejlevnější stál ${money(low)}, nejdražší ${money(high)}.`,
      missing && `U\u00a0${missing} ${plural(missing, 'kusu', 'kusů', 'kusů')} cena chybí, takže to ve skutečnosti bylo víc.`,
    ].filter(Boolean);
    const row = (name, n, sum) => h('li', {}, h('span', {}, name), h('span', {}, `${n}×`), h('span', {}, money(sum)));
    return {
      bg, name: 'receipt', say: `${Words.say('Za {monstery}', s.kind)} ${money(s.spent)}. ${notes.join(' ')} ${Quips.receipt(s)}`,
      el: [
        h('div', { class: 'words', style: `--len:${money(s.spent).length}` }, h('p', { class: 'lead', 'data-m': 'title' }, Words.say('Za {monstery} padlo', s.kind)), h('h2', { 'data-m': 'big' }, money(s.spent)), notes.map(n => h('p', { 'data-m': 'note' }, n)), joke(Quips.receipt(s))),
        h('div', { class: 'paper', 'aria-hidden': 'true' }, h('div', { class: 'slip' },
          h('p', {}, 'Monster zápisník'),
          h('p', {}, `1. 1. až 31. 12. ${s.year}`),
          h('ul', {}, shown.map(x => row(flavor(x.id).name, x.priced, x.spent)),
            others.length > 0 && row(`Ostatní (${others.length})`, others.reduce((a, x) => a + x.priced, 0), round2(others.reduce((a, x) => a + x.spent, 0)))),
          h('p', { class: 'sum' }, h('span', {}, 'Celkem'), h('span', {}, money(s.spent))),
          h('p', { class: 'bye' }, 'Děkujeme, na shledanou zítra.'))),
      ],
    };
  };

  // Kofein jako srdeční monitor: každý měsíc je jeden tep, čím víc kofeinu, tím vyšší. Měsíc bez plechovky je rovná čára.
  const BEAT = 100, TALL = 300, REST = 232;
  function heartbeat(levels) {
    const point = (x, y) => `${x.toFixed(1)} ${(REST - y).toFixed(1)}`;
    return levels.map((v, i) => {
      const at = (x, y) => point(i * BEAT + x, y), bump = (from, to, y) => `L${at(from, 0)}Q${at((from + to) / 2, y * 2)} ${at(to, 0)}`;
      return v ? `${bump(14, 30, 7 + 8 * v)}L${at(37, 0)}L${at(42, -9)}L${at(50, 34 + 176 * v)}L${at(58, -16 - 32 * v)}L${at(64, 0)}${bump(70, 90, 10 + 16 * v)}L${at(BEAT, 0)}` : `L${at(BEAT, 0)}`;
    }).reduce((a, b) => a + b, `M${point(0, 0)}`);
  }

  const caffeine = s => () => {
    const most = Math.max(...s.mgByMonth), best = s.mgByMonth.indexOf(most), total = mg(s.mg);
    // espresso má 80 mg a dospělému nevadí 400 mg denně (EFSA), dvacetikoruna váží 8,43 g (ČNB)
    const cups = Math.round(s.mg / 80), limit = Math.round(s.mg / 400), coins = Math.round(s.mg / 8430);
    const like = `To je jako ${cups === 1 ? 'jedno' : fmtNum.format(cups)} ${plural(cups, 'espresso', 'espressa', 'espress')}.`;
    const facts = [
      limit > 1 && `Při bezpečném maximu 400\u00a0mg denně by to dospělému stačilo na ${days(limit)}.`,
      s.guessed ? 'Vlastní příchutě se počítají jako běžná plechovka.'
        : coins > 0 && `Čistého prášku by bylo ${fmtNum.format(s.mg / 1000)}\u00a0g, asi jako ${coins === 1 ? 'jedna' : coins} ${plural(coins, 'dvacetikoruna', 'dvacetikoruny', 'dvacetikorun')}.`,
    ].filter(Boolean);
    const path = heartbeat(s.mgByMonth.map(x => x / most));
    return {
      bg: MONITOR, name: 'caffeine', say: `Kofein za rok ${s.year}: ${total}. ${[like, ...facts, `Nejvíc ${MONTHS[best]}, ${mg(most)}.`, Quips.caffeine(s)].join(' ')}`,
      el: [
        h('div', { class: 'words', style: `--len:${total.length}` },
          h('p', { class: 'lead', 'data-m': 'title' }, `Kofein za rok ${s.year}`), h('h2', { 'data-m': 'big' }, total),
          h('p', { class: 'like', 'data-m': 'note' }, like), facts.map(f => h('p', { 'data-m': 'note' }, f)), joke(Quips.caffeine(s))),
        h('div', { class: 'ecg', 'aria-hidden': 'true' },
          h('div', { class: 'ecg-screen' },
            // okénko jede doprava a čára v něm proti němu, takže stojí na místě a postupně se kreslí
            h('div', { class: 'ecg-view' },
              h('div', { class: 'ecg-ink' }, svg(`<svg viewBox="0 0 ${BEAT * 12} ${TALL}" preserveAspectRatio="none"><path class="glow" d="${path}"/><path d="${path}"/></svg>`)),
              h('i', { class: 'ecg-head' })),
            h('i', { class: 'ecg-sweep' }),
            h('b', { class: 'ecg-top', style: `--m:${best}` }, mg(most))),
          h('div', { class: 'ecg-months' }, MONTHS_SHORT.map((name, m) => h('span', { class: m === best ? 'best' : null }, name)))),
      ],
    };
  };

  const summary = (s, options) => () => {
    const top = flavor(s.ranking[0].id);
    const best = indexesOfMax(s.byMonth)[0];
    const facts = [
      ['Diagnóza', Quips.verdict(s)],
      ['Nejsilnější měsíc', capital(MONTHS[best])],
      s.priced > 0 && ['Utraceno', money(s.spent)],
      ['Kofein', mg(s.mg)],
      s.streak.n > 1 && ['Nejdelší řada', days(s.streak.n)],
      s.kind === 'mix' ? ['Monster proti Red\u00a0Bullu', `${s.n - s.bulls} : ${s.bulls}`] : ['Různých příchutí', String(s.ranking.length)],
    ].filter(Boolean);
    return {
      bg: NIGHT, name: 'summary', tone: top.tone, say: `Souhrn roku ${s.year}: ${s.n} ${drinks(s.list)}, nejčastěji ${top.name}. Diagnóza: ${Quips.verdict(s)}. ${Quips.finish}`,
      el: [
        h('div', { class: 'poster' },
          h('div', { class: 'face' }, h('h2', {}, `Wrapped ${s.year}`), h('p', {}, h('b', { 'data-m': 'big' }, String(s.n)), drinks(s.list)), can(top)),
          h('div', { class: 'back' },
            h('ol', {}, s.ranking.slice(0, 5).map(x => h('li', { style: `--c:${flavor(x.id).tone}` }, h('span', {}, flavor(x.id).name), h('b', {}, `${x.n}×`)))),
            h('dl', {}, facts.map(([label, value]) => h('div', {}, h('dt', {}, label), h('dd', {}, value)))))),
        h('div', { class: 'finish' },
          h('p', {}, Quips.finish, options.live && ' Když dneska ještě něco zapíšeš, Wrapped se přepočítá.'),
          h('div', {},
            h('button', { type: 'button', class: 'btn', onclick: () => show(0, { fresh: true }) }, 'Přehrát znovu'),
            options.next && h('button', { type: 'button', class: 'btn go', onclick: () => { dialog.close(); options.next.run(); } }, options.next.label))),
      ],
    };
  };

  // ---------- Proměny ----------
  // Co se mezi dvěma sousedními obrazovkami promění v co. Texty se řeší pro všechny stejně, tady jsou obrázky.
  // a, b = obrazovky, m = nástroje z morph.js. Časy jsou části celé proměny.

  const morphs = s => {
    const all = (slide, what) => [...slide.box.querySelectorAll(what)], one = (slide, what) => slide.box.querySelector(what);
    // rovnoměrný výběr, ať jich nelétá víc, než telefon stíhá
    const some = (list, max) => (list.length <= max ? list : Array.from({ length: max }, (_, i) => list[Math.floor(i * list.length / max)]));
    const screen = () => ({ x: stage.clientWidth / 2, y: stage.clientHeight / 2, w: stage.clientWidth, h: stage.clientHeight, r: 0 });
    const tone = id => flavor(id).tone;

    // každý zápis a kousek políčka, který mu v kalendáři patří
    function cells(slide) {
      const strips = all(slide, '.strip'), order = new Map();
      return some(s.list.map(e => {
        const list = s.byDay.get(e.date), k = order.get(e.date) || 0;
        order.set(e.date, k + 1);
        return { e, k, of: Math.min(4, list.length), el: strips[Number(e.date.slice(5, 7)) - 1].children[Number(e.date.slice(8)) - 1] };
      }).filter(c => c.k < c.of), 130).map(c => ({ ...c, box: m => m.part(m.rect(c.el), c.k, c.of, true) }));
    }
    // Plochy v barvách příchutí se rozpadnou na jednotlivé dny; from = Map: příchuť → plocha.
    // Když je v jedné ploše příchutí víc, key(zápis) řekne, do které patří, a kousky se do svých barev teprve prolnou.
    function shatter(slide, m, from, key = null) {
      const of = c => (key ? key(c.e) : c.e.flavorId), list = cells(slide).filter(c => from.has(of(c))), size = new Map(), used = new Map();
      list.forEach(c => size.set(of(c), (size.get(of(c)) || 0) + 1));
      list.forEach((c, i) => {
        const id = of(c), k = used.get(id) || 0, t = .22 * i / list.length;
        used.set(id, k + 1);
        const piece = m.part(from.get(id), k, size.get(id));
        const flight = m.fly(m.tile(tone(c.e.flavorId)), { ...piece, w: piece.w + .6 }, c.box(m), { t0: t, t1: t + .74, into: m.low });
        if (key) m.fade(flight, 0, 1, 0, .16);
      });
      m.fade(one(slide, '.grid'), 0, 1, .55, .95);
    }
    // pruhy (nebo políčka) se roztáhnou a složí z nich list: účtenka nebo plakát
    function unfold(from, m, sheet, color) {
      const box = m.tilted(sheet);
      from.forEach(({ el, box: at, ink, alpha = 1 }, i) => {
        const strip = m.part(box, i, from.length), start = at || m.rect(el), when = { t0: .02 * i, t1: .7 + .02 * i, into: m.low };
        strip.w += 2;
        m.fade(m.fly(m.tile(color), start, strip, when), 0, 1, 0, .34);
        m.fade(m.fly(m.tile(ink), start, strip, when), alpha, 0, .06, .5);
      });
    }
    const columns = slide => all(slide, '.week i').map(el => ({ el, ink: getComputedStyle(el).backgroundColor, alpha: Number(getComputedStyle(el).opacity) }));
    const daysOf = (slide, m) => cells(slide).map(c => ({ box: c.box(m), ink: tone(c.e.flavorId) }));
    // klidová čára monitoru
    const flat = (slide, m) => { const box = m.rect(one(slide, '.ecg-screen')); return { ...box, y: box.y + box.h * (REST / TALL - .5), h: 3 }; };
    // kopie, která se cestou objeví a zase ztratí
    function flash(m, color, from, to, [t0, t1], [in0, in1], [out0, out1]) {
      const core = m.tile(color), shell = h('div', {}, core);
      core.style.height = '100%';
      core.style.borderRadius = 'inherit';
      m.fade(core, 1, 0, out0, out1);
      m.fade(m.fly(shell, from, to, { t0, t1, into: m.low }), 0, 1, in0, in1);
      return shell;
    }
    // kousky minulé obrazovky spadnou do klidové čáry a z ní se zleva doprava rozeběhnou tepy
    function revive(from, b, m) {
      const line = flat(b, m), STEADY = [0, 0, 1, 1];
      from.forEach(({ el, box, ink, alpha = 1 }, i) => {
        const strip = m.part(line, i, from.length), start = box || m.rect(el), t0 = .02 * i, t1 = .5 + .01 * i;
        strip.w += 2;
        flash(m, TRACE, start, strip, [t0, t1], [.08, .4], [.6, .9]);
        m.fade(m.fly(m.tile(ink), start, strip, { t0, t1, into: m.low }), alpha, 0, .1, .42);
      });
      m.track(one(b, '.ecg-view'), { transform: 'translateX(-100%)' }, { transform: 'none' }, .44, .98, STEADY);
      m.track(one(b, '.ecg-ink'), { transform: 'translateX(100%)' }, { transform: 'none' }, .44, .98, STEADY);
      m.fade(one(b, '.ecg-head'), 1, 0, .9, 1);
      m.fade(one(b, '.ecg-months'), 0, 1, .5, .8);
      m.fade(one(b, '.ecg-top'), 0, 1, .84, 1);
      m.fade(b.back, 0, 1, 0, .6);
    }
    // plakát se rozevře z čáry
    function poster(slide, m, from) {
      const el = one(slide, '.poster'), to = m.rect(el);
      m.track(el, { transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) rotate(${from.r}deg) scale(${from.w / to.w}, ${from.h / to.h})` }, { transform: 'none' }, 0, .74);
      m.fade(el, 0, 1, .16, .5);
      m.fade(one(slide, '.finish'), 0, 1, .68, 1);
    }

    return {
      // řada plechovek se rozmnoží na celou zeď
      'intro>total'(a, b, m) {
        const parade = all(a, '.parade img').map(m.pic), order = s.ranking.slice(0, 7).map(f => f.id);
        const cans = some(all(b, '.wall img').map((el, i) => ({ el, i, from: order.indexOf(s.list[i].flavorId) })), 48);
        cans.map((c, k) => ({ ...c, t: .28 * k / cans.length })).sort((x, y) => x.from - y.from).forEach(({ el, i, from, t }) => {
          const flight = m.fly(m.copy(el), parade[from < 0 ? i % parade.length : from], m.pic(el), { t0: t, t1: t + .7 });
          if (from < 0) m.fade(flight, 0, 1, t + .1, t + .4);
        });
        m.fade(b.back, 0, 1, 0, .6);
        m.fade(one(a, '.parade'), 1, 0, 0, .22);
        m.fade(one(b, '.wall'), 0, 1, .74, .98);
      },

      // všechny plechovky nejčastější příchutě se slijí do jedné velké a od ní se rozlije barva
      'total>favourite'(a, b, m) {
        const top = s.ranking[0].id, wall = all(a, '.wall img'), hero = m.pic(one(b, '.big img')), { w, h: tall } = screen();
        const cans = some(wall.filter((_, i) => s.list[i].flavorId === top), 26).map(el => ({ el, box: m.pic(el) }));
        const far = c => Math.hypot(c.box.x - hero.x, c.box.y - hero.y);
        cans.sort((x, y) => far(y) - far(x));
        const reach = 2 * Math.hypot(Math.max(hero.x, w - hero.x), Math.max(hero.y, tall - hero.y));
        const pool = m.fly(m.tile(b.bg), { ...hero, w: 2, h: 2, r: 0 }, { ...hero, w: reach, h: reach, r: 0 }, { t0: .12, t1: .8, into: m.low, max: 460 });
        pool.style.borderRadius = '50%';
        m.fade(pool, 1, 0, .84, 1);
        m.fade(b.back, 0, 1, .7, .82);
        cans.forEach(({ el, box }, i) => {
          const last = i === cans.length - 1, t = .16 * i / cans.length;
          const flight = m.fly(m.copy(el), box, last ? hero : { ...hero, w: hero.w * .6, h: hero.h * .6 }, { t0: last ? .04 : t, t1: last ? .84 : t + .58 });
          if (!last) m.fade(flight, 1, 0, t + .46, t + .58);
        });
        m.fade(one(a, '.wall'), 1, 0, 0, .34);
        m.fade(one(b, '.big'), 0, 1, .8, 1);
      },

      // barva celé obrazovky se stáhne do prvního pruhu a ostatní z něj vyjedou
      'favourite>podium'(a, b, m) {
        const bars = all(b, '.step').map(m.rect), cans = all(b, '.steps img'), hero = one(a, '.big img');
        const when = k => ({ t0: .26 + .035 * k, t1: .84 + .035 * k });
        for (let k = bars.length - 1; k > 0; k--) {
          m.fade(m.fly(m.tile(tone(s.ranking[k].id)), bars[0], bars[k], { ...when(k), into: m.low }), 0, 1, .3, .42);
          m.fade(m.fly(m.copy(cans[k]), m.pic(cans[0]), m.pic(cans[k]), when(k)), 0, 1, .4, .6);
        }
        const glow = h('div', { class: a.back.className, style: a.back.getAttribute('style') });
        glow.style.zIndex = '';
        const card = m.tile(a.bg);
        card.style.borderRadius = glow.style.borderRadius = '26px';
        m.fly(card, screen(), bars[0], { t1: .72, into: m.low });
        m.fade(m.fly(glow, screen(), bars[0], { t1: .72, into: m.low }), 1, 0, .1, .6);
        m.hide(a.back);
        m.fly(m.copy(hero), m.pic(hero), m.pic(cans[0]), { t1: .76 });
        m.fade(one(a, '.big'), 1, 0, 0, .16);
        m.fade(one(b, '.steps'), 0, 1, .74, 1);
      },

      // každý pruh se rozpadne na dny, kdy se ta příchuť pila
      'podium>calendar'(a, b, m) {
        const bars = all(a, '.step');
        shatter(b, m, new Map(bars.map((el, i) => [s.ranking[i].id, m.rect(el)])));
        m.fade(b.back, 0, 1, 0, .6);
        m.fade(one(a, '.steps'), 1, 0, 0, .28);
      },
      // každý pruh si vybere stranu: Monstery doleva, Red Bully doprava
      'podium>duel'(a, b, m) {
        const steps = all(a, '.step'), cans = all(a, '.steps img'), side = i => (isBullish(s.ranking[i].id) ? 1 : 0);
        all(b, '.versus > div').forEach((zone, z) => {
          const mine = steps.map((_, i) => i).filter(i => side(i) === z), box = m.rect(zone), hero = m.pic(zone.querySelector('img'));
          mine.forEach((i, k) => m.fly(m.tile(tone(s.ranking[i].id)), m.rect(steps[i]), m.part(box, k, mine.length, true), { t0: .04 * i, t1: .66 + .04 * i, into: m.low }));
          // nejpitější z každé značky přeletí, a když mezi pěti nejčastějšími není, prostě se objeví
          if (mine.length) m.fly(m.copy(cans[mine[0]]), m.pic(cans[mine[0]]), hero, { t0: .04 * mine[0], t1: .84 });
        });
        m.fade(b.back, 0, 1, 0, .6);
        m.fade(one(a, '.steps'), 1, 0, 0, .28);
        m.fade(one(b, '.versus'), 0, 1, .72, 1);
      },
      // obě strany plakátu se rozpadnou na dny
      'duel>calendar'(a, b, m) {
        const zones = all(a, '.versus > div').map(m.rect);
        shatter(b, m, new Map([[false, zones[0]], [true, zones[1]]]), isBull);
        m.fade(b.back, 0, 1, 0, .6);
        m.fade(one(a, '.versus'), 1, 0, 0, .3);
      },
      // jediná příchuť stupně nemá, na dny se rozpadne rovnou celá obrazovka
      'favourite>calendar'(a, b, m) {
        shatter(b, m, new Map([[s.ranking[0].id, screen()]]));
        m.hide(a.back);
        m.track(one(a, '.big'), { transform: 'none' }, { transform: 'scale(.3)' }, 0, .6);
        m.fade(one(a, '.big'), 1, 0, .2, .5);
      },

      // dny se naskládají do sloupců podle dne v týdnu
      'calendar>rhythm'(a, b, m) {
        const bars = all(b, '.week i').map(m.rect), list = cells(a), size = Array(7).fill(0), used = Array(7).fill(0);
        const day = c => (dateOf(c.e.date).getDay() + 6) % 7;
        // příchuť, která má stejnou barvu jako pozadí, by na něm nebyla vidět
        const paint = id => (tone(id) === b.bg ? `color-mix(in srgb, ${b.bg} 74%, ${inkOn(b.bg)})` : tone(id));
        list.forEach(c => { size[day(c)]++; });
        list.forEach((c, i) => {
          const d = day(c), t = .24 * i / list.length, piece = m.part(bars[d], size[d] - 1 - used[d]++, size[d], true);
          m.fade(m.fly(m.tile(paint(c.e.flavorId)), c.box(m), { ...piece, h: piece.h + .6 }, { t0: t, t1: t + .64 }), 1, 0, .78, 1);
        });
        m.fade(b.back, 0, 1, .04, .66);
        m.fade(one(a, '.grid'), 1, 0, 0, .32);
        m.fade(one(b, '.week'), 0, 1, .66, .92);
        all(b, 'dl').forEach(el => m.fade(el, 0, 1, .6, .95));
      },

      // sloupce se roztáhnou a je z nich papír
      'rhythm>receipt'(a, b, m) {
        unfold(columns(a), m, one(b, '.paper'), '#fdfdf8');
        m.fade(b.back, 0, 1, 0, .6);
        [one(a, '.week'), ...all(a, 'dl')].forEach(el => m.fade(el, 1, 0, 0, .22));
        all(a, '.week i').forEach(m.hide);
        m.fade(one(b, '.paper'), 0, 1, .62, .94);
      },
      'calendar>receipt'(a, b, m) {
        unfold(daysOf(a, m), m, one(b, '.paper'), '#fdfdf8');
        m.fade(b.back, 0, 1, 0, .6);
        m.fade(one(a, '.grid'), 1, 0, 0, .3);
        m.fade(one(b, '.paper'), 0, 1, .62, .94);
      },

      // papír, sloupce nebo dny spadnou do klidové čáry monitoru
      'receipt>caffeine'(a, b, m) {
        revive([{ box: m.tilted(one(a, '.paper')), ink: '#fdfdf8' }], b, m);
        m.fade(one(a, '.paper'), 1, 0, 0, .12);
      },
      'rhythm>caffeine'(a, b, m) {
        revive(columns(a), b, m);
        [one(a, '.week'), ...all(a, 'dl')].forEach(el => m.fade(el, 1, 0, 0, .22));
        all(a, '.week i').forEach(m.hide);
      },
      'calendar>caffeine'(a, b, m) {
        revive(daysOf(a, m), b, m);
        m.fade(one(a, '.grid'), 1, 0, 0, .3);
      },

      // tep se uklidní do rovné čáry a ta se rozevře do plakátu
      'caffeine>summary'(a, b, m) {
        const line = flat(a, m);
        flash(m, TRACE, line, m.rect(one(b, '.poster')), [0, .74], [0, .14], [.24, .5]).style.borderRadius = '22px';
        [one(a, '.ecg-view'), one(a, '.ecg-top'), one(a, '.ecg-months')].forEach(el => m.fade(el, 1, 0, 0, .24));
        m.fade(b.back, 0, 1, 0, .6);
        poster(b, m, line);
      },
    };
  };

  // ---------- Přehrávání ----------

  const root = dialog.querySelector('.wr'), stage = dialog.querySelector('.wr-stage');
  const [back, forth, progress, live] = ['.wr-prev', '.wr-next', '.wr-progress', '.wr-say'].map(x => dialog.querySelector(x));
  let deck = [], recipes = {}, at = 0, running = null, ready = null, pull = null, soon = 0;
  const made = new Map();

  // Obrazovky leží na sobě a jedna se proměňuje v druhou (viz morph.js). Sousední se staví předem
  // a čekají schované pod tou, která je zrovna vidět, takže se při klepnutí nic nestaví.
  function make(i) {
    if (made.has(i)) return made.get(i);
    const { bg, name, el, say, tone, mount, begin, enter } = deck[i]();
    const look = `--bg:${bg};--on:${inkOn(bg)};--tone:${tone || bg}`;
    const box = h('section', { class: `slide s-${name}`, style: look }, el), back = h('div', { class: `bg b-${name}`, style: look });
    box.inert = true;
    stage.append(back, box);
    const slide = { i, name, box, back, bg, say, begin, enter, unmount: mount?.(), leave: null, busy: 0, seen: isCalm() };
    box.classList.toggle('done', slide.seen);
    // každý obrázek stačí připravit jednou, i když je na zdi stokrát
    const images = new Map([...box.querySelectorAll('img')].map(img => [img.src, img]));
    images.forEach(img => img.decode?.().catch(() => {}));
    made.set(i, slide);
    return slide;
  }
  function drop(slide) {
    slide.leave?.();
    slide.unmount?.();
    slide.box.remove();
    slide.back.remove();
    made.delete(slide.i);
  }
  function clear() {
    clearTimeout(soon);
    [running?.morph, pull?.morph, ready].forEach(m => m?.stop());
    running = pull = ready = null;
    [...made.values()].forEach(drop);
  }

  // V klidu je navrchu ta, na kterou se kouká, a připravené leží pod ní.
  function rest() {
    for (const { i, box, back } of made.values()) {
      box.style.transform = '';
      back.style.zIndex = i === at ? 2 : 0;
      box.style.zIndex = i === at ? 3 : 1;
    }
  }

  // Připraví proměnu obrazovky from v obrazovku to. Pro cestu zpátky je to stejná proměna pozpátku.
  function change(from, to) {
    const flip = to.i < from.i, [a, b] = flip ? [to, from] : [from, to];
    const recipe = recipes[`${a.name}>${b.name}`], m = Morph(stage, flip, el => el === from.back || from.box.contains(el));
    m.to = to;
    m.low.style.zIndex = 0;
    m.sky.style.zIndex = 1;
    // bez vlastního receptu se obrázky rozjedou až po proměně nadpisů, stejně jako na první obrazovce
    if (recipe || to.seen) to.box.classList.add('done');

    const find = (s, role) => [...s.box.querySelectorAll(`[data-m="${role}"]`)];
    const [bigA, bigB, titleA, titleB] = [find(a, 'big')[0], find(b, 'big')[0], find(a, 'title')[0], find(b, 'title')[0]];
    if (to.begin && !to.seen) m.swap(bigA, bigB, 0, .7); else m.words(bigA, bigB);
    if (titleA && titleB) m.swap(titleA, titleB); else m.notes([titleA].filter(Boolean), [titleB].filter(Boolean));
    m.notes(find(a, 'note'), find(b, 'note'));
    m.sticker(a.box.querySelector('.quip'), b.box.querySelector('.quip'));
    a.box.querySelectorAll('canvas').forEach(el => m.fade(el, 1, 0, 0, .3));
    b.box.querySelectorAll('canvas').forEach(el => m.fade(el, 0, 1, .7, 1));
    if (recipe) recipe(a, b, m);
    else {
      m.fade(b.back, 0, 1, 0, .7);
      pictures(a).forEach(el => m.fade(el, 1, 0, 0, .4));
      pictures(b).forEach(el => m.fade(el, 0, 1, .5, 1));
    }
    return m.build();
  }
  // Rozjede proměnu, nejradši tu připravenou. Zatím stojí na začátku, dál ji vede prst, nebo se přehraje.
  function begin(from, to) {
    if (ready?.to !== to) forget();
    const m = ready || change(from, to), [a, b] = to.i < from.i ? [to, from] : [from, to];
    ready = null;
    [[a.back, 2], [b.back, 3], [m.low, 4], [a.box, 5], [b.box, 6], [m.sky, 7]].forEach(([el, z]) => { el.style.zIndex = z; });
    m.start();
    return m;
  }
  function forget() {
    if (ready && !ready.to.seen) ready.to.box.classList.remove('done');
    ready?.stop();
    ready = null;
  }
  // Co bude potřeba příště, se chystá v klidu: nejdřív sousední obrazovky a potom proměna do té další.
  function prepare() {
    clearTimeout(soon);
    soon = setTimeout(() => {
      [at + 1, at - 1].forEach(i => { if (deck[i]) make(i); });
      rest();
      const now = made.get(at), next = made.get(at + 1);
      if (next && !isCalm()) soon = setTimeout(() => { if (!running && !pull && !ready) ready = change(now, next); }, Math.max(250, now.busy - performance.now()));
    }, 300);
  }
  const pictures = s => [...s.box.children].filter(el => !el.matches('.words, canvas, [data-m]'));

  function run(morph, land) {
    const me = { morph, end() { if (running !== me) return; running = null; morph.stop(); rest(); land?.(); } };
    running = me;
    return me;
  }

  function show(i, { fresh = false } = {}) {
    running?.end();
    if (i < 0 || i >= deck.length) return;
    const old = made.get(at);
    if (old && i === at) return;
    clearTimeout(soon);
    if (fresh) { forget(); if (made.has(i)) drop(made.get(i)); }
    const next = make(i), held = pull?.other === next ? pull : null;
    if (!held) pull?.morph?.stop();
    pull = null;
    at = i;
    if (old) {
      if (old.box.contains(document.activeElement)) root.focus({ preventScroll: true });
      old.box.classList.remove('now');
      old.box.inert = true;
    }
    next.box.classList.add('now');
    next.box.inert = false;

    const land = () => {
      if (old) {
        old.leave?.();
        old.leave = null;
        old.box.classList.replace('live', 'done');
        next.box.classList.add('said');
      }
      if (!next.seen && !next.box.classList.contains('done')) {
        next.box.classList.add('live');
        next.busy = performance.now() + Math.max(0, ...next.box.getAnimations({ subtree: true }).map(x => x.effect.getComputedTiming().endTime).filter(Number.isFinite));
      }
      const stop = [next.leave, next.enter?.()];
      next.leave = () => stop.forEach(x => x?.());
      next.seen = true;
      [...made.values()].filter(s => Math.abs(s.i - at) > 1).forEach(drop);
      prepare();
    };
    if (!old || isCalm()) { held?.morph?.stop(); forget(); rest(); land(); }
    else {
      const morph = held?.morph || begin(old, next), me = run(morph, land);
      if (!held && !next.seen && next.begin) {
        next.leave = next.begin();
        next.busy = performance.now() + 1600;
      }
      morph.play(held?.t || 0, () => me.end());
    }

    root.style.setProperty('--on', inkOn(next.bg));
    root.style.setProperty('--bg', next.bg);
    document.documentElement.style.setProperty('--wr', next.bg);
    // vždycky nový pásek, viz .wr-top ve wrapped.css
    dialog.querySelector('.wr-top')?.remove();
    dialog.append(h('i', { class: 'wr-top', 'aria-hidden': 'true', style: `background:${next.bg}` }));
    live.textContent = next.say;
    root.dataset.at = i;
    back.disabled = i === 0;
    forth.disabled = i === deck.length - 1;
    progress.querySelectorAll('button').forEach((b, n) => { b.classList.toggle('done', n <= i); b.setAttribute('aria-current', String(n === i)); });
  }
  const move = by => show(at + by);

  // Tahem se proměna přetáčí prstem. Na začátku a na konci se obrazovka jen kousek natáhne.
  function drag(px) {
    if (!pull) running?.end();
    clearTimeout(soon);
    const dir = px < 0 ? 1 : -1, now = made.get(at), p = Math.min(1, Math.max(0, Math.abs(px) - 10) / innerWidth);
    if (pull?.dir !== dir) {
      pull?.morph?.stop();
      rest();
      const other = deck[at + dir] ? make(at + dir) : null;
      pull = { dir, other, morph: other && !isCalm() ? begin(now, other) : null };
    }
    pull.t = 1 - (1 - p) ** 1.6;
    if (pull.morph) pull.morph.seek(pull.t);
    else if (!pull.other) now.box.style.transform = `translateX(${Math.round(-dir * p * innerWidth * .2)}px)`;
  }
  function release(way) {
    if (!pull) return;
    const { dir, t, other, morph } = pull, now = made.get(at);
    if (other && way === -dir) { show(at + dir); return; }
    pull = null;
    if (morph) {
      const me = run(morph, () => { if (!other.seen) other.box.classList.remove('done'); prepare(); });
      morph.back(t, () => me.end());
      return;
    }
    const from = now.box.style.transform;
    rest();
    prepare();
    if (from && !isCalm()) now.box.animate([{ transform: from }, { transform: 'none' }], { duration: 200, easing: 'ease-out' });
  }

  back.addEventListener('click', () => move(-1));
  forth.addEventListener('click', () => move(1));
  swipe(stage, { onMove: drag, onEnd: release });
  stage.addEventListener('click', e => {
    if (e.defaultPrevented || e.target.closest('button')) return;
    move(e.clientX < innerWidth * .3 ? -1 : 1);
  });
  dialog.addEventListener('keydown', e => {
    const onButton = e.target.closest('button');
    const by = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1, ' ': onButton ? 0 : 1, Enter: onButton ? 0 : 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    move(by);
  });
  dialog.addEventListener('close', clear);
  // otočení telefonu všechno posune, připravená proměna by letěla jinam
  addEventListener('resize', () => {
    if (!dialog.open || pull) return;
    running?.end();
    forget();
    prepare();
  });

  // options.live = rok ještě neskončil, options.next = tlačítko do nového roku
  function play(all, year, options = {}) {
    const s = stats(all, year);
    if (!s.n) return;
    const tones = s.ranking.map(x => flavor(x.id).tone);
    recipes = morphs(s);
    deck = [
      intro(s),
      wall(s),
      favourite(s),
      s.ranking.length > 1 && podium(s),
      s.kind === 'mix' && duel(s),
      calendar(s),
      s.n > 2 && rhythm(s, tones[1] || GREEN),
      s.priced > 0 && receipt(s, tones[2] || '#cfe6f2'),
      caffeine(s),
      summary(s, options),
    ].filter(Boolean);
    progress.replaceChildren(...deck.map((_, i) => h('button', { type: 'button', 'aria-label': `Obrazovka ${i + 1} z ${deck.length}`, onclick: () => show(i) })));
    clear();
    open();
    show(0);
    root.focus({ preventScroll: true });
  }

  return { play, stats };
};
