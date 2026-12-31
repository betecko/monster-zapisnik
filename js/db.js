// Ukládání dat přímo v prohlížeči (IndexedDB).
// "entries" = vypité plechovky, "flavors" = vlastní příchutě a úpravy těch vestavěných.
const Db = (() => {
  const NAME = 'monster-zapisnik';
  const VERSION = 1;
  let opening = null;

  function open() {
    if (opening) return opening;
    opening = new Promise((resolve, reject) => {
      const req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('flavors')) db.createObjectStore('flavors', { keyPath: 'id' });
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => { db.close(); opening = null; };
        resolve(db);
      };
      req.onerror = () => { opening = null; reject(req.error); };
    });
    return opening;
  }

  // Zápis je hotový až po dokončení celé transakce, ne po jednotlivém požadavku.
  async function write(stores, work) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(stores, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
      work(tx);
    });
  }

  async function all(store) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const req = db.transaction(store).objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  return {
    all,
    put: (store, item) => write([store], tx => tx.objectStore(store).put(item)),
    remove: (store, id) => write([store], tx => tx.objectStore(store).delete(id)),
    // Import zálohy: buď se uloží všechno, nebo nic.
    putMany: (entries, flavors) => write(['entries', 'flavors'], tx => {
      entries.forEach(e => tx.objectStore('entries').put(e));
      flavors.forEach(f => tx.objectStore('flavors').put(f));
    }),
  };
})();
