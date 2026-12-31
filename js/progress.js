// Postup: XP, levely, výzvy, víčka a sbírka.
// Nic z toho se neukládá, všechno se počítá ze zápisků. Když se zápis smaže
// nebo přenese zálohou do jiného telefonu, postup vždycky sedí.
//
// Schválně se tu neodměňuje pití na množství: XP je nejvýš za dva kusy denně,
// za to se dají získat i za pauzy.
const Progress = (() => {
  const XP = { entry: 10, perDay: 2, price: 5, taste: 30, dryWeek: 25, dryWeeksMax: 4 };

  const LEVELS = [
    'Voda s\u00a0bublinkami', 'První lok', 'Otevřené víčko', 'Ranní rozjezd', 'Noční směna', 'Stálé místo v\u00a0lednici',
    'Motor na volnoběh', 'Tři hodiny spánku', 'Osmý den v\u00a0týdnu', 'Energetická krize', 'Vlastní elektrárna', 'Jaderný reaktor', 'Legenda lednice',
  ];
  // kolik XP stojí postup z levelu na další
  const stepOf = level => 100 + (level - 1) * 70;

  const DAY = 864e5;
  const pad = n => String(n).padStart(2, '0');
  const dayNo = key => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d) / DAY; };
  const keyOfNo = n => new Date(n * DAY).toISOString().slice(0, 10);
  const weekday = key => (dayNo(key) + 3) % 7; // 0 = pondělí
  const SUGAR_FREE = new Set(['zero-sugar', 'lando-norris', 'vr46-zero', 'top-speed', 'zero-vanilla-shot', 'zero-strawberry-shot', 'absolutely-zero', 'redbull-zero', 'redbull-sugarfree', 'redbull-pink']);

  // ---------- Výzvy ----------
  // Každý měsíc tři: jedna na ochutnávání, jedna na zapisování, jedna na pauzu.
  // run(m) vrací, kolik je splněno. m je souhrn měsíce, viz monthOf.
  // Slova ve složených závorkách se mění podle toho, co se pije (js/words.js). mix = text, když se míchají značky.

  const TASTING = [
    { id: 'new', title: 'Něco nového', text: 'Ochutnej příchuť, kterou ještě nemáš ve sbírce.', goal: 1, run: m => m.firsts },
    { id: 'three', title: 'Tři barvy', text: 'Vystřídej za měsíc tři různé příchutě.', goal: 3, run: m => m.flavors.size },
    { id: 'zero', title: 'Bez cukru', text: 'Dej si jeden bez cukru.', goal: 1, run: m => m.list.filter(e => m.isSugarFree(e.flavorId)).length },
    { id: 'classic', title: 'Zpátky ke kořenům', text: 'Dej si obyčejný Original.', mix: 'Dej si obyčejný Original. Jestli od Monsteru, nebo od Red\u00a0Bullu, je na tobě.', goal: 1, run: m => m.list.filter(e => ['original', 'redbull-original'].includes(e.flavorId)).length },
  ];
  const WRITING = [
    { id: 'prices', title: 'Účetní uzávěrka', text: 'Zapiš cenu u tří {monsterů}.', goal: 3, run: m => m.list.filter(e => e.price !== null).length },
    { id: 'deal', title: 'Lov na slevy', text: 'Sežeň {monster} do 35\u00a0Kč.', goal: 1, run: m => m.list.filter(e => e.price !== null && e.price <= 35).length },
    { id: 'monday', title: 'První pomoc', text: 'Přežij jedno pondělí s\u00a0{monsterem}.', goal: 1, run: m => m.list.filter(e => weekday(e.date) === 0).length },
  ];
  const RESTING = [
    { id: 'pause5', title: 'Pět dní klidu', text: 'Dej si pět dní v\u00a0kuse bez {monsteru}.', goal: 5, unit: 'dní', run: m => m.pause },
    { id: 'pause7', title: 'Suchý týden', text: 'Vydrž sedm dní v\u00a0kuse bez {monsteru}.', goal: 7, unit: 'dní', run: m => m.pause },
    { id: 'weekend', title: 'Víkend pro ledviny', text: 'Nech celý jeden víkend bez {monsteru}.', goal: 1, run: m => m.dryWeekends },
  ];
  const CHALLENGE_XP = 40;

  // ---------- Víčka ----------
  // count(s) vrací, kolik z goal je hotovo. tone = barva víčka, sign = co je na něm.

  const bullsOf = (...names) => s => names.filter(x => s.tasted.has(`redbull-${x}`)).length;
  const BADGES = [
    { id: 'first', name: 'První psssst', text: 'Zapiš první {monster}.', goal: 1, xp: 20, tone: '#a5dc1e', sign: '1', count: s => s.n },
    { id: 'ten', name: 'Desítka', text: 'Měj v\u00a0zápisníku deset {monsterů}.', goal: 10, xp: 30, tone: '#a5dc1e', sign: '10', count: s => s.n },
    { id: 'fifty', name: 'Půlstovka', text: 'Měj v\u00a0zápisníku padesát {monsterů}.', goal: 50, xp: 60, tone: '#ffa01f', sign: '50', count: s => s.n },
    { id: 'hundred', name: 'Stovka', text: 'Měj v\u00a0zápisníku sto {monsterů}.', goal: 100, xp: 100, tone: '#e8bf3f', sign: '100', count: s => s.n },

    { id: 'taste5', name: 'Ochutnávka', text: 'Ochutnej pět různých příchutí.', goal: 5, xp: 30, tone: '#1fb2f5', sign: 'can', count: s => s.tasted.size },
    { id: 'taste12', name: 'Degustační menu', text: 'Ochutnej dvanáct různých příchutí.', goal: 12, xp: 60, tone: '#fb5f83', sign: 'cans', count: s => s.tasted.size },
    { id: 'taste22', name: 'Vybraný jazýček', text: 'Ochutnej dvacet dva různých příchutí.', goal: 22, xp: 100, tone: '#8e62dc', sign: 'star', count: s => s.tasted.size },
    { id: 'classic', name: 'Klasika komplet', text: 'Ochutnej celou řadu Monster Energy.', group: 'classic', xp: 60, tone: '#6fdc1f', sign: 'check' },
    { id: 'ultra', name: 'Ultra komplet', text: 'Ochutnej celou řadu Ultra.', group: 'ultra', xp: 80, tone: '#cfe6f2', sign: 'check' },
    { id: 'juiced', name: 'Juiced komplet', text: 'Ochutnej celou řadu Juiced a\u00a0Punch.', group: 'juiced', xp: 80, tone: '#ffa01f', sign: 'check' },

    { id: 'dry7', name: 'Suchý týden', text: 'Dej si sedm dní pauzu.', goal: 7, unit: 'dní', xp: 40, tone: '#58c4c0', sign: 'drop', count: s => s.longestPause },
    { id: 'dry14', name: 'Detox', text: 'Dej si čtrnáct dní pauzu.', goal: 14, unit: 'dní', xp: 70, tone: '#4aa2ee', sign: 'drop', count: s => s.longestPause },
    { id: 'dry30', name: 'Klášterní režim', text: 'Dej si třicet dní pauzu.', goal: 30, unit: 'dní', xp: 120, tone: '#cfe6f2', sign: 'moon', count: s => s.longestPause },
    { id: 'calm', name: 'Zlatá střední cesta', text: 'Měj celý měsíc, ve kterém je od jednoho do osmi {monsterů}.', goal: 1, xp: 50, tone: '#e8bf3f', sign: 'scale', count: s => s.calmMonths },

    { id: 'love', name: 'Srdcovka', text: 'Dej si desetkrát stejnou příchuť.', goal: 10, xp: 40, tone: '#f04fae', sign: 'heart', count: s => s.mostOfOne },
    { id: 'early', name: 'Ranní ptáče', text: 'Zapiš {monster} mezi pátou a\u00a0osmou ráno.', goal: 1, xp: 20, tone: '#ffd91a', sign: 'sun', count: s => s.early },
    { id: 'owl', name: 'Noční sova', text: 'Zapiš {monster} mezi půlnocí a\u00a0čtvrtou.', goal: 1, xp: 20, tone: '#6f56e8', sign: 'moon', count: s => s.late },
    { id: 'monday', name: 'Pondělní záchranka', text: 'Přežij s\u00a0{monsterem} pět pondělků.', goal: 5, xp: 30, tone: '#e5262f', sign: 'cross', count: s => s.mondays },
    { id: 'deal', name: 'Slevový radar', text: 'Sežeň {monster} pod 30\u00a0Kč.', goal: 1, xp: 30, tone: '#a5dc1e', sign: 'percent', count: s => s.under30 },
    { id: 'pump', name: 'Benzinka po půlnoci', text: 'Dej za jeden {monster} 60\u00a0Kč nebo víc.', goal: 1, xp: 20, tone: '#e0283a', sign: 'coin', count: s => s.over60 },
    { id: 'ledger', name: 'Daňová evidence', text: 'Zapiš cenu u\u00a0dvaceti {monsterů}.', goal: 20, xp: 40, tone: '#e3c48f', sign: 'coin', count: s => s.priced },
    { id: 'own', name: 'Vlastní etiketa', text: 'Přidej svoji příchuť a\u00a0zapiš ji.', goal: 1, xp: 30, tone: '#ff9a80', sign: 'plus', count: s => s.own },
    { id: 'eve', name: 'Silvestrovský přípitek', text: 'Zapiš {monster} na Silvestra.', goal: 1, xp: 30, tone: '#ffe022', sign: 'star', count: s => s.eves },
    { id: 'year', name: 'Rok v\u00a0zápisníku', text: 'Měj první a\u00a0poslední zápis aspoň rok od sebe.', goal: 365, unit: 'dní', xp: 100, tone: '#aebbc6', sign: 'check', count: s => s.span },

    // Za Red Bully. Dokud si je člověk v nastavení nezapne, appka o nich mlčí (brand). XP za získaná ale zůstávají.
    { id: 'wings', brand: 'redbull', name: 'Křídla', text: 'Zapiš první Red\u00a0Bull.', goal: 1, xp: 20, tone: '#5b97ff', sign: 'wings', count: s => s.bulls },
    { id: 'double', brand: 'redbull', name: 'Dvojí život', text: 'Dej si v\u00a0jednom týdnu Monster i\u00a0Red\u00a0Bull.', goal: 1, xp: 40, tone: '#e8bf3f', sign: 'swap', count: s => s.bothWeeks },
    { id: 'blue', brand: 'redbull', name: 'Modré období', text: 'Ochutnej Red\u00a0Bull Blue, Sea Blue a\u00a0Ice.', goal: 3, xp: 50, tone: '#2fa0e0', sign: 'brush', count: bullsOf('blue', 'sea-blue', 'ice') },
    { id: 'light', brand: 'redbull', name: 'Lehká váha', text: 'Ochutnej Red\u00a0Bull Zero, Sugarfree a\u00a0Pink.', goal: 3, xp: 50, tone: '#ec85ba', sign: 'feather', count: bullsOf('zero', 'sugarfree', 'pink') },
    { id: 'redbull', brand: 'redbull', name: 'Red\u00a0Bull komplet', text: 'Ochutnej celou řadu Red\u00a0Bull.', group: 'redbull', xp: 80, tone: '#3567e0', sign: 'check' },
    { id: 'draw', brand: 'redbull', name: 'Remíza', text: 'Zakonči měsíc remízou: stejně Monsterů jako Red\u00a0Bullů, aspoň dva od každého.', goal: 1, xp: 60, tone: '#aebbc6', sign: '2:2', count: s => s.draws },
  ];

  // ---------- Tajná víčka ----------
  // Za monstery, které se u nás neprodávají, a poslední tři za Red Bully. Dokud je člověk nemá, vidí jen otazník
  // a nápovědu (hint). U zahraničních se počítají různé příchutě, ne kusy. s.abroad = ochutnané zahraniční: [{ id, from }]

  const abroad = test => s => s.abroad.filter(test).length;
  const SECRETS = [
    { id: 'smuggler', name: 'Pašerák', text: 'Zapiš monster, který se u nás neprodává.', hint: 'V\u00a0českém regálu na něj nenarazíš.', goal: 1, xp: 100, tone: '#ffbe22', sign: 'box', count: abroad(() => true) },
    { id: 'border', name: 'Nákupy za hranicemi', text: 'Zapiš monster, který mají u\u00a0sousedů v\u00a0Německu nebo v\u00a0Polsku.', hint: 'Někdy stačí zajet k\u00a0sousedům.', goal: 1, xp: 80, tone: '#ff8a2b', sign: 'car', count: abroad(f => /Německo|Polsko/.test(f.from)) },
    { id: 'java', name: 'Kafe s\u00a0drápy', text: 'Zapiš kávový Java Monster nebo Killer Brew.', hint: 'Voní to po ránu a\u00a0má to drápy.', goal: 1, xp: 80, tone: '#d9a54a', sign: 'cup', count: abroad(f => /^(java|killer)-/.test(f.id)) },
    { id: 'tea', name: 'Čaj o\u00a0páté', text: 'Zapiš čajový Rehab nebo Dragon Ice Tea.', hint: 'Britská královna by byla v\u00a0šoku.', goal: 1, xp: 80, tone: '#9ccb2b', sign: 'leaf', count: abroad(f => /^(rehab|dragon)-/.test(f.id)) },
    { id: 'tokyo', name: 'Zásilka z\u00a0Tokia', text: 'Zapiš monster, který mají jen v\u00a0Japonsku.', hint: 'Slunce tam vychází dřív než tady.', goal: 1, xp: 120, tone: '#f4494f', sign: 'sun', count: abroad(f => f.from === 'Japonsko') },
    { id: 'rio', name: 'Karneval v\u00a0Riu', text: 'Zapiš monster, který mají jen v\u00a0Brazílii.', hint: 'Hledej draka na plechovce, nebo aspoň sambu.', goal: 1, xp: 120, tone: '#3fc465', sign: 'flag', count: abroad(f => f.from === 'Brazílie') },
    { id: 'july', name: 'Čtvrtého července', text: 'Zapiš Ultra Red White & Blue Razz.', hint: 'Hvězdy, pruhy a\u00a0bublinky.', goal: 1, xp: 80, tone: '#5c86f2', sign: 'star', count: abroad(f => f.id === 'ultra-razz') },
    { id: 'dubai', name: 'Influencer', text: 'Zapiš Java Dubai Chocolate.', hint: 'Na tuhle čokoládu se stály fronty.', goal: 1, xp: 80, tone: '#d8dc6a', sign: 'bar', count: abroad(f => f.id === 'java-dubai-chocolate') },
    { id: 'reserve', name: 'Soukromá sbírka', text: 'Ochutnej dvě různé příchutě z\u00a0řady Reserve.', hint: 'Některé plechovky jsou jen pro vyvolené. A\u00a0jedna nestačí.', goal: 2, xp: 100, tone: '#ff9a3c', sign: 'gem', count: abroad(f => f.id.startsWith('reserve-')) },
    { id: 'customs', name: 'Celní prohlídka', text: 'Ochutnej pět různých monsterů, které se u nás neprodávají.', hint: 'Na celnici už by si tě pamatovali.', goal: 5, xp: 150, tone: '#8e62dc', sign: 'case', count: abroad(() => true) },
    { id: 'diplomat', name: 'Diplomatický kufr', text: 'Ochutnej dvanáct různých monsterů, které se u nás neprodávají.', hint: 'Tohle se do příručního zavazadla nevejde.', goal: 12, xp: 250, tone: '#1fb2f5', sign: 'globe', count: abroad(() => true) },

    { id: 'betrayal', brand: 'redbull', name: 'Zrada', text: 'Zapiš Red\u00a0Bull po deseti Monsterech v\u00a0řadě.', hint: 'Tvoje Monstery se to dozví jako poslední.', goal: 1, xp: 60, tone: '#f4494f', sign: 'broken', count: s => s.betrayals },
    { id: 'return', brand: 'redbull', name: 'Návrat domů', text: 'Zapiš Monster po pěti Red\u00a0Bullech v\u00a0řadě.', hint: 'Zelené světlo v\u00a0lednici na tebe pořád čeká.', goal: 1, xp: 60, tone: '#a5dc1e', sign: 'home', count: s => s.returns },
    { id: 'icarus', brand: 'redbull', name: 'Ikaros', text: 'Zapiš Red\u00a0Bull mezi polednem a\u00a0jednou.', hint: 'Křídla z\u00a0vosku nemají ráda polední slunce.', goal: 1, xp: 60, tone: '#ffbe22', sign: 'sun', count: s => s.noonBulls },
  ].map(b => ({ ...b, secret: true }));

  // ---------- Výpočty ----------

  function challengesOf(y, m) {
    const n = y * 12 + m;
    return [TASTING[(n * 3 + 1) % TASTING.length], WRITING[n % WRITING.length], RESTING[(n * 2 + 1) % RESTING.length]];
  }

  // Dny bez monsteru se počítají, až když celé uplynou. Dnešek ještě ne.
  function monthOf(y, m, list, firstIds, isSugarFree, today, start) {
    const from = Date.UTC(y, m, 1) / DAY, to = Date.UTC(y, m + 1, 0) / DAY, now = dayNo(today);
    const drunk = new Set(list.map(e => dayNo(e.date)));
    let run = 0, pause = 0, dryWeekends = 0;
    for (let d = Math.max(from, start); d <= Math.min(to, now - 1); d++) {
      run = drunk.has(d) ? 0 : run + 1;
      pause = Math.max(pause, run);
      if ((d + 3) % 7 === 6 && run >= 2 && d - 1 >= from) dryWeekends++;
    }
    return { list, flavors: new Set(list.map(e => e.flavorId)), firsts: list.filter(e => firstIds.has(e.id)).length, isSugarFree, pause, dryWeekends };
  }

  // entries = zápisky, catalog = [{ id, group, brand, official, from }], today = klíč dneška, kind = jak se tomu říká (words.js).
  // Zahraniční (from) stojí mimo sbírku. Red Bully se počítají, i když je má člověk zrovna vypnuté, ať XP neskáčou.
  function of(entries, catalog, today, kind = 'monster') {
    const list = [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
    const group = new Map(catalog.map(f => [f.id, f.group]));
    const bullIds = new Set(catalog.filter(f => f.brand === 'redbull').map(f => f.id)), isBull = e => bullIds.has(e.flavorId);
    const official = catalog.filter(f => f.official && !f.from);
    const isSugarFree = id => group.get(id) === 'ultra' || id.startsWith('ultra-') || SUGAR_FREE.has(id);

    const perDay = new Map(), perMonth = new Map(), byFlavor = new Map(), firstIds = new Set();
    let entryXp = 0;
    for (const e of list) {
      const day = (perDay.get(e.date) || 0) + 1;
      perDay.set(e.date, day);
      if (day <= XP.perDay) entryXp += XP.entry;
      if (e.price !== null) entryXp += XP.price;
      const f = byFlavor.get(e.flavorId);
      if (f) { f.n++; f.last = e.date; } else { byFlavor.set(e.flavorId, { n: 1, first: e.date, last: e.date }); firstIds.add(e.id); entryXp += XP.taste; }
      perMonth.set(e.date.slice(0, 7), [...(perMonth.get(e.date.slice(0, 7)) || []), e]);
    }

    // pauzy mezi zápisky a od posledního zápisku do včerejška
    const days = [...perDay.keys()].map(dayNo), now = dayNo(today);
    let longestPause = 0, pauseXp = 0;
    days.forEach((d, i) => {
      const gap = Math.max(0, (days[i + 1] ?? now) - d - 1);
      longestPause = Math.max(longestPause, gap);
      pauseXp += Math.min(XP.dryWeeksMax, Math.floor(gap / 7)) * XP.dryWeek;
    });

    const hourOf = e => (e.date === localKey(e.createdAt) ? new Date(e.createdAt).getHours() : -1);
    const priced = list.filter(e => e.price !== null);
    const thisMonth = today.slice(0, 7);
    const home = official.filter(f => byFlavor.has(f.id)), foreign = catalog.filter(f => f.from && byFlavor.has(f.id));
    const s = {
      n: list.length, tasted: new Set([...home, ...foreign].map(f => f.id)), abroad: foreign, longestPause,
      calmMonths: [...perMonth].filter(([key, l]) => key < thisMonth && l.length <= 8 && dayNo(list[0].date) <= dayNo(`${key}-01`) + 6).length,
      mostOfOne: Math.max(0, ...[...byFlavor.values()].map(f => f.n)),
      early: list.filter(e => hourOf(e) >= 5 && hourOf(e) < 8).length,
      late: list.filter(e => hourOf(e) >= 0 && hourOf(e) < 4).length,
      mondays: [...perDay.keys()].filter(k => weekday(k) === 0).length,
      under30: priced.filter(e => e.price > 0 && e.price < 30).length,
      over60: priced.filter(e => e.price >= 60).length,
      priced: priced.length,
      own: list.filter(e => group.get(e.flavorId) === 'own').length,
      eves: list.filter(e => e.date.endsWith('-12-31')).length,
      span: list.length ? dayNo(list[list.length - 1].date) - dayNo(list[0].date) : 0,
      bulls: list.filter(isBull).length,
      noonBulls: list.filter(e => isBull(e) && hourOf(e) === 12).length,
      draws: [...perMonth].filter(([key, l]) => { const n = l.filter(isBull).length; return key < thisMonth && n > 1 && n * 2 === l.length; }).length,
      bothWeeks: both(list, isBull).length,
      ...switches(list, isBull),
    };

    const badges = [...BADGES, ...SECRETS].map(b => {
      const line = b.group && official.filter(f => f.group === b.group);
      const goal = line ? line.length : b.goal;
      const have = line ? line.filter(f => byFlavor.has(f.id)).length : b.count(s);
      return { ...b, text: Words.say(b.text, kind), goal, have: Math.min(have, goal), done: goal > 0 && have >= goal };
    });

    // výzvy ve všech měsících od prvního zápisku, i v prázdných: i tam se dá splnit pauza
    const start = list.length ? dayNo(list[0].date) : now;
    const challenges = key => {
      const [y, m] = [Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1], own = perMonth.get(key) || [];
      const month = monthOf(y, m, own, firstIds, isSugarFree, today, start);
      return challengesOf(y, m).map(c => { const have = c.run(month); return { ...c, text: Words.say((kind !== 'monster' && c.mix) || c.text, kind), key: `${key}:${c.id}`, xp: CHALLENGE_XP, have: Math.min(have, c.goal), done: have >= c.goal }; });
    };
    const past = [], end = Number(thisMonth.slice(0, 4)) * 12 + Number(thisMonth.slice(5));
    if (list.length) {
      const first = list[0].date;
      for (let n = Number(first.slice(0, 4)) * 12 + Number(first.slice(5, 7)); n < end; n++) past.push(...challenges(`${Math.floor((n - 1) / 12)}-${pad((n - 1) % 12 + 1)}`));
    }
    const current = challenges(thisMonth);

    const xp = entryXp + pauseXp
      + badges.reduce((n, b) => n + (b.done ? b.xp : 0), 0)
      + [...past, ...current].reduce((n, c) => n + (c.done ? c.xp : 0), 0);

    const have = l => ({ collected: l.filter(f => byFlavor.has(f.id)).length, total: l.length });
    let level = 1, rest = xp;
    while (rest >= stepOf(level)) rest -= stepOf(level++);
    return {
      xp, level, name: nameOf(level), into: rest, need: stepOf(level), badges, challenges: current,
      doneChallenges: [...past, ...current].filter(c => c.done).map(c => c.key),
      byFlavor, ...have(official.filter(f => !bullIds.has(f.id))), bulls: have(official.filter(f => bullIds.has(f.id))), abroad: foreign.map(f => f.id),
    };
  }

  // týdny od pondělí, ve kterých se pilo obojí
  function both(list, isBull) {
    const weeks = new Map();
    list.forEach(e => { const w = Math.floor((dayNo(e.date) + 3) / 7); weeks.set(w, (weeks.get(w) || new Set()).add(isBull(e))); });
    return [...weeks.values()].filter(w => w.size > 1);
  }
  // přebíhání mezi značkami: Red Bull po deseti Monsterech v řadě a Monster po pěti Red Bullech v řadě
  function switches(list, isBull) {
    let run = 0, last = null, betrayals = 0, returns = 0;
    for (const e of list) {
      const bull = isBull(e);
      if (bull !== last) {
        if (bull && last !== null && run >= 10) betrayals++;
        if (!bull && last !== null && run >= 5) returns++;
        run = 0;
      }
      run++;
      last = bull;
    }
    return { betrayals, returns };
  }

  function localKey(time) { const d = new Date(time); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }

  function nameOf(level) {
    const over = level - LEVELS.length;
    return over <= 0 ? LEVELS[level - 1] : `${LEVELS[LEVELS.length - 1]} ${over + 1}`;
  }

  return { of, XP, CHALLENGE_XP, nameOf, stepOf, keyOfNo };
})();
