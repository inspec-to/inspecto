/* InspecTo · telas do aplicativo */
(() => {
  const C = window.INSPECTO_CONFIG;
  const $ = s => document.querySelector(s);
  const app = $('#app');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const dmy = s => s ? new Date(s.length <= 10 ? s + 'T12:00:00' : s).toLocaleDateString('pt-BR') : '';
  const hm = s => s ? new Date(s).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
  const vnum = v => v.numero ? 'Vistoria ' + String(v.numero).padStart(3, '0') : 'Vistoria provisória';
  let ref = null, me = null, urls = [];
  let draft = null;                // ponto em edição
  let revPend = null, revTmr = null;  // texto da revisão ainda não gravado
  async function flushRev() {
    clearTimeout(revTmr); const r = revPend; revPend = null; if (!r) return;
    const x = await DB.get('vistorias', r.id); if (!x || x.situacao === 'Emitida') return;
    x.resumo = r.resumo; x.descricao = r.descricao; x.dirty = true; await DB.put('vistorias', x); Sync.count();
  }

  /* ---------- caixas de diálogo na própria página ---------- */
  function modal(html, buttons) {
    return new Promise(res => {
      const m = document.createElement('div'); m.className = 'modal';
      m.innerHTML = `<div class="box" role="dialog" aria-modal="true">${html}<div class="mbtn">${buttons.map((b, i) => `<button type="button" class="${b.cls || ''}" data-i="${i}">${esc(b.t)}</button>`).join('')}</div></div>`;
      document.body.appendChild(m);
      m.querySelectorAll('.mbtn button').forEach(b => b.onclick = () => { const i = +b.dataset.i; const v = buttons[i].val ? buttons[i].val(m) : i; m.remove(); res(v); });
      const f = m.querySelector('input,textarea,button'); f && f.focus();
    });
  }
  window.alertBox = t => modal(`<p>${esc(t)}</p>`, [{ t: 'OK', cls: 'pri' }]);
  const confirmBox = (t, ok = 'Confirmar') => modal(`<p>${esc(t)}</p>`, [{ t: 'Cancelar', val: () => false }, { t: ok, cls: 'pri', val: () => true }]);
  function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
  const url = b => { const u = URL.createObjectURL(b); urls.push(u); return u; };

  /* ---------- barra superior e sincronização ---------- */
  function topbar() {
    $('#top').innerHTML = `<a href="#/" class="brand" aria-label="Início"><svg viewBox="0 0 64 72" aria-hidden="true"><use href="#sym"/></svg><span>Inspec<b>To</b></span></a>
      <button type="button" id="syncb" class="pill">…</button>
      <button type="button" id="menub" class="ico" aria-label="Menu">☰</button>`;
    $('#syncb').onclick = () => { if (C.DEMO) return alertBox('Modo demonstração: os dados ficam só neste aparelho e não são enviados ao SharePoint.'); Sync.run().then(s => s.lastError && alertBox('A sincronização falhou: ' + s.lastError)); };
    $('#menub').onclick = async () => {
      const r = await modal(`<h2>${esc(me.nome || Auth.account.name || '')}</h2><p class="muted">${esc(Auth.email())}${C.DEMO ? ' · modo demonstração' : ''}</p><p class="muted">Versão ${esc(C.VERSAO)}</p>`,
        [{ t: 'Fechar', val: () => 0 }, ...(C.DEMO ? [{ t: 'Apagar dados de demonstração', val: () => 2 }] : [{ t: 'Sair', val: () => 1 }])]);
      if (r === 1) Auth.logout();
      if (r === 2 && await confirmBox('Apagar todas as vistorias de demonstração deste aparelho?', 'Apagar')) { indexedDB.deleteDatabase('inspecto'); location.reload(); }
    };
    Sync.on(s => {
      const b = $('#syncb'); if (!b) return;
      b.className = 'pill' + (s.lastError ? ' err' : s.pending ? ' warn' : '');
      b.textContent = C.DEMO ? 'Demonstração' : !navigator.onLine ? `Sem internet${s.pending ? ' · ' + s.pending : ''}` : s.running ? 'Sincronizando…' : s.lastError ? 'Erro ao sincronizar' : s.pending ? s.pending + ' pendente(s)' : 'Sincronizado';
    });
  }

  /* ---------- rotas ---------- */
  async function route() {
    await flushRev();
    urls.forEach(u => URL.revokeObjectURL(u)); urls = []; app.oninput = null;
    const h = location.hash.replace(/^#\/?/, '').split('/');
    try {
      if (!h[0]) return home();
      if (h[0] === 'nova') return nova();
      if (h[0] === 'v') {
        const v = await DB.get('vistorias', h[1]);
        if (!v) { location.hash = '#/'; return; }
        if (h[2] === 'cond') return condicoes(v);
        if (h[2] === 'p') return ponto(v, h[3]);
        return detalhe(v, h[2] || 'pontos');
      }
      location.hash = '#/';
    } catch (e) { console.error(e); app.innerHTML = `<div class="card err"><p>Algo deu errado: ${esc(e.message)}</p><a class="btn" href="#/">Voltar ao início</a></div>`; }
    window.scrollTo(0, 0);
  }

  /* ---------- início ---------- */
  async function home() {
    const vs = (await DB.all('vistorias')).sort((a, b) => String(b.data + b.criadoEm).localeCompare(String(a.data + a.criadoEm)));
    const pts = await DB.all('pontos');
    const card = v => {
      const cli = ref.clientes.find(c => c.id === v.clienteId);
      const n = pts.filter(p => p.vistoriaId === v.id && !p.excluido).length;
      return `<a class="vcard" href="#/v/${esc(v.id)}"><div><b>${esc(vnum(v))} · ${esc(cli ? cli.nome : '')}</b><small>${esc(v.projeto || 'Sem projeto')} · ${esc(dmy(v.data))} · ${n} ponto(s)</small></div>
        <span class="tag ${v.situacao === 'Emitida' ? 'ok' : ''}">${v.situacao === 'Emitida' ? esc(v.numeroRelatorio) : 'Aberta'}</span>${v.dirty ? '<i class="dot" title="Alterações ainda não enviadas"></i>' : ''}</a>`;
    };
    const ab = vs.filter(v => v.situacao !== 'Emitida'), em = vs.filter(v => v.situacao === 'Emitida');
    app.innerHTML = `<section class="head"><h1>Vistorias</h1><p>Olá, ${esc(me.nome || Auth.account.name || '')}.</p></section>
      ${!me.found && !C.DEMO ? `<div class="card warn"><p>Seu e-mail (${esc(Auth.email())}) não está na lista <b>Usuarios</b> do SharePoint. Peça ao administrador para cadastrá-lo; sem isso, o relatório sai sem seu CREA.</p></div>` : ''}
      <a class="btn pri big" href="#/nova">+ Nova vistoria</a>
      <h2 class="sub">Abertas</h2>${ab.length ? ab.map(card).join('') : '<p class="muted">Nenhuma vistoria aberta.</p>'}
      <h2 class="sub">Emitidas</h2>${em.length ? em.map(card).join('') : '<p class="muted">Nenhum relatório emitido ainda.</p>'}`;
  }

  /* ---------- nova vistoria ---------- */
  function nova() {
    const opt = (l, f, sel) => l.map(x => `<option value="${esc(x.id)}"${x.id === sel ? ' selected' : ''}>${esc(f(x))}</option>`).join('');
    app.innerHTML = `<section class="head"><a href="#/" class="back">‹ Vistorias</a><h1>Nova vistoria</h1></section>
      <form id="f" class="form">
        <label>Cliente<select id="cli" required><option value="">Selecione</option>${opt(ref.clientes, c => c.nome)}</select></label>
        <label>Contrato<select id="ctr"><option value="">Sem contrato</option></select></label>
        <label>Empresa emissora do relatório<select id="emp" required>${opt(ref.empresas, e => e.nome, me.empresaId)}</select></label>
        <label>Projeto<input id="proj" required maxlength="120" placeholder="Ex.: Loteamento Vale Verde · Fase 2"></label>
        <label>Local (cidade/UF)<input id="loc" required maxlength="80" placeholder="Ex.: Jundiaí/SP"></label>
        <label>Data da vistoria<input id="dt" type="date" required value="${today()}"></label>
        <button class="btn pri big" type="submit">Continuar para as condições ambientais</button>
      </form>`;
    const cli = $('#cli'), ctr = $('#ctr'), emp = $('#emp');
    cli.onchange = () => { ctr.innerHTML = '<option value="">Sem contrato</option>' + opt(ref.contratos.filter(c => c.clienteId === cli.value), c => c.numero); };
    ctr.onchange = () => { const c = ref.contratos.find(x => x.id === ctr.value); if (c && c.empresaId) emp.value = c.empresaId; };
    $('#f').onsubmit = async e => {
      e.preventDefault();
      const all = await DB.all('vistorias');
      const ctrObj = ref.contratos.find(x => x.id === ctr.value);
      const v = { id: uid(), spId: null, numero: null, clienteId: cli.value, contratoId: ctr.value, empresaId: emp.value, projeto: $('#proj').value.trim(),
        local: $('#loc').value.trim(), data: $('#dt').value, vistEmail: Auth.email(), vistNome: me.nome || Auth.account.name || '', condicoes: {},
        resumo: '', descricao: '', anexos: [], situacao: 'Aberta', guardarFotos: !!(ctrObj && ctrObj.guardar), dirty: true, criadoEm: new Date().toISOString() };
      if (C.DEMO) v.numero = 1 + all.filter(x => x.clienteId === v.clienteId).reduce((m, x) => Math.max(m, x.numero || 0), 0);
      await DB.put('vistorias', v); Sync.count();
      location.hash = `#/v/${v.id}/cond`;
    };
  }

  /* ---------- condições ambientais ---------- */
  function condicoes(v) {
    const locked = v.situacao === 'Emitida';
    const c = { ...(v.condicoes || {}) };
    const row = ([k, label]) => `<fieldset class="chips" data-k="${k}"><legend>${esc(label)}</legend>${(ref.listas[k] || []).map(o => `<button type="button" role="radio" aria-checked="${c[k] === o.texto}" data-v="${esc(o.texto)}"${locked ? ' disabled' : ''}>${esc(o.texto)}</button>`).join('')}
      ${k === 'obra' ? `<input id="outro" placeholder="Qual? (quando Outro)" maxlength="60" value="${esc(c.obraOutro || '')}" ${c.obra === 'Outro' ? '' : 'hidden'}${locked ? ' disabled' : ''}>` : ''}</fieldset>`;
    app.innerHTML = `<section class="head"><a href="#/v/${esc(v.id)}" class="back">‹ ${esc(vnum(v))}</a><h1>Condições ambientais</h1><p>Primeiro passo da vistoria: marque uma opção em cada item.</p></section>
      ${C.CLIMA_AUTOMATICO && !locked ? '<button type="button" class="btn" id="clima">Sugerir condição climática</button>' : ''}
      <div class="form">${SEED.condicoes.map(row).join('')}</div>
      ${locked ? '' : '<button type="button" class="btn pri big" id="ok">Salvar e ir para os pontos</button>'}`;
    app.querySelectorAll('.chips').forEach(fs => fs.addEventListener('click', e => {
      const b = e.target.closest('button[data-v]'); if (!b || locked) return;
      c[fs.dataset.k] = b.dataset.v;
      fs.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', x === b));
      if (fs.dataset.k === 'obra') { const o = $('#outro'); o.hidden = b.dataset.v !== 'Outro'; if (!o.hidden) o.focus(); }
    }));
    const cb = $('#clima');
    if (cb) cb.onclick = async () => {
      try {
        const p = await new Promise((r, j) => navigator.geolocation.getCurrentPosition(r, j, { timeout: 15000 }));
        const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.coords.latitude}&longitude=${p.coords.longitude}&current=weather_code,precipitation`)).json();
        const code = w.current.weather_code, pr = w.current.precipitation;
        const t = pr > 4 || code >= 65 ? 'Chuva forte' : pr > 0 || (code >= 51 && code < 65) || code >= 80 ? 'Chuva leve' : code >= 2 ? 'Nublado' : 'Tempo bom';
        const b = app.querySelector(`[data-k="clima"] button[data-v="${t}"]`); if (b) b.click();
        toast('Sugestão: ' + t + '. Confira antes de salvar.');
      } catch (e) { alertBox('Não foi possível consultar o clima agora. Marque manualmente.'); }
    };
    const ok = $('#ok');
    if (ok) ok.onclick = async () => {
      if (c.obra === 'Outro') c.obraOutro = $('#outro').value.trim(); else delete c.obraOutro;
      const falta = SEED.condicoes.filter(([k]) => !c[k]).map(([, l]) => l);
      if (falta.length) return alertBox('Falta marcar: ' + falta.join(', ') + '.');
      if (c.obra === 'Outro' && !c.obraOutro) return alertBox('Informe qual é o tipo de obra em "Outro".');
      v.condicoes = c; v.dirty = true; await DB.put('vistorias', v); Sync.count();
      location.hash = `#/v/${v.id}/pontos`;
    };
  }
  const condOk = v => SEED.condicoes.every(([k]) => (v.condicoes || {})[k]);

  /* ---------- detalhe da vistoria ---------- */
  async function detalhe(v, tab) {
    const cli = ref.clientes.find(c => c.id === v.clienteId);
    const open = v.situacao !== 'Emitida';
    const tabs = [['pontos', 'Pontos'], ['revisao', 'Revisão'], ['emitir', open ? 'Emitir' : 'Relatório']];
    app.innerHTML = `<section class="head"><a href="#/" class="back">‹ Vistorias</a><h1>${esc(vnum(v))}</h1>
      <p>${esc(cli ? cli.nome : '')} · ${esc(v.projeto)} · ${esc(dmy(v.data))}</p>${open ? '' : `<p><span class="tag ok">Emitida · ${esc(v.numeroRelatorio)}</span></p>`}</section>
      <nav class="tabs" role="tablist">${tabs.map(([k, t]) => `<a role="tab" href="#/v/${esc(v.id)}/${k}" aria-selected="${k === tab}">${t}</a>`).join('')}</nav><div id="tab"></div>`;
    const el = $('#tab');
    if (tab === 'revisao') return revisao(v, el, open);
    if (tab === 'emitir') return emitir(v, el, open);
    const pts = (await DB.by('pontos', 'vistoriaId', v.id)).filter(p => !p.excluido).sort((a, b) => a.numero - b.numero);
    const fotos = await DB.by('fotos', 'vistoriaId', v.id);
    const st = t => { const i = Math.max(0, ref.listas.status.findIndex(s => s.texto === t)); const s = ref.listas.status[i] || {}; return `<span class="st s${i % 4}" style="--c:${esc(s.cor || '#0b5d5b')}">${esc(t)}</span>`; };
    el.innerHTML = `${!condOk(v) ? `<div class="card warn"><p>Antes de incluir pontos, preencha as condições ambientais.</p><a class="btn pri" href="#/v/${esc(v.id)}/cond">Preencher condições</a></div>` : ''}
      ${open && condOk(v) ? `<a class="btn pri big" href="#/v/${esc(v.id)}/p/novo">+ Novo ponto</a>` : ''}
      ${pts.length ? pts.map(p => { const f = fotos.filter(x => x.pontoId === p.id).sort((a, b) => a.ordem - b.ordem)[0];
        return `<a class="pcard" href="#/v/${esc(v.id)}/p/${esc(p.id)}">${f && f.blob ? `<img alt="" src="${url(f.blob)}">` : '<span class="ph0"></span>'}<div><b>${Exp.code(p.numero)} · ${esc(p.titulo)}</b><small>${fotos.filter(x => x.pontoId === p.id).length} foto(s) · ${p.lat == null ? 'sem localização' : Number(p.lat).toFixed(5) + ', ' + Number(p.lng).toFixed(5)}</small></div>${st(p.status)}</a>`; }).join('')
        : '<p class="muted">Nenhum ponto registrado.</p>'}
      ${condOk(v) ? `<p class="muted small">Condições: ${esc(SEED.condicoes.map(([k]) => k === 'obra' && v.condicoes.obra === 'Outro' ? 'Outro: ' + v.condicoes.obraOutro : v.condicoes[k]).join(' · '))} ${open ? `· <a href="#/v/${esc(v.id)}/cond">editar</a>` : ''}</p>` : ''}`;
  }

  /* ---------- ponto ---------- */
  async function ponto(v, pid) {
    const open = v.situacao !== 'Emitida';
    const isNew = pid === 'novo';
    let p, saved = [];
    if (isNew) {
      if (!open || !condOk(v)) { location.hash = `#/v/${v.id}`; return; }
      if (!draft || draft.vistoriaId !== v.id) {
        const all = await DB.by('pontos', 'vistoriaId', v.id);
        draft = { id: uid(), vistoriaId: v.id, numero: 1 + all.reduce((m, x) => Math.max(m, x.numero), 0), titulo: '', status: '', texto: '', gps: null, gpsMsg: 'Capturando posição…', fotos: [], aceitaPrec: false };
        startGps();
      }
      p = draft;
    } else {
      p = await DB.get('pontos', pid);
      if (!p) { location.hash = `#/v/${v.id}`; return; }
      saved = (await DB.by('fotos', 'pontoId', p.id)).sort((a, b) => a.ordem - b.ordem);
      for (const f of saved) { try { await Sync.blobOf('fotos', f); } catch (e) { /* sem internet */ } }
      if (!draft || draft.id !== p.id) draft = { ...p, fotos: [], gps: p.lat == null ? null : { lat: p.lat, lng: p.lng, prec: p.prec, leituras: p.leituras, capturadoEm: p.capturadoEm }, semGps: p.lat == null };
      p = draft;
    }
    const nFotos = saved.length + p.fotos.length;
    const gps = p.gps;
    const lim = C.GPS_LIMITE_M;
    app.innerHTML = `<section class="head"><a href="#/v/${esc(v.id)}/pontos" class="back">‹ ${esc(vnum(v))}</a><h1>${Exp.code(p.numero)}${isNew ? ' · novo ponto' : ''}</h1></section>
      <div class="card gps">${gps ? `<b>${gps.lat.toFixed(6)}, ${gps.lng.toFixed(6)}</b><small>precisão ±${String(gps.prec).replace('.', ',')} m · ${gps.leituras} leitura(s) · ${hm(gps.capturadoEm)}</small>
        ${isNew && gps.prec > lim ? `<label class="chk warn"><input type="checkbox" id="aceita" ${p.aceitaPrec ? 'checked' : ''}> A precisão está acima de ${lim} m. Usar mesmo assim.</label>` : ''}
        ${isNew ? '<button type="button" class="btn sm" id="regps">Capturar de novo</button>' : '<small>Coordenadas travadas após salvar.</small>'}`
        : p.semGps ? `<b>Sem localização</b><small>Ponto registrado só com fotos da galeria.</small>${isNew ? '<button type="button" class="btn sm" id="regps">Capturar localização</button>' : ''}`
        : `<span>${esc(p.gpsMsg || '')}</span>${p.gpsErr ? '<button type="button" class="btn sm" id="regps">Tentar de novo</button>' : ''}${isNew ? '<button type="button" class="btn sm" id="semgps">Seguir sem localização (só galeria)</button>' : ''}`}</div>
      <div class="fotos">${saved.map((f, i) => `<figure>${f.blob ? `<img alt="Foto ${i + 1}" src="${url(f.blob)}">` : '<span class="ph0">sem internet</span>'}<figcaption>Foto ${i + 1}${f.origem === 'galeria' ? ' · galeria' : f.direcao != null ? ' · ' + f.direcao + '°' : ''}</figcaption></figure>`).join('')}
        ${p.fotos.map((f, i) => `<figure><img alt="Foto ${saved.length + i + 1}" src="${url(f.blob)}"><figcaption>Foto ${saved.length + i + 1}${f.origem === 'galeria' ? ' · galeria' : f.direcao != null ? ' · ' + f.direcao + '°' : ''} <button type="button" class="lnk" data-rm="${i}">remover</button></figcaption></figure>`).join('')}
        ${open && nFotos < 4 ? `<div class="addf2"><button type="button" class="addf" id="shot" ${gps ? '' : 'disabled'}><span>＋</span>Câmera<small>${gps ? 'com GPS e carimbo' : 'aguardando GPS'}</small></button><label class="addf"><span>＋</span>Galeria<small>sem coordenadas · ${nFotos}/4</small><input type="file" id="gal" accept="image/*" multiple hidden></label></div>` : ''}</div>
      <div class="form">
        <label>Título do ponto<input id="tit" maxlength="120" value="${esc(p.titulo)}" ${open ? '' : 'disabled'} placeholder="Ex.: Talude de corte · lote 12"></label>
        <fieldset class="chips" id="stt"><legend>Status</legend>${ref.listas.status.map((s, i) => `<button type="button" role="radio" class="s${i % 4}" style="--c:${esc(s.cor)}" aria-checked="${p.status === s.texto}" data-v="${esc(s.texto)}" ${open ? '' : 'disabled'}>${esc(s.texto)}</button>`).join('')}</fieldset>
        <label>Considerações e recomendações<textarea id="txt" rows="6" ${open ? '' : 'disabled'} placeholder="O que foi observado e o que o vistoriador recomenda">${esc(p.texto)}</textarea></label>
      </div>
      ${open ? `<button type="button" class="btn pri big" id="save">${isNew ? 'Salvar ponto' : 'Salvar alterações'}</button>${isNew ? '' : '<button type="button" class="btn danger" id="del">Excluir ponto</button>'}` : ''}`;

    const keep = () => { const t = $('#tit'), x = $('#txt'); if (t) p.titulo = t.value; if (x) p.texto = x.value; const a = $('#aceita'); if (a) p.aceitaPrec = a.checked; };
    app.oninput = keep;
    $('#stt').onclick = e => { const b = e.target.closest('button[data-v]'); if (!b || !open) return; p.status = b.dataset.v; $('#stt').querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', x === b)); };
    const rg = $('#regps'); if (rg) rg.onclick = () => { keep(); p.semGps = false; startGps(); };
    const sg = $('#semgps'); if (sg) sg.onclick = () => { keep(); p.semGps = true; p.gps = null; if (p.gpsCtl && p.gpsCtl.stop) p.gpsCtl.stop(); route(); };
    const gal = $('#gal');
    if (gal) gal.onchange = async () => {
      keep();
      const files = [...gal.files].slice(0, 4 - nFotos);
      let ordem = nFotos;
      for (const file of files) {
        ordem++;
        const r = await Cam.fromFile(file, when => [`Imagem da galeria · arquivo de ${when.toLocaleDateString('pt-BR')} ${when.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`,
          `InspecTo · ${vnum(v)} · ${Exp.code(p.numero)} · foto ${ordem}`]);
        if (!r) continue;
        r.hash = await sha256(r.blob); r.id = uid(); r.ordem = ordem;
        if (isNew) p.fotos.push(r);
        else await DB.put('fotos', { id: r.id, pontoId: p.id, vistoriaId: v.id, ordem, blob: r.blob, hash: r.hash, capturadaEm: r.capturadaEm, direcao: null, origem: 'galeria', w: r.w, h: r.h, enviado: false, conferido: false });
      }
      if (!isNew) { await Sync.audit('Foto da galeria adicionada', Exp.code(p.numero)); Sync.count(); }
      route();
    };
    app.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { keep(); p.fotos.splice(+b.dataset.rm, 1); route(); });
    const sh = $('#shot');
    if (sh) sh.onclick = async () => {
      keep();
      const ordem = nFotos + 1;
      const r = await Cam.capture((when, dir) => [
        `${when.toLocaleDateString('pt-BR')} ${when.toLocaleTimeString('pt-BR')} · ${p.gps.lat.toFixed(6)}, ${p.gps.lng.toFixed(6)} · ±${p.gps.prec} m${dir != null ? ' · ' + dir + '°' : ''}`,
        `InspecTo · ${vnum(v)} · ${Exp.code(p.numero)} · foto ${ordem}`]);
      if (!r) return;
      r.hash = await sha256(r.blob); r.id = uid(); r.ordem = ordem; r.origem = 'camera';
      if (isNew) { p.fotos.push(r); route(); }
      else {
        await DB.put('fotos', { id: r.id, pontoId: p.id, vistoriaId: v.id, ordem, blob: r.blob, hash: r.hash, capturadaEm: r.capturadaEm, direcao: r.direcao, origem: 'camera', w: r.w, h: r.h, enviado: false, conferido: false });
        await Sync.audit('Foto adicionada', Exp.code(p.numero)); Sync.count(); route();
      }
    };
    const sv = $('#save');
    if (sv) sv.onclick = async () => {
      keep();
      const err = [];
      const temCamera = saved.concat(p.fotos).some(f => f.origem !== 'galeria');
      if (!p.gps && temCamera) err.push('a posição GPS (fotos da câmera exigem localização)');
      if (isNew && p.gps && p.gps.prec > lim && !p.aceitaPrec) err.push(`a confirmação da precisão acima de ${lim} m`);
      if (saved.length + p.fotos.length < 1) err.push('ao menos 1 foto');
      if (!p.titulo.trim()) err.push('o título');
      if (!p.status) err.push('o status');
      if (!p.texto.trim()) err.push('as considerações e recomendações');
      if (err.length) return alertBox('Falta: ' + err.join(', ') + '.');
      const rec = { id: p.id, spId: p.spId || null, vistoriaId: v.id, numero: p.numero, titulo: p.titulo.trim(), lat: p.gps ? p.gps.lat : null, lng: p.gps ? p.gps.lng : null, prec: p.gps ? p.gps.prec : null,
        leituras: p.gps ? p.gps.leituras : 0, capturadoEm: p.gps ? p.gps.capturadoEm : new Date().toISOString(), status: p.status, texto: p.texto.trim(), excluido: false, motivo: '', dirty: true };
      await DB.put('pontos', rec);
      for (const f of p.fotos) await DB.put('fotos', { id: f.id, pontoId: p.id, vistoriaId: v.id, ordem: f.ordem, blob: f.blob, hash: f.hash, capturadaEm: f.capturadaEm, direcao: f.direcao, origem: f.origem || 'camera', w: f.w, h: f.h, enviado: false, conferido: false });
      draft = null; Sync.count(); toast('Ponto salvo'); Sync.run({ withPull: false });
      location.hash = `#/v/${v.id}/pontos`;
    };
    const dl = $('#del');
    if (dl) dl.onclick = async () => {
      const motivo = await modal('<h2>Excluir ponto</h2><p>As fotos e coordenadas não podem ser corrigidas; para refazer, exclua o ponto e registre outro. A exclusão fica no histórico.</p><label>Motivo<input id="mot" maxlength="200"></label>',
        [{ t: 'Cancelar', val: () => null }, { t: 'Excluir', cls: 'danger', val: m => m.querySelector('#mot').value.trim() || null }]);
      if (!motivo) return;
      const rec = await DB.get('pontos', p.id); rec.excluido = true; rec.motivo = motivo; rec.dirty = true; await DB.put('pontos', rec);
      await Sync.audit('Ponto excluído', Exp.code(rec.numero), motivo); draft = null; Sync.count();
      location.hash = `#/v/${v.id}/pontos`;
    };
  }
  function startGps() {
    const d = draft; d.gps = null; d.gpsErr = false; d.gpsMsg = 'Capturando posição…';
    if (d.gpsCtl && d.gpsCtl.stop) d.gpsCtl.stop(); d.gpsCtl = {};
    Cam.gps((n, N, acc) => { if (draft === d && !d.gps) { d.gpsMsg = `Capturando posição… leitura ${n} de ${N} · melhor precisão ±${Math.round(acc)} m`; const g = document.querySelector('.card.gps span'); if (g) g.textContent = d.gpsMsg; } }, d.gpsCtl)
      .then(r => { if (d.semGps) return; d.gps = r; if (draft === d) route(); })
      .catch(e => { d.gpsErr = true; d.gpsMsg = e.message; if (draft === d) route(); });
  }

  /* ---------- revisão: resumo, descrição, mapa e anexos ---------- */
  async function revisao(v, el, open) {
    const arqs = await DB.by('arquivos', 'vistoriaId', v.id);
    for (const a of arqs) { try { await Sync.blobOf('arquivos', a); } catch (e) { /* sem internet */ } }
    const mapa = arqs.find(a => a.tipo === 'mapa');
    const anx = (v.anexos || []).map(x => ({ ...x, a: arqs.find(y => y.id === x.arquivoId) })).filter(x => x.a);
    const dis = open ? '' : 'disabled';
    el.innerHTML = `<div class="form">
        <label>Resumo executivo <small>(início do relatório, obrigatório)</small><textarea id="res" rows="7" ${dis}>${esc(v.resumo)}</textarea></label>
      </div>
      <h2 class="sub">Mapa de locação dos pontos <small>opcional · sai antes dos pontos vistoriados, com a tabela de coordenadas</small></h2>
      <p class="muted small">1. Exporte o KML. 2. Abra no Google Earth, My Maps ou outra ferramenta e faça um print ou exporte a imagem do mapa. 3. Toque em <b>Importar imagem do mapa</b>, mantendo visível a marca da ferramenta.</p>
      <div class="row"><button type="button" class="btn" id="kml">Exportar KML</button><button type="button" class="btn" id="csv">Exportar CSV</button></div>
      ${mapa ? `<figure class="mapa">${mapa.blob ? `<img alt="Mapa importado" src="${url(mapa.blob)}">` : '<span class="ph0">sem internet</span>'}${open ? '<button type="button" class="lnk" id="rmMapa">remover mapa</button>' : ''}</figure>`
        : open ? '<label class="btn pri file">Importar imagem do mapa<input type="file" id="mapa" accept="image/*" hidden></label>' : '<p class="muted">Sem mapa: a seção não aparece no relatório.</p>'}
      <div class="form">
        <label>Descrição e observações da vistoria <small>(final do relatório)</small><textarea id="desc" rows="7" ${dis}>${esc(v.descricao)}</textarea></label>
      </div>
      <h2 class="sub">Outras imagens <small>opcional · saem no final do relatório, depois da descrição</small></h2>
      <p class="muted small">Croquis, plantas, documentos. Para o mapa dos pontos, use o botão Importar imagem do mapa acima.</p>
      ${anx.map((x, i) => `<figure class="anx">${x.a.blob ? `<img alt="" src="${url(x.a.blob)}">` : '<span class="ph0"></span>'}<figcaption>${esc(x.titulo)}${open ? ` <button type="button" class="lnk" data-rmanx="${i}">remover</button>${!mapa ? ` <button type="button" class="lnk ok" data-mapa="${i}">usar como mapa</button>` : ''}` : ''}</figcaption></figure>`).join('') || '<p class="muted">Nenhuma imagem anexada.</p>'}
      ${open ? '<div class="form"><label>Título da imagem<input id="anxt" maxlength="100" placeholder="Ex.: Croqui de localização"></label><label class="btn file">Escolher imagem (câmera ou galeria)<input type="file" id="anxf" accept="image/*" hidden></label></div>' : ''}`;
    const save = () => { revPend = { id: v.id, resumo: $('#res').value, descricao: $('#desc').value }; clearTimeout(revTmr); revTmr = setTimeout(flushRev, 500); };
    if (open) { $('#res').oninput = save; $('#desc').oninput = save; }
    const pontosV = async () => (await DB.by('pontos', 'vistoriaId', v.id)).filter(p => !p.excluido && p.lat != null).sort((a, b) => a.numero - b.numero);
    const nome = `InspecTo_${v.numero ? 'VT' + String(v.numero).padStart(3, '0') : 'VT-prov'}`;
    $('#kml').onclick = async () => { const p = await pontosV(); if (!p.length) return alertBox('Não há pontos com localização para exportar.'); Exp.save(Exp.kml(v, p, ref.listas.status, nome), nome + '.kml'); };
    $('#csv').onclick = async () => { const p = await pontosV(); if (!p.length) return alertBox('Não há pontos com localização para exportar.'); Exp.save(Exp.csv(p), nome + '.csv'); };
    const mi = $('#mapa');
    if (mi) mi.onchange = async () => { const f = mi.files[0]; if (!f) return; await DB.put('arquivos', { id: uid(), vistoriaId: v.id, tipo: 'mapa', titulo: 'Mapa de locação', blob: f, hash: await sha256(f), enviado: false }); Sync.count(); route(); };
    const rm = $('#rmMapa');
    if (rm) rm.onclick = async () => { if (!await confirmBox('Remover o mapa do relatório?', 'Remover')) return; await DB.del('arquivos', mapa.id); const x = await DB.get('vistorias', v.id); x.mapaCaminho = ''; x.dirty = true; await DB.put('vistorias', x); route(); };
    el.querySelectorAll('[data-rmanx]').forEach(b => b.onclick = async () => { const x = await DB.get('vistorias', v.id); const it = anx[+b.dataset.rmanx]; x.anexos = x.anexos.filter(a => a.arquivoId !== it.arquivoId); x.dirty = true; await DB.put('vistorias', x); await DB.del('arquivos', it.arquivoId); route(); });
    el.querySelectorAll('[data-mapa]').forEach(b => b.onclick = async () => {
      const it = anx[+b.dataset.mapa], a = await DB.get('arquivos', it.arquivoId);
      a.tipo = 'mapa'; a.titulo = 'Mapa de locação'; a.enviado = false; await DB.put('arquivos', a);
      const x = await DB.get('vistorias', v.id); x.anexos = x.anexos.filter(y => y.arquivoId !== it.arquivoId); x.dirty = true; await DB.put('vistorias', x);
      Sync.count(); toast('Imagem movida para o mapa de locação'); route();
    });
    const af = $('#anxf');
    if (af) af.onchange = async () => {
      const f = af.files[0], t = $('#anxt').value.trim();
      if (!f) return; if (!t) { af.value = ''; return alertBox('Escreva o título da imagem antes de escolher o arquivo.'); }
      const id = uid(); await DB.put('arquivos', { id, vistoriaId: v.id, tipo: 'anexo', titulo: t, blob: f, hash: await sha256(f), enviado: false });
      const x = await DB.get('vistorias', v.id); x.anexos = [...(x.anexos || []), { arquivoId: id, titulo: t }]; x.dirty = true; await DB.put('vistorias', x); Sync.count(); route();
    };
  }

  /* ---------- emissão e envio ---------- */
  async function dadosRel(v, preview, numero, emitidaEm) {
    const pts = (await DB.by('pontos', 'vistoriaId', v.id)).filter(p => !p.excluido).sort((a, b) => a.numero - b.numero);
    const fotos = await DB.by('fotos', 'vistoriaId', v.id), arqs = await DB.by('arquivos', 'vistoriaId', v.id);
    for (const p of pts) {
      p.fotos = fotos.filter(f => f.pontoId === p.id).sort((a, b) => a.ordem - b.ordem);
      for (const f of p.fotos) if (!(await Sync.blobOf('fotos', f))) throw new Error('A foto ' + f.ordem + ' do ponto ' + Exp.code(p.numero) + ' não está neste aparelho. Conecte-se à internet para baixá-la.');
    }
    const mapa = arqs.find(a => a.tipo === 'mapa'); if (mapa) await Sync.blobOf('arquivos', mapa);
    const anexos = [];
    for (const x of v.anexos || []) { const a = arqs.find(y => y.id === x.arquivoId); if (a && await Sync.blobOf('arquivos', a)) anexos.push({ titulo: x.titulo, blob: a.blob }); }
    const emp = ref.empresas.find(e => e.id === v.empresaId) || { nome: '' };
    const u = ref.usuarios.find(x => x.email === String(v.vistEmail).toLowerCase()) || { nome: v.vistNome };
    const cli = ref.clientes.find(c => c.id === v.clienteId);
    return { v, preview, numero, emitidaEm, empresa: emp, logoBlob: await Sync.logo(emp), cliente: cli ? cli.nome : '',
      vist: [((u.trat ? u.trat + ' ' : '') + (u.nome || v.vistNome)), u.crea].filter(Boolean).join(' · '),
      listas: ref.listas, condDefs: SEED.condicoes, pontos: pts, mapaBlob: mapa && mapa.blob, anexos };
  }
  async function pendencias(v) {
    const pts = (await DB.by('pontos', 'vistoriaId', v.id)).filter(p => !p.excluido);
    const fotos = await DB.by('fotos', 'vistoriaId', v.id);
    const inc = pts.filter(p => !p.titulo || !p.status || !p.texto || !fotos.some(f => f.pontoId === p.id));
    return [
      ['Condições ambientais preenchidas', condOk(v)],
      ['Ao menos 1 ponto registrado', pts.length > 0],
      ['Todos os pontos com título, status, foto e recomendações', pts.length > 0 && !inc.length, inc.map(p => Exp.code(p.numero)).join(', ')],
      ['Resumo executivo preenchido', !!(v.resumo || '').trim()],
      ['Descrição e observações preenchidas', !!(v.descricao || '').trim()]
    ];
  }
  const abrirPdf = (blob, nome) => modal(`<h2>${esc(nome)}</h2><p>PDF pronto.</p><p><a class="btn pri" href="${url(blob)}" target="_blank" rel="noopener">Abrir PDF</a> <a class="btn" href="${url(blob)}" download="${esc(nome)}.pdf">Baixar</a></p>`, [{ t: 'Fechar' }]);

  async function emitir(v, el, open) {
    if (open) {
      const pend = await pendencias(v), okAll = pend.every(x => x[1]);
      el.innerHTML = `<h2 class="sub">Antes de emitir</h2><ul class="check">${pend.map(([t, ok, d]) => `<li class="${ok ? 'ok' : 'no'}">${esc(t)}${d ? ` <small>(${esc(d)})</small>` : ''}</li>`).join('')}</ul>
        <p class="muted small">A emissão gera o número do relatório, monta o PDF e fecha a vistoria: depois disso nada pode ser alterado.${C.DEMO ? '' : ' É preciso estar com internet.'}</p>
        <button type="button" class="btn" id="prev">Gerar prévia</button>
        <button type="button" class="btn pri big" id="emit" ${okAll ? '' : 'disabled'}>Emitir relatório</button>`;
      $('#prev').onclick = async () => {
        const b = $('#prev'); b.disabled = true; b.textContent = 'Montando prévia…';
        try { const r = await Rel.build(await dadosRel(v, true, 'PRÉVIA', '')); abrirPdf(r.blob, 'Prévia do relatório'); }
        catch (e) { alertBox(e.message); }
        b.disabled = false; b.textContent = 'Gerar prévia';
      };
      $('#emit').onclick = async () => {
        if (!await confirmBox('Emitir o relatório? A vistoria será fechada e não poderá mais ser alterada.', 'Emitir')) return;
        const b = $('#emit'); b.disabled = true; b.textContent = 'Emitindo…';
        try {
          const r = await Sync.emitir(v, (vv, num, quando) => dadosRel(vv, false, num, quando).then(Rel.build));
          toast('Relatório ' + r.v.numeroRelatorio + ' emitido'); route();
        } catch (e) { console.error(e); alertBox('Não foi possível emitir: ' + e.message); b.disabled = false; b.textContent = 'Emitir relatório'; }
      };
      return;
    }
    const contatos = ref.contatos.filter(c => c.clienteId === v.clienteId && c.email);
    const cli = ref.clientes.find(c => c.id === v.clienteId);
    let envs = []; try { envs = await Sync.envios(v); } catch (e) { /* sem internet */ }
    el.innerHTML = `<div class="card"><p><b>${esc(v.numeroRelatorio)}</b> · emitido em ${esc(dmy(v.emitidaEm))} às ${esc(hm(v.emitidaEm))}</p><p class="muted small">Código de integridade (SHA-256): <code>${esc(v.pdfHash || '')}</code></p>
        <button type="button" class="btn pri" id="pdf">Abrir PDF</button></div>
      <h2 class="sub">Enviar ao cliente</h2>
      ${contatos.length ? `<div class="form"><fieldset class="list"><legend>Destinatários</legend>${contatos.map(c => `<label class="chk"><input type="checkbox" value="${esc(c.email)}" ${c.recebe ? 'checked' : ''}> ${esc(c.nome)} <small>${esc(c.email)}</small></label>`).join('')}</fieldset>
        <label>Assunto<input id="ass" value="${esc(`Relatório de Vistoria Técnica ${v.numeroRelatorio} · ${cli ? cli.nome : ''}`)}"></label>
        <label>Mensagem<textarea id="msg" rows="5">${esc(`Prezados,\n\nSegue em anexo o Relatório de Vistoria Técnica ${v.numeroRelatorio}, referente à vistoria de ${dmy(v.data)} (${v.projeto}).\n\nAtenciosamente,\n${me.nome || v.vistNome}`)}</textarea></label>
        <button type="button" class="btn pri big" id="send">Enviar relatório</button></div>`
        : '<p class="muted">Nenhum contato com e-mail cadastrado para este cliente. Cadastre na lista Contatos do SharePoint.</p>'}
      <h2 class="sub">Envios</h2>${envs.length ? `<ul class="hist">${envs.map(e => `<li><b>${esc(e.Status)}</b> · ${esc(dmy(e.Created))} ${esc(hm(e.Created))}<small>${esc(e.Destinatarios)}</small></li>`).join('')}</ul>` : '<p class="muted">Nenhum envio registrado.</p>'}`;
    $('#pdf').onclick = async () => { try { const b = await Sync.pdfDe(v); if (!b) return alertBox('PDF indisponível neste aparelho. Conecte-se à internet.'); abrirPdf(b, v.numeroRelatorio); } catch (e) { alertBox(e.message); } };
    const sd = $('#send');
    if (sd) sd.onclick = async () => {
      const emails = [...el.querySelectorAll('.list input:checked')].map(i => i.value);
      if (!emails.length) return alertBox('Marque ao menos um destinatário.');
      if (!C.DEMO && !navigator.onLine) return alertBox('O envio precisa de internet.');
      sd.disabled = true; sd.textContent = 'Enviando…';
      try { await Sync.enviar(v, emails, $('#ass').value, $('#msg').value); toast(C.DEMO ? 'Demonstração: envio registrado, nenhum e-mail foi enviado' : 'Envio solicitado. O e-mail sai em alguns minutos.'); route(); }
      catch (e) { alertBox('Não foi possível solicitar o envio: ' + e.message); sd.disabled = false; sd.textContent = 'Enviar relatório'; }
    };
  }

  /* ---------- início do app ---------- */
  async function boot() {
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* opcional */ }
    let acc;
    try { acc = await Auth.init(); } catch (e) { app.innerHTML = `<div class="card err"><p>${esc(e.message)}</p></div>`; return; }
    if (!acc) {
      $('#top').innerHTML = '';
      app.innerHTML = `<section class="login"><svg viewBox="0 0 64 72" aria-hidden="true"><use href="#sym"/></svg><h1>Inspec<b>To</b></h1><p>Relatório de Vistoria Técnica</p>
        <button type="button" class="btn pri big" id="in">Entrar com a conta Microsoft</button><p class="muted small">Usuários da Traço entram com o e-mail em que receberam o convite.</p></section>`;
      $('#in').onclick = () => { if (!navigator.onLine) return alertBox('O primeiro acesso precisa de internet.'); Auth.login(); };
      return;
    }
    ref = await DB.kv('ref');
    if (navigator.onLine || C.DEMO) { try { ref = await Sync.loadRef(); } catch (e) { console.warn(e); if (!ref) { app.innerHTML = `<div class="card err"><p>Não foi possível ler os cadastros do SharePoint: ${esc(e.message)}</p></div>`; return; } } }
    if (!ref) { app.innerHTML = '<div class="card err"><p>Abra o app com internet uma vez para baixar os cadastros.</p></div>'; return; }
    const u = ref.usuarios.find(x => x.email === Auth.email());
    me = u ? { ...u, found: true } : { nome: Auth.account.name || '', trat: '', crea: '', perfil: 'Vistoriador', empresaId: '', found: false };
    topbar();
    addEventListener('hashchange', route);
    addEventListener('online', () => { Sync.run(); Sync.count(); });
    addEventListener('offline', () => Sync.count());
    setInterval(() => Sync.run({ withPull: false }), 5 * 60 * 1000);
    await route();
    Sync.run().then(() => { if (!location.hash || location.hash === '#/') route(); });
  }
  boot();
})();
