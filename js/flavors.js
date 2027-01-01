// Vestavěné příchutě.
// Novou příchuť přidáš buď přímo v appce, nebo řádkem v seznamu LIST.
const Flavors = (() => {
  const GROUPS = {
    own: 'Moje příchutě',
    classic: 'Monster Energy',
    ultra: 'Ultra bez cukru',
    juiced: 'Juiced a Punch',
    redbull: 'Red Bull',
    older: 'Starší',
    world: 'Ze světa',
  };

  // id se ukládá do zápisků, proto ho u existující příchutě neměň.
  // mg = kofein v celé plechovce podle webů výrobců (monsterenergy.com a redbull.com, leden 2027), u cizích podle země, kde se prodávají
  // photo = oficiální obrázek ve složce obrazky
  // body = barva čisté plechovky, která se ukáže, když se obrázek nenačte
  // tone = barva záře v appce
  // from = kde se prodává, nejbližší země první. Mají ho jen ty, co v české nabídce nejsou (podle webů Monsteru, prosinec 2026).
  // taste = po čem to chutná, když se to z názvu nepozná
  const PHOTOS = 'obrazky/';
  const GREEN = '#a5dc1e', BLUE = '#3567e0';

  // vlastní příchuť hodnotu od výrobce nemá, počítá se jako běžná plechovka své značky
  const USUAL_MG = { monster: 160, redbull: 80 };

  const LIST = [
    { id: 'original', group: 'classic', name: 'Original', mg: 160, body: '#101312', tone: '#6fdc1f', photo: 'original.webp' },
    { id: 'zero-sugar', group: 'classic', name: 'Zero Sugar', mg: 160, body: '#101312', tone: '#8be03a', photo: 'zero-sugar.webp' },
    { id: 'lando-norris', group: 'classic', name: 'Lando Norris Zero', mg: 160, body: '#cbe01f', tone: '#d6ea1e', photo: 'lando-norris.webp' },
    { id: 'vr46-zero', group: 'classic', name: 'VR46 Zero Sugar', mg: 160, body: '#6b90da', tone: '#7da0ee', photo: 'vr46-zero.webp' },
    { id: 'the-doctor', group: 'classic', name: 'VR46 The Doctor', mg: 160, body: '#f8d516', tone: '#ffd91a', photo: 'the-doctor.webp' },
    { id: 'top-speed', group: 'classic', name: 'Top Speed Zero', mg: 160, body: '#2c2566', tone: '#6f56e8', photo: 'top-speed.webp' },
    { id: 'nitro', group: 'classic', name: 'Nitro Super Dry', mg: 160, body: '#0f1310', tone: '#c9f21b', photo: 'nitro.webp' },

    { id: 'ultra-white', group: 'ultra', name: 'Ultra White', mg: 150, body: '#eceff1', tone: '#cfe6f2', photo: 'ultra-white.webp' },
    { id: 'ultra-ruby-red', group: 'ultra', name: 'Ultra Fantasy Ruby Red', mg: 160, body: '#e0469c', tone: '#f04fae', photo: 'ultra-ruby-red.webp' },
    { id: 'ultra-peachy-keen', group: 'ultra', name: 'Ultra Peachy Keen', mg: 150, body: '#f4a28f', tone: '#ff9c86', photo: 'ultra-peachy-keen.webp' },
    { id: 'ultra-strawberry', group: 'ultra', name: 'Ultra Strawberry Dreams', mg: 150, body: '#eda9cb', tone: '#f29fcb', photo: 'ultra-strawberry.webp' },
    { id: 'ultra-rosa', group: 'ultra', name: 'Ultra Rosá', mg: 150, body: '#dd4c88', tone: '#ee4f92', photo: 'ultra-rosa.webp' },
    { id: 'ultra-gold', group: 'ultra', name: 'Ultra Gold', mg: 150, body: '#dab43f', tone: '#e8bf3f', photo: 'ultra-gold.webp' },
    { id: 'ultra-fiesta', group: 'ultra', name: 'Ultra Fiesta', mg: 150, body: '#1c9890', tone: '#1fb5aa', photo: 'ultra-fiesta.webp' },
    { id: 'ultra-paradise', group: 'ultra', name: 'Ultra Paradise', mg: 150, body: '#6cc23c', tone: '#7ad33f', photo: 'ultra-paradise.webp' },
    { id: 'ultra-watermelon', group: 'ultra', name: 'Ultra Watermelon', mg: 150, body: '#e7494e', tone: '#f4494f', photo: 'ultra-watermelon.webp' },

    { id: 'mango-loco', group: 'juiced', name: 'Mango Loco', mg: 160, body: '#1faeea', tone: '#1fb2f5', photo: 'mango-loco.webp' },
    { id: 'pipeline-punch', group: 'juiced', name: 'Pipeline Punch', mg: 160, body: '#ef5b7a', tone: '#fb5f83', photo: 'pipeline-punch.webp' },
    { id: 'pacific-punch', group: 'juiced', name: 'Pacific Punch', mg: 160, body: '#decba8', tone: '#e3c48f', photo: 'pacific-punch.webp' },
    { id: 'rio-punch', group: 'juiced', name: 'Rio Punch', mg: 160, body: '#f5d727', tone: '#ffe022', photo: 'rio-punch.webp' },
    { id: 'mixxd-punch', group: 'juiced', name: 'Mixxd Punch', mg: 160, body: '#8d1561', tone: '#d11a92', photo: 'mixxd-punch.webp' },
    { id: 'khaotic', group: 'juiced', name: 'Khaotic', mg: 160, body: '#f9a11e', tone: '#ffa01f', photo: 'khaotic.webp' },
    { id: 'monarch', group: 'juiced', name: 'Monarch', mg: 160, body: '#f59b88', tone: '#ff9a80', photo: 'monarch.webp' },
    { id: 'aussie-lemonade', group: 'juiced', name: 'Aussie Lemonade', mg: 160, body: '#5db2aa', tone: '#58c4c0', photo: 'aussie-lemonade.webp' },
    { id: 'bad-apple', group: 'juiced', name: 'Bad Apple', mg: 160, body: '#141414', tone: '#e5262f', photo: 'bad-apple.webp' },
    { id: 'viking-berry', group: 'juiced', name: 'Viking Berry', mg: 160, body: '#f1eef3', tone: '#d04a90', photo: 'viking-berry.webp' },

    // V lednici jsou, až když si je člověk zapne v nastavení. Česká nabídka podle redbull.com, prosinec 2026.
    // Zimní edice se každý rok mění, příští proto dostane vlastní id.
    { id: 'redbull-original', group: 'redbull', name: 'Red Bull Original', mg: 80, body: '#2a3a80', tone: BLUE, photo: 'redbull-original.webp' },
    { id: 'redbull-zero', group: 'redbull', name: 'Red Bull Zero', mg: 80, body: '#9cc6ea', tone: '#9cc6ea', photo: 'redbull-zero.webp' },
    { id: 'redbull-sugarfree', group: 'redbull', name: 'Red Bull Sugarfree', mg: 80, body: '#2f8fcc', tone: '#2fa0e0', photo: 'redbull-sugarfree.webp' },
    { id: 'redbull-blue', group: 'redbull', name: 'Red Bull Blue', mg: 80, body: '#3a3f8c', tone: '#5a5cd8', photo: 'redbull-blue.webp', taste: 'borůvka' },
    { id: 'redbull-sea-blue', group: 'redbull', name: 'Red Bull Sea Blue', mg: 80, body: '#1b6db0', tone: '#2186d6', photo: 'redbull-sea-blue.webp', taste: 'muchovník' },
    { id: 'redbull-ice', group: 'redbull', name: 'Red Bull Ice', mg: 80, body: '#77c6d1', tone: '#6fd0da', photo: 'redbull-ice.webp', taste: 'vanilka a ledová borůvka' },
    { id: 'redbull-green', group: 'redbull', name: 'Red Bull Green', mg: 80, body: '#6daf30', tone: '#7cc83a', photo: 'redbull-green.webp', taste: 'curuba a bezový květ' },
    { id: 'redbull-peach', group: 'redbull', name: 'Red Bull Peach', mg: 80, body: '#d43076', tone: '#ee4a8b', photo: 'redbull-peach.webp', taste: 'bílá broskev' },
    { id: 'redbull-pink', group: 'redbull', name: 'Red Bull Pink', mg: 80, body: '#db71a7', tone: '#ec85ba', photo: 'redbull-pink.webp', taste: 'lesní plody' },
    { id: 'redbull-winter-pistachio', group: 'redbull', name: 'Red Bull Winter', mg: 80, body: '#b1c452', tone: '#c3d653', photo: 'redbull-winter-pistachio.webp', taste: 'pistácie a lesní ovoce' },

    { id: 'ultra-violet', group: 'older', name: 'Ultra Violet', mg: 150, body: '#7350a8', tone: '#8e62dc', photo: 'ultra-violet.webp' },
    { id: 'ultra-sunrise', group: 'older', name: 'Ultra Sunrise', mg: 150, body: '#f38d29', tone: '#ff9a2e', photo: 'ultra-sunrise.webp' },
    { id: 'ultra-black', group: 'older', name: 'Ultra Black', mg: 150, body: '#1b1d20', tone: '#aebbc6', photo: 'ultra-black.webp' },
    { id: 'ultra-red', group: 'older', name: 'Ultra Red', mg: 140, body: '#c62130', tone: '#e0283a', photo: 'ultra-red.webp' },
    { id: 'ultra-blue', group: 'older', name: 'Ultra Blue', mg: 150, body: '#3f8ed0', tone: '#4aa2ee', photo: 'ultra-blue.webp' },
    { id: 'assault', group: 'older', name: 'Assault', mg: 160, body: '#1c1c1d', tone: '#e22b35', photo: 'assault.png' },

    // u nás se neprodávají, za jejich zapsání jsou tajná víčka (js/progress.js)
    // Patří sem jen opravdu jiné: Full Throttle je náš Top Speed a Papillon náš Monarch, proto tu nejsou.
    { id: 'nitro-cosmic-peach', group: 'world', name: 'Nitro Cosmic Peach', mg: 160, body: '#e8701a', tone: '#ff8a2b', photo: 'nitro-cosmic-peach.webp', from: 'Německo, Polsko, Británie' },
    { id: 'nitro-blue-flash', group: 'world', name: 'Nitro Blue Flash', mg: 160, body: '#1580bd', tone: '#22a9ea', photo: 'nitro-blue-flash.png', from: 'Polsko' },
    { id: 'reserve-orange-dreamsicle', group: 'world', name: 'Reserve Orange Dreamsicle', mg: 160, body: '#101312', tone: '#ff9a3c', photo: 'reserve-orange-dreamsicle.webp', from: 'Polsko, Británie, USA' },
    { id: 'reserve-peaches-creme', group: 'world', name: 'Reserve Peaches n’ Crème', mg: 160, body: '#101312', tone: '#ffb48c', photo: 'reserve-peaches-creme.png', from: 'Polsko, USA' },
    { id: 'reserve-white-pineapple', group: 'world', name: 'Reserve White Pineapple', mg: 160, body: '#101312', tone: '#f2ea7a', photo: 'reserve-white-pineapple.webp', from: 'Británie' },
    { id: 'reserve-watermelon', group: 'world', name: 'Reserve Watermelon', mg: 160, body: '#101312', tone: '#f23a55', photo: 'reserve-watermelon.webp', from: 'Británie' },
    { id: 'monster-mule', group: 'world', name: 'Monster Mule', mg: 160, body: '#1a1614', tone: '#e79a6c', photo: 'monster-mule.png', from: 'Británie' },
    { id: 'rehab-lemonade', group: 'world', name: 'Rehab Tea + Lemonade', mg: 160, body: '#f7d90c', tone: '#ffe01a', photo: 'rehab-lemonade.webp', from: 'Německo, Polsko, USA' },
    { id: 'rehab-peach', group: 'world', name: 'Rehab Peach Tea', mg: 160, body: '#f58a45', tone: '#ff8f45', photo: 'rehab-peach.webp', from: 'Německo, Polsko, USA' },
    { id: 'rehab-wild-berry', group: 'world', name: 'Rehab Wild Berry', mg: 160, body: '#93226f', tone: '#c23a9a', photo: 'rehab-wild-berry.webp', from: 'Německo, Polsko, USA' },
    { id: 'rehab-green-tea', group: 'world', name: 'Rehab Green Tea', mg: 160, body: '#93c02c', tone: '#9ccb2b', photo: 'rehab-green-tea.webp', from: 'USA' },
    { id: 'vanilla-shot', group: 'world', name: 'Vanilla Shot', mg: 160, body: '#101312', tone: '#e9d9a6', photo: 'vanilla-shot.webp', from: 'USA' },
    { id: 'zero-vanilla-shot', group: 'world', name: 'Zero Vanilla Shot', mg: 160, body: '#101312', tone: '#cfe08a', photo: 'zero-vanilla-shot.webp', from: 'USA' },
    { id: 'strawberry-shot', group: 'world', name: 'Strawberry Shot', mg: 160, body: '#101312', tone: '#f0475f', photo: 'strawberry-shot.webp', from: 'USA' },
    { id: 'zero-strawberry-shot', group: 'world', name: 'Zero Strawberry Shot', mg: 160, body: '#101312', tone: '#ff6b7d', photo: 'zero-strawberry-shot.png', from: 'USA' },
    { id: 'electric-blue', group: 'world', name: 'Electric Blue', mg: 160, body: '#15181a', tone: '#2fa4dc', photo: 'electric-blue.png', from: 'USA' },
    { id: 'import', group: 'world', name: 'Import', mg: 180, body: '#101312', tone: '#5fd42c', photo: 'import.webp', from: 'USA, Austrálie' },
    { id: 'lo-carb', group: 'world', name: 'Lo-Carb', mg: 140, body: '#101312', tone: '#35b4ea', photo: 'lo-carb.webp', from: 'USA, Mexiko' },
    { id: 'strawberry-lemonade', group: 'world', name: 'Strawberry Lemonade', mg: 160, body: '#e9e6e2', tone: '#e8545f', photo: 'strawberry-lemonade.webp', from: 'USA' },
    { id: 'voodoo-grape', group: 'world', name: 'Voodoo Grape', mg: 160, body: '#cfe02a', tone: '#cfe02a', photo: 'voodoo-grape.webp', from: 'USA' },
    { id: 'ultra-vice-guava', group: 'world', name: 'Ultra Vice Guava', mg: 160, body: '#3bb8a2', tone: '#3fc9b0', photo: 'ultra-vice-guava.webp', from: 'Polsko, USA, Japonsko' },
    { id: 'ultra-blue-hawaiian', group: 'world', name: 'Ultra Blue Hawaiian', mg: 150, body: '#17a6d6', tone: '#1fbbe8', photo: 'ultra-blue-hawaiian.webp', from: 'USA, Austrálie' },
    { id: 'ultra-punk-punch', group: 'world', name: 'Ultra Punk Punch', mg: 150, body: '#d3146a', tone: '#ee2f86', photo: 'ultra-punk-punch.webp', from: 'USA' },
    { id: 'ultra-razz', group: 'world', name: 'Ultra Red White & Blue Razz', mg: 160, body: '#d9dee6', tone: '#5c86f2', photo: 'ultra-razz.webp', from: 'USA' },
    { id: 'ultra-wild-passion', group: 'world', name: 'Ultra Wild Passion', mg: 150, body: '#b58bc9', tone: '#b98fd0', photo: 'ultra-wild-passion.webp', from: 'USA' },
    { id: 'java-mean-bean', group: 'world', name: 'Java Mean Bean', mg: 200, body: '#dcc79c', tone: '#dcc08a', photo: 'java-mean-bean.webp', from: 'USA' },
    { id: 'java-loca-moca', group: 'world', name: 'Java Loca Moca', mg: 200, body: '#b07d5e', tone: '#b98463', photo: 'java-loca-moca.webp', from: 'USA' },
    { id: 'java-salted-caramel', group: 'world', name: 'Java Salted Caramel', mg: 200, body: '#d3a452', tone: '#d9a54a', photo: 'java-salted-caramel.webp', from: 'USA' },
    { id: 'java-irish-creme', group: 'world', name: 'Java Irish Crème', mg: 200, body: '#3bb45c', tone: '#3fc465', photo: 'java-irish-creme.webp', from: 'USA' },
    { id: 'java-cafe-latte', group: 'world', name: 'Java Café Latte', mg: 200, body: '#5a4330', tone: '#a9855c', photo: 'java-cafe-latte.webp', from: 'USA' },
    { id: 'java-dubai-chocolate', group: 'world', name: 'Java Dubai Chocolate', mg: 200, body: '#d8dc6a', tone: '#d8dc6a', photo: 'java-dubai-chocolate.webp', from: 'USA' },
    { id: 'killer-brew-mean-bean', group: 'world', name: 'Killer Brew Mean Bean', mg: 300, body: '#1a1614', tone: '#cbb887', photo: 'killer-brew-mean-bean.png', from: 'USA' },
    { id: 'killer-brew-loca-moca', group: 'world', name: 'Killer Brew Loca Moca', mg: 300, body: '#1a1614', tone: '#ef4a55', photo: 'killer-brew-loca-moca.png', from: 'USA' },
    { id: 'm3', group: 'world', name: 'M3', mg: 140, body: '#3aa521', tone: '#4fd02e', photo: 'm3.webp', from: 'Japonsko' },
    { id: 'ripper', group: 'world', name: 'Ripper', mg: 142, body: '#f3b71f', tone: '#ffbe22', photo: 'ripper.webp', from: 'Japonsko' },
    { id: 'absolutely-zero', group: 'world', name: 'Absolutely Zero', mg: 142, body: '#3f9fc6', tone: '#5cc6ee', photo: 'absolutely-zero.webp', from: 'Brazílie' },
    { id: 'dragon-tea-lemon', group: 'world', name: 'Dragon Ice Tea citron', mg: 137, body: '#6bbd2a', tone: '#7fd02f', photo: 'dragon-tea-lemon.webp', from: 'Brazílie' },
    { id: 'dragon-tea-peach', group: 'world', name: 'Dragon Ice Tea broskev', mg: 137, body: '#f3a56e', tone: '#f7a05c', photo: 'dragon-tea-peach.webp', from: 'Brazílie' },
  ];

  const SWATCHES = ['#1c1f1e', '#eceff1', '#7fd420', '#1c9890', '#1faeea', '#4a5fd0', '#7350a8', '#e0469c', '#e23b3f', '#f38d29', '#f5d727', '#b98a5a'];

  // Čistá plechovka bez potisku. Má ji vlastní příchuť bez fotky
  // a naskočí i tam, kde se oficiální obrázek nepodaří načíst.
  function blank(color) {
    const shape = 'M17 11C17 20 4 24 4 38V224C4 234 14 237 18 243Q50 250 82 243C86 237 96 234 96 224V38C96 24 83 20 83 11Z';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="250" height="625" viewBox="0 0 100 250">
      <defs>
        <linearGradient id="s"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset=".1" stop-color="#000" stop-opacity=".16"/><stop offset=".2" stop-color="#fff" stop-opacity=".34"/><stop offset=".34" stop-color="#fff" stop-opacity=".05"/><stop offset=".7" stop-color="#000" stop-opacity="0"/><stop offset=".9" stop-color="#000" stop-opacity=".26"/><stop offset=".95" stop-color="#fff" stop-opacity=".14"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></linearGradient>
        <linearGradient id="m"><stop offset="0" stop-color="#6d777d"/><stop offset=".25" stop-color="#fff"/><stop offset=".5" stop-color="#aab3b8"/><stop offset=".8" stop-color="#e6eaec"/><stop offset="1" stop-color="#6d777d"/></linearGradient>
        <linearGradient id="n" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".4"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
        <clipPath id="c"><path d="${shape}"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="100" height="250" fill="${color}"/>
        <rect y="10" width="100" height="26" fill="url(#n)"/>
        <rect y="236" width="100" height="14" fill="url(#m)"/>
        <rect width="100" height="250" fill="url(#s)"/>
      </g>
      <path d="${shape}" fill="none" stroke="#fff" stroke-opacity=".2"/>
      <ellipse cx="50" cy="9" rx="34" ry="6.500" fill="url(#m)"/>
      <ellipse cx="50" cy="9" rx="30" ry="4.600" fill="#8d979c"/>
      <ellipse cx="50" cy="10" rx="28" ry="3.400" fill="#c3cbd0"/>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/\s*\n\s*/g, ''));
  }

  const byId = new Map(LIST.map(f => [f.id, f]));

  // Tmavá plechovka by nesvítila, proto dostane záři v barvě značky.
  const glowOf = (hex, brand) => {
    const max = Math.max(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
    return max < 90 ? (brand === 'redbull' ? BLUE : GREEN) : hex;
  };

  // Spojí vestavěnou příchuť s tím, co si člověk upravil (název, fotka, skrytí).
  // src = co se má ukázat, fallback = čistá plechovka, když se src nenačte.
  // brand = monster, nebo redbull. U vlastní příchutě si ji člověk vybere.
  function resolve(id, saved) {
    const base = byId.get(id);
    if (!base && !saved) {
      const src = blank('#59636a');
      return { id, name: 'Neznámá příchuť', group: 'own', brand: 'monster', mg: USUAL_MG.monster, missing: true, src, fallback: src, tone: '#8b979d' };
    }
    const color = saved?.color || null;
    const image = saved?.image || null;
    const brand = (base ? base.group : saved.brand) === 'redbull' ? 'redbull' : 'monster';
    const fallback = blank(base?.body || color || SWATCHES[0]);
    return {
      id, color, image, fallback, brand,
      name: saved?.name || base.name,
      custom: !base,
      mg: base?.mg ?? USUAL_MG[brand],
      group: base ? base.group : 'own',
      hidden: Boolean(saved?.hidden),
      from: base?.from || null,
      taste: base?.taste || null,
      src: image || (base?.photo ? PHOTOS + base.photo : fallback),
      tone: (image && saved.tone) || base?.tone || glowOf(color || SWATCHES[0], brand),
    };
  }

  return { GROUPS, SWATCHES, list: LIST, resolve, blank, isBuiltin: id => byId.has(id) };
})();
