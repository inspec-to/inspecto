/* Banco local no aparelho (IndexedDB): guarda vistorias, pontos, fotos e arquivos até a sincronização */
window.DB = (() => {
  let opening;
  const open = () => opening || (opening = new Promise((res, rej) => {
    const r = indexedDB.open('inspecto', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('kv');
      d.createObjectStore('vistorias', { keyPath: 'id' });
      const p = d.createObjectStore('pontos', { keyPath: 'id' }); p.createIndex('vistoriaId', 'vistoriaId');
      const f = d.createObjectStore('fotos', { keyPath: 'id' }); f.createIndex('pontoId', 'pontoId'); f.createIndex('vistoriaId', 'vistoriaId');
      const a = d.createObjectStore('arquivos', { keyPath: 'id' }); a.createIndex('vistoriaId', 'vistoriaId');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const done = t => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  return {
    async get(s, k) { const d = await open(); return req(d.transaction(s).objectStore(s).get(k)); },
    async all(s) { const d = await open(); return req(d.transaction(s).objectStore(s).getAll()); },
    async by(s, idx, v) { const d = await open(); return req(d.transaction(s).objectStore(s).index(idx).getAll(v)); },
    async put(s, v, k) { const d = await open(); const t = d.transaction(s, 'readwrite'); t.objectStore(s).put(v, k); return done(t); },
    async del(s, k) { const d = await open(); const t = d.transaction(s, 'readwrite'); t.objectStore(s).delete(k); return done(t); },
    async kv(k, v) { if (v === undefined) return this.get('kv', k); return this.put('kv', v, k); }
  };
})();

window.uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
window.sha256 = async b => {
  const buf = b instanceof Blob ? await b.arrayBuffer() : b;
  const h = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('');
};
