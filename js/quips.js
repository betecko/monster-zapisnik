// Hlášky do Wrappedu. Klidně je přepiš nebo přidej další, zbytek appky na nich nezávisí.
// Vybírají se podle toho, co je v zápiscích, takže stejný rok má pořád stejné hlášky.
const Quips = (() => {
  // k nejčastější příchuti
  const FLAVOR = {
    'original': 'Proč měnit něco, co drží lidstvo vzhůru od roku 2002.',
    'zero-sugar': 'Nula cukru. Zbytek složení raději nerozebírejme.',
    'lando-norris': 'Všude pozdě, ale aspoň v závodním tempu.',
    'vr46-zero': 'Nula cukru, dvě kola, žádné brzdy.',
    'the-doctor': 'Doktor doporučuje. Akorát ne ten tvůj.',
    'top-speed': 'Nejvyšší rychlost. Hlavně cestou k lednici.',
    'nitro': 'Super suché. Skoro jako tenhle humor.',
    'ultra-white': 'Oficiální nápoj lidí, kteří mají všechno pod kontrolou. Prý.',
    'ultra-ruby-red': 'Název jako drak z fantasy. Účinek podobný.',
    'ultra-peachy-keen': 'Broskev je ovoce. Takže vlastně zdravá výživa.',
    'ultra-strawberry': 'Jahodové sny. Na ty by ale bylo potřeba usnout.',
    'ultra-rosa': 'Rosé na úrovni. A ráno bez kocoviny.',
    'ultra-gold': 'Investice do zlata. Výnos: tři hodiny bdění.',
    'ultra-fiesta': 'Fiesta pořád. Siesta ani jednou.',
    'ultra-paradise': 'Dovolená v ráji. Půl litru, bez letenky.',
    'ultra-watermelon': 'Jediný meloun, na který se nemusí klepat.',
    'mango-loco': 'Loco znamená blázen. Jen tak na okraj.',
    'pipeline-punch': 'Chutná jako Havaj. Výhled na monitor zůstává.',
    'pacific-punch': 'Celý Tichý oceán v plechovce. Ticho po něm není.',
    'rio-punch': 'Karneval v Riu. Kostým: tepláky.',
    'mixxd-punch': 'Dvě X v názvu, nula hodin spánku.',
    'khaotic': 'Chaos v názvu, chaos v kalendáři.',
    'monarch': 'Královská volba. Koruny na to taky padly.',
    'aussie-lemonade': 'Limonáda od protinožců. Proto je spánek vzhůru nohama.',
    'bad-apple': 'Jedno jablko denně drží doktora dál. Tohle asi nemysleli.',
    'viking-berry': 'Vikingové drancovali pobřeží. Ty regál s energeťáky.',
    'ultra-violet': 'Ultrafialová bez rizika spálení. Jen s rizikem nespaní.',
    'ultra-sunrise': 'Východ slunce. Ten, u kterého se mělo dávno spát.',
    'ultra-black': 'Černá jako kafe, které to mělo původně být.',
    'ultra-red': 'Červená znamená stůj. Nikoho to nezastavilo.',
    'ultra-blue': 'Modrá jako pondělí, jen s kofeinem.',
    'assault': 'Maskáčová plechovka. A stejně ji vždycky najdeš.',
    'redbull-original': 'Dává křídla. Přistání už je na tobě.',
    'redbull-zero': 'Nula cukru, nula kalorií, nula výmluv.',
    'redbull-sugarfree': 'Bez cukru se létá lehčeji.',
    'redbull-blue': 'Borůvky prý prospívají zraku. V\u00a0noci se to hodí.',
    'redbull-sea-blue': 'Mořská modř. K\u00a0moři je to daleko, k\u00a0lednici tři kroky.',
    'redbull-ice': 'Ledová edice. Hlava chladná, tep na sto čtyřicet.',
    'redbull-green': 'Zelená znamená jeď. Tak se jelo.',
    'redbull-peach': 'Broskev s\u00a0křídly. Evoluce si dala záležet.',
    'redbull-pink': 'Růžové brýle v\u00a0tekutém stavu.',
    'redbull-winter-pistachio': 'Zimní edice. Topení by vyšlo dráž.',
  };

  const INTRO = [
    'Obsahuje kofein a stopy sebereflexe.',
    'Podle skutečných událostí. Spánek se z natáčení omluvil.',
    'Při natáčení nebyla ušetřena žádná plechovka.',
  ];

  // k nejsilnějšímu měsíci, od ledna
  const MONTH = [
    'Předsevzetí vydržela zhruba do druhého ledna.',
    'Nejkratší měsíc, nejdelší nákupní seznam.',
    'Březen, měsíc knihy. A otevřených plechovek.',
    'Apríl to nebyl. Ty plechovky jsou skutečné.',
    'Byl pozdní večer, první máj. A poslední plechovka.',
    'Zkouškové, nebo vedra? Výmluva se vždycky najde.',
    'Prázdniny. Odpočívali všichni kromě lednice.',
    'Pitný režim je v létě důležitý. Takhle to asi nemysleli.',
    'Zpátky do školy, zpátky k plechovkám.',
    'Víc tmy, víc plechovek. Čistá biologie.',
    'Listí padá. Hladina kofeinu ne.',
    'Cukroví, koledy a prázdné plechovky pod stromečkem.',
  ];

  // k nejčastějšímu dni, od pondělí
  const WEEKDAY = [
    'Pondělí. Není co vysvětlovat.',
    'Úterý. Pondělí podruhé, jen už tě nikdo nelituje.',
    'Středa. Přesně v půlce, kde už nejde couvnout.',
    'Čtvrtek, malý pátek. Proto ta velká plechovka.',
    'Pátek. Někdo jde na pivo, někdo má úroveň.',
    'Sobota. Volno mají všichni kromě ledvin.',
    'Neděle, den odpočinku. Teoreticky.',
  ];

  // [nejvýš kolik, hláška], případně hlášky zvlášť podle toho, co se pilo: { monster, redbull, mix }
  const COUNT = [
    [1, 'Jeden kus. To není zvyk, to je degustace.'],
    [6, 'Tomuhle množství se ve zkouškovém říká úterý.'],
    [25, 'Umírněnost sama. Doktor by skoro pokýval hlavou.'],
    [75, 'Ledviny by si s tebou rády promluvily. V klidu, u vody.'],
    [150, 'Tomu už se neříká tep, ale drum and bass.'],
    [300, { monster: 'V Monsteru o tobě mluví na poradách.', redbull: 'V Red\u00a0Bullu o tobě mluví na poradách.', mix: 'V Monsteru i\u00a0v Red\u00a0Bullu o tobě mluví na poradách.' }],
    [Infinity, { monster: 'Krevní skupina: Monster pozitivní.', redbull: 'Krevní skupina: Red\u00a0Bull pozitivní.', mix: 'Krevní skupina: kofein pozitivní.' }],
  ];
  const SPENT = [
    [200, 'Pořád levnější než terapie.'],
    [1000, 'Mohla to být pizza. Jenže po pizze se usíná.'],
    [3000, 'Dalo se to ušetřit. Ale kdo by to pak vypil.'],
    [8000, { monster: 'Mohla to být dovolená. Takhle to byla dovolená po půllitrech.', redbull: 'Mohla to být dovolená. Takhle to byla dovolená po čtvrtlitrech.', mix: 'Mohla to být dovolená. Takhle to byla dovolená po plechovkách.' }],
    [Infinity, 'Finanční poradce si to přečetl a beze slova odešel.'],
  ];

  // k miligramům kofeinu za celý rok
  const CAFFEINE = [
    [400, 'Tolik zvládne i\u00a0babička na návštěvě.'],
    [4000, 'Kávovar v\u00a0kanceláři tě zatím nebere jako konkurenci.'],
    [12000, 'Barista by tě zdravil jménem. A\u00a0opatrně.'],
    [24000, 'Italská babička by zbledla. A\u00a0ta už viděla ledacos.'],
    [48000, 'Kávovar by na to šel do předčasného důchodu.'],
    [Infinity, 'Kardiolog si tě uložil do oblíbených.'],
  ];

  const upTo = (n, rows, kind) => { const text = rows.find(([max]) => n <= max)[1]; return text[kind] || text; };
  const top = s => s.ranking[0];
  const share = s => top(s).n / s.n;

  return {
    intro: s => INTRO[s.year % INTRO.length],

    total: s => upTo(s.n, COUNT, s.kind),

    // Půllitrová plechovka je vysoká 16,8 cm, čtvrtlitrová Red Bullu 13,5 cm.
    stack(s) {
      const height = (s.n - s.bulls) * .168 + s.bulls * .135;
      if (height < 1) return null;
      const size = new Intl.NumberFormat('cs', { maximumFractionDigits: height < 10 ? 1 : 0 }).format(height);
      const like = height < 1.4 ? 'Na horskou dráhu by je ještě nepustili.'
        : height < 2.6 ? 'Do basketu by je vzali hned.'
        : height < 3.4 ? 'V\u00a0paneláku by to vzalo strop.'
        : height < 6 ? 'To už je víc než slon.'
        : height < 9 ? 'Žirafa by musela koukat nahoru.'
        : height < 63.5 ? `To je barák o\u00a0${Math.floor(height / 3)} patrech.`
        : 'To je víc než Petřínská rozhledna.';
      return `Postavené na sebe by měly ${size}\u00a0m. ${like}`;
    },

    favourite: s => FLAVOR[top(s).id] || (share(s) >= .6 ? 'Tomuhle se říká vztah na dobu neurčitou.' : 'Srdce chce, co chce. A\u00a0ono chce kofein.'),

    podium(s) {
      const [first, second] = s.ranking;
      if (first.n === second.n) return 'Nahoře je remíza. Rozhodne dográvka v\u00a0lednici.';
      if (first.n - second.n === 1) return 'Rozhodla jediná plechovka. Reklamace se nepřijímají.';
      if (s.ranking.length === 2) return 'Dvě příchutě. Říkejme tomu vyhraněný vkus.';
      if (first.n >= second.n * 3) return 'Zlato bylo jasné. Ostatní přišli kvůli občerstvení.';
      if (s.ranking.length >= 10) return 'Někdo sbírá známky, někdo příchutě.';
      return 'Stupně vítězů. Poražené už odvezli popeláři.';
    },

    // Monster proti Red Bullu: drápy proti křídlům
    duel(s) {
      const claws = s.n - s.bulls, close = Math.max(claws, s.bulls) / s.n < .65;
      if (claws === s.bulls) return 'Lednice se k\u00a0výsledku odmítla vyjádřit.';
      if (claws > s.bulls) return close ? 'Drápy vyhrály jen o\u00a0fous.' : 'Drápy si daly křídla k\u00a0večeři.';
      return close ? 'Křídla byla rychlejší jen o\u00a0pírko.' : 'Křídla odletěla i\u00a0s\u00a0pohárem.';
    },

    calendar: (s, month) => MONTH[month],

    rhythm(s, weekday) {
      if (s.streak.n >= 7) return 'Takovou řadu by ti záviděla i\u00a0sova z\u00a0Duolinga.';
      if (s.pause && s.pause.n >= 30) return 'V\u00a0té nejdelší pauze o tebe v\u00a0obchodě začali mít strach.';
      return WEEKDAY[weekday];
    },

    receipt: s => upTo(s.spent, SPENT, s.kind),

    caffeine: s => upTo(s.mg, CAFFEINE),

    // jedno až tři slova do souhrnu
    verdict(s) {
      const weekend = (s.byWeekday[5] + s.byWeekday[6]) / s.n;
      if (s.n <= 5) return 'Sváteční hlt';
      if (s.streak.n >= 7) return 'Stroj na kofein';
      if (Math.min(s.bulls, s.n - s.bulls) >= s.n * .3) return 'Dvojí hra';
      if (share(s) >= .6) return 'Věrná duše';
      if (s.ranking.length >= 10) return 'Chodící ochutnávka';
      if (weekend >= .5) return 'Víkendová jednotka';
      if (s.byWeekday[0] === Math.max(...s.byWeekday)) return 'Pondělní záchranka';
      return 'Kofein místo krve';
    },

    finish: 'Tak zase za rok. Na zdraví, nějaké ještě zbývá.',
    unlock: 'Nový rok, nové já, stejná plechovka.',
  };
})();
