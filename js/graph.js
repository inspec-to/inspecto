/* Comunicação com o SharePoint pelo Microsoft Graph */
window.G = (() => {
  const C = window.INSPECTO_CONFIG;
  const BASE = 'https://graph.microsoft.com/v1.0';
  let site = null; const lists = {}; const drives = {};
  let extraScopes = [];
  const enc = p => p.split('/').map(encodeURIComponent).join('/');

  async function call(method, path, body, opt = {}) {
    const t = await Auth.token(extraScopes);
    if (!t) throw new Error('Login necessário');
    const h = { Authorization: 'Bearer ' + t, Prefer: 'HonorNonIndexedQueriesWarningMayFailRandomly' };
    let b = body;
    if (body && !(body instanceof Blob) && !(body instanceof ArrayBuffer)) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
    else if (body) h['Content-Type'] = opt.type || 'application/octet-stream';
    const url = path.startsWith('http') ? path : BASE + path;
    for (let i = 0; i < 5; i++) {
      const r = await fetch(url, { method, headers: h, body: b });
      if (r.status === 429 || r.status === 503 || r.status === 504) { await new Promise(s => setTimeout(s, (+r.headers.get('Retry-After') || 2 + i * 2) * 1000)); continue; }
      if (!r.ok) {
        let m = String(r.status);
        try { const j = await r.json(); m += ' · ' + ((j.error && j.error.message) || ''); } catch (e) { /* sem corpo */ }
        const err = new Error('SharePoint: ' + m); err.status = r.status; throw err;
      }
      if (opt.blob) return r.blob();
      if (r.status === 204) return null;
      const ct = r.headers.get('content-type') || '';
      return ct.includes('json') ? r.json() : r.text();
    }
    throw new Error('O SharePoint está ocupado. Tente de novo em alguns minutos.');
  }

  async function siteId() {
    if (site) return site;
    const s = await call('GET', `/sites/${C.SITE_HOST}:${C.SITE_PATH}?$select=id`);
    site = s.id; return site;
  }
  async function loadLists(force) {
    if (!force && Object.keys(lists).length) return lists;
    const s = await siteId();
    const r = await call('GET', `/sites/${s}/lists?$select=id,displayName,name,list&$top=200`);
    r.value.forEach(l => { const lib = l.list && l.list.template === 'documentLibrary'; if (!lib || !lists[l.displayName]) lists[l.displayName] = l.id; if (lib) lists['lib:' + l.displayName] = l.id; });
    return lists;
  }
  async function listId(name) {
    await loadLists();
    if (!lists[name]) await loadLists(true);
    if (!lists[name]) throw new Error('Lista não encontrada no SharePoint: ' + name + '. Rode a instalação (setup.html).');
    return lists[name];
  }
  async function items(name, select) {
    const s = await siteId(), l = await listId(name);
    let url = `/sites/${s}/lists/${l}/items?$top=500&expand=fields${select ? `($select=${select})` : ''}`;
    const out = [];
    while (url) { const r = await call('GET', url); r.value.forEach(i => out.push({ ...i.fields, id: i.id })); url = r['@odata.nextLink']; }
    return out;
  }
  async function create(name, fields) {
    const s = await siteId(), l = await listId(name);
    const r = await call('POST', `/sites/${s}/lists/${l}/items`, { fields });
    return r.id;
  }
  async function update(name, id, fields) {
    const s = await siteId(), l = await listId(name);
    return call('PATCH', `/sites/${s}/lists/${l}/items/${id}/fields`, fields);
  }
  async function driveId(lib) {
    if (drives[lib]) return drives[lib];
    const s = await siteId();
    const r = await call('GET', `/sites/${s}/drives?$select=id,name`);
    r.value.forEach(d => { drives[d.name] = d.id; });
    if (!drives[lib]) throw new Error('Biblioteca não encontrada: ' + lib);
    return drives[lib];
  }
  async function upload(lib, path, blob) {
    const d = await driveId(lib);
    if (blob.size <= 4 * 1024 * 1024) return call('PUT', `/drives/${d}/root:/${enc(path)}:/content`, blob, { type: blob.type || 'application/octet-stream' });
    const ses = await call('POST', `/drives/${d}/root:/${enc(path)}:/createUploadSession`, { item: { '@microsoft.graph.conflictBehavior': 'rename' } });
    const CH = 327680 * 10; let pos = 0, last = null;
    while (pos < blob.size) {
      const end = Math.min(pos + CH, blob.size);
      const r = await fetch(ses.uploadUrl, { method: 'PUT', headers: { 'Content-Range': `bytes ${pos}-${end - 1}/${blob.size}` }, body: blob.slice(pos, end) });
      if (!r.ok && r.status !== 202) { fetch(ses.uploadUrl, { method: 'DELETE' }).catch(() => {}); throw new Error('Falha no envio do arquivo (' + r.status + '). Tente de novo com internet estável.'); }
      last = r; pos = end;
    }
    return last.json();
  }
  async function download(lib, path) {
    const d = await driveId(lib);
    return call('GET', `/drives/${d}/root:/${enc(path)}:/content`, null, { blob: true });
  }
  async function me() { return call('GET', '/me?$select=displayName,mail,userPrincipalName'); }

  return { call, siteId, listId, loadLists, items, create, update, driveId, upload, download, me,
    useScopes(s) { extraScopes = s || []; }, reset() { site = null; Object.keys(lists).forEach(k => delete lists[k]); Object.keys(drives).forEach(k => delete drives[k]); } };
})();
