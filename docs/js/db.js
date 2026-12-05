/* Stockage local sur l'iPhone (IndexedDB). Aucune donnée ne quitte le téléphone. */
"use strict";
const DB = (() => {
  const STORES = ["clients", "fournisseurs", "rappels", "photos", "audios", "meta"];
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open("aplacados-commercial", 2);
      r.onupgradeneeded = e => {
        const d = r.result;
        if (e.oldVersion < 1) {
          d.createObjectStore("clients", { keyPath: "id" });
          d.createObjectStore("fournisseurs", { keyPath: "id" });
          d.createObjectStore("rappels", { keyPath: "id" }).createIndex("clientId", "clientId");
          d.createObjectStore("photos", { keyPath: "id" }).createIndex("clientId", "clientId");
          d.createObjectStore("meta", { keyPath: "k" });
        }
        if (e.oldVersion < 2) d.createObjectStore("audios", { keyPath: "id" }).createIndex("clientId", "clientId");
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }

  async function run(stores, mode, fn) {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(stores, mode);
      let out;
      const req = fn(t);
      if (req) req.onsuccess = () => { out = req.result; };
      t.oncomplete = () => res(out);
      t.onerror = t.onabort = () => rej(t.error || new Error("Erreur de stockage"));
    });
  }

  return {
    all: s => run(s, "readonly", t => t.objectStore(s).getAll()),
    get: (s, id) => run(s, "readonly", t => t.objectStore(s).get(id)),
    put: (s, v) => run(s, "readwrite", t => { t.objectStore(s).put(v); }),
    del: (s, id) => run(s, "readwrite", t => { t.objectStore(s).delete(id); }),
    byIndex: (s, idx, v) => run(s, "readonly", t => t.objectStore(s).index(idx).getAll(v)),
    async delByIndex(s, idx, v) {
      const rows = await this.byIndex(s, idx, v);
      if (rows.length) await run(s, "readwrite", t => { rows.forEach(r => t.objectStore(s).delete(r.id)); });
    },
    async getMeta(k, def) { const r = await this.get("meta", k); return r ? r.v : def; },
    setMeta: (k, v) => run("meta", "readwrite", t => { t.objectStore("meta").put({ k, v }); }),
    /* Remplace toutes les données (restauration d'une sauvegarde), en une seule opération. */
    replaceAll(data) {
      return run(STORES, "readwrite", t => {
        for (const s of ["clients", "fournisseurs", "rappels", "photos", "audios"]) {
          const st = t.objectStore(s);
          st.clear();
          (data[s] || []).forEach(v => st.put(v));
        }
        if (data.settings) t.objectStore("meta").put({ k: "settings", v: data.settings });
      });
    }
  };
})();
