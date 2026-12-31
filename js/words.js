// Jak appka říká tomu, co se pije: samým Monsterům monstery, samým Red Bullům Red Bully
// a když se to míchá, energeťáky.
// V textech se píše tvar v závorkách: say('Zapiš první {monster}.', 'mix') → Zapiš první energeťák.
const Words = (() => {
  const FORMS = ['monster', 'monsteru', 'monsterem', 'monstery', 'monsterů'];
  const KINDS = {
    monster: FORMS,
    redbull: ['Red\u00a0Bull', 'Red\u00a0Bullu', 'Red\u00a0Bullem', 'Red\u00a0Bully', 'Red\u00a0Bullů'],
    mix: ['energeťák', 'energeťáku', 'energeťákem', 'energeťáky', 'energeťáků'],
  };
  const say = (text, kind = 'monster') => text.replace(/\{([^}]+)\}/g, (_, form) => KINDS[kind][FORMS.indexOf(form)]);
  // slovo k počtu: 1 monster, 3 monstery, 5 monsterů
  const count = (n, kind) => say(n === 1 ? '{monster}' : n >= 2 && n <= 4 ? '{monstery}' : '{monsterů}', kind);
  return { say, count };
})();
