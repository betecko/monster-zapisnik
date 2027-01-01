// Automatická záloha: kopie zápisků z každé noci (ve 3 ráno) a k ní skutečný soubor tam, kde ho prohlížeč nechá appku přepisovat
// (Android a počítač, na iPhonu ne). Všechno leží ve vlastní databázi, ta se zápisky se kvůli tomu nemění.
const Backup = (() => {
  const NAME = 'monster-zapisnik-zaloha', FILE = `${NAME}.json`;
  let opening = null;

  function open() {
    opening ||= new Promise((resolve, reject) => {
      const req = indexedDB.open(NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('veci');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { opening = null; reject(req.error); };
    });
    return opening;
  }
  async function ask(mode, work) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('veci', mode), req = work(tx.objectStore('veci'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }

  // Otisk obsahu, pozná se podle něj, jestli od poslední zálohy něco přibylo nebo se změnilo.
  function mark(entries, flavors) {
    const text = JSON.stringify([[...entries].sort((a, b) => (a.id < b.id ? -1 : 1)), flavors]);
    let x = 0;
    for (let i = 0; i < text.length; i++) x = (Math.imul(x, 31) + text.charCodeAt(i)) | 0;
    return `${text.length}:${x}`;
  }

  // Přepíše soubor. Vrátí 'ok', 'ask' (chybí povolení a to jde získat jen klepnutím), nebo 'gone' (soubor je pryč).
  async function write(handle, text) {
    try {
      if (await handle.queryPermission?.({ mode: 'readwrite' }) === 'prompt') return 'ask';
      const out = await handle.createWritable();
      await out.write(text);
      await out.close();
      return 'ok';
    } catch (err) {
      console.warn(err);
      return err.name === 'NotAllowedError' ? 'ask' : 'gone';
    }
  }

  return {
    FILE, mark, write,
    get: key => ask('readonly', s => s.get(key)),
    put: (key, value) => ask('readwrite', s => s.put(value, key)),
    remove: key => ask('readwrite', s => s.delete(key)),
    // prefs = nastavení, se kterým se po ztrátě dat pokračuje. Starší zálohy ho nemají.
    pack: (entries, flavors, prefs) => JSON.stringify({ app: 'monster-zapisnik', version: 1, exportedAt: new Date().toISOString(), entries, flavors, prefs }),
    canPick: () => typeof window.showSaveFilePicker === 'function',
    pick: () => window.showSaveFilePicker({ suggestedName: FILE, types: [{ description: 'Záloha Monster zápisníku', accept: { 'application/json': ['.json'] } }] }),
  };
})();
