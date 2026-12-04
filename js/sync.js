/* Sincronização entre o aparelho e o SharePoint
   Regra: o que está no aparelho e ainda não foi enviado tem prioridade. Nada é apagado do aparelho antes de confirmado. */
window.Sync = (() => {
  const C = window.INSPECTO_CONFIG;
  const S = { running: false, pending: 0, lastError: '', lastOk: null };
  const subs = new Set();
  const emit = () => subs.forEach(f => f(S));
  const two = n => String(n).padStart(2, '0');

  /* ---------- dados de referência (cadastros) ---------- */
  function seedRef() {
    const E = SEED, listas = { status: E.listas.status.map(([texto, cor]) => ({ texto, cor })) };
    E.condicoes.forEach(([k]) => { listas[k] = E.listas[k].map(texto => ({ texto })); });
    return {
      empresas: E.empresas.map((e, i) => ({ id: String(i + 1), nome: e.nome, razao: e.razao, cnpj: '', endereco: '', logo: '' })),
      clientes: E.clientes.map((c, i) => ({ id: String(i + 1), nome: c.nome })),
      contratos: E.contratos.map((c, i) => ({ id: String(i + 1), numero: c.numero, clienteId: String(E.clientes.findIndex(x => x.nome === c.cliente) + 1), empresaId: String(E.empresas.findIndex(x => x.nome === c.empresa) + 1), guardar: false })),
      contatos: E.demo.contatos.map((c, i) => ({ id: String(i + 1), ...c })),
      usuarios: E.demo.usuarios, listas
    };
  }

  async function loadRef() {
    if (C.DEMO) { let r = await DB.kv('ref'); if (!r) { r = seedRef(); await DB.kv('ref', r); } return r; }
    const [emp, cli, con, ctr, usu, lis] = await Promise.all([
      G.items('Empresas'), G.items('Clientes'), G.items('Contatos'), G.items('Contratos'), G.items('Usuarios'), G.items('ListasClassificacao')]);
    const yes = v => v !== false && v !== 0 && v !== '0';
    const listas = {};
    lis.filter(l => yes(l.Ativa)).sort((a, b) => (a.Ordem || 0) - (b.Ordem || 0)).forEach(l => {
      (listas[l.Lista] = listas[l.Lista] || []).push({ texto: l.Title, cor: l.Cor || '' });
    });
    const ref = {
      empresas: emp.map(e => ({ id: e.id, nome: e.Title, razao: e.RazaoSocial || e.Title, cnpj: e.CNPJ || '', endereco: e.Endereco || '', logo: e.LogoArquivo || '' })),
      clientes: cli.filter(c => yes(c.Ativo)).map(c => ({ id: c.id, nome: c.NomeRelatorio || c.Title })),
      contatos: con.filter(c => yes(c.Ativo)).map(c => ({ id: c.id, clienteId: String(c.ClienteLookupId || ''), nome: c.Title, email: c.Email || '', recebe: yes(c.RecebeRelatorio) })),
      contratos: ctr.filter(c => c.Situacao !== 'Encerrado').map(c => ({ id: c.id, numero: c.Title, clienteId: String(c.ClienteLookupId || ''), empresaId: String(c.EmpresaLookupId || ''), guardar: c.GuardarFotos === true })),
      usuarios: usu.filter(u => yes(u.Ativo)).map(u => ({ email: String(u.Email || '').toLowerCase(), nome: u.Title, trat: u.Tratamento || '', crea: u.CREA || '', perfil: u.Perfil || 'Vistoriador', empresaId: String(u.EmpresaLookupId || '') })),
      listas
    };
    await DB.kv('ref', ref);
    return ref;
  }

  /* ---------- pendências ---------- */
  async function count() {
    const [v, p, f, a, au] = await Promise.all([DB.all('vistorias'), DB.all('pontos'), DB.all('fotos'), DB.all('arquivos'), DB.kv('audit')]);
    S.pending = v.filter(x => x.dirty).length + p.filter(x => x.dirty).length + f.filter(x => !x.enviado).length + a.filter(x => !x.enviado).length + ((au || []).length);
    emit(); return S.pending;
  }

  async function audit(acao, item, detalhe = '') {
    const q = (await DB.kv('audit')) || [];
    q.push({ acao, item, detalhe, quando: new Date().toISOString(), usuario: Auth.email() });
    await DB.kv('audit', q);
  }

  /* ---------- envio ao SharePoint ---------- */
  const vFields = (v, ref) => {
    const cli = ref.clientes.find(c => c.id === v.clienteId);
    const f = {
      Title: `VT ${v.numero || 'provisória'} · ${cli ? cli.nome : ''}`.slice(0, 250), AppId: v.id,
      ClienteLookupId: v.clienteId, ContratoLookupId: v.contratoId || null, EmpresaLookupId: v.empresaId,
      Numero: v.numero || null, Projeto: v.projeto || '', Local: v.local || '', DataVistoria: v.data + 'T12:00:00Z',
      VistoriadorEmail: v.vistEmail, VistoriadorNome: v.vistNome, Condicoes: JSON.stringify(v.condicoes || {}),
      ResumoExecutivo: v.resumo || '', Descricao: v.descricao || '', Situacao: v.situacao, GuardarFotos: !!v.guardarFotos,
      Mapa: v.mapaCaminho || '', Anexos: JSON.stringify(v.anexosRemotos || [])
    };
    Object.keys(f).forEach(k => { if (f[k] === null || f[k] === '' && /LookupId$/.test(k)) delete f[k]; });
    return f;
  };
  const pFields = p => ({ Title: p.titulo || '', AppId: p.id, VistoriaAppId: p.vistoriaId, Numero: p.numero, Latitude: p.lat, Longitude: p.lng,
    Precisao: p.prec, Leituras: p.leituras, CapturadoEm: p.capturadoEm, Status: p.status || '', Consideracoes: p.texto || '',
    Excluido: !!p.excluido, MotivoExclusao: p.motivo || '' });
  const semNulos = o => { Object.keys(o).forEach(k => { if (o[k] === null || o[k] === undefined) delete o[k]; }); return o; };

  async function nextNumero(clienteId) {
    const all = await G.items('Vistorias', 'Numero,ClienteLookupId');
    return 1 + all.filter(x => String(x.ClienteLookupId) === String(clienteId)).reduce((m, x) => Math.max(m, +x.Numero || 0), 0);
  }

  async function pushVistoria(v, ref) {
    if (!v.spId) {
      v.numero = await nextNumero(v.clienteId);
      v.spId = await G.create('Vistorias', vFields(v, ref));
      v.dirty = false; await DB.put('vistorias', v);
      await audit('Vistoria criada', 'VT ' + v.numero);
    }
    const pontos = await DB.by('pontos', 'vistoriaId', v.id);
    for (const p of pontos.filter(x => x.dirty)) {
      if (!p.spId) p.spId = await G.create('Pontos', semNulos(pFields(p))); else await G.update('Pontos', p.spId, semNulos(pFields(p)));
      p.dirty = false; await DB.put('pontos', p);
    }
    const fotos = await DB.by('fotos', 'vistoriaId', v.id);
    for (const f of fotos.filter(x => !x.enviado)) {
      const p = pontos.find(x => x.id === f.pontoId);
      f.caminho = `${v.id}/P${two(p ? p.numero : 0)}_${f.ordem}_${f.id.slice(0, 8)}.jpg`;
      await G.upload('Fotos', f.caminho, f.blob);
      const back = await G.download('Fotos', f.caminho);           // conferência do hash (RF-28)
      f.conferido = (await sha256(back)) === f.hash;
      if (!f.conferido) { await audit('Hash divergente', f.caminho); throw new Error('A foto ' + f.caminho + ' chegou diferente ao SharePoint. Tente sincronizar de novo.'); }
      f.spId = await G.create('FotosRegistros', { Title: f.caminho.split('/').pop(), AppId: f.id, PontoAppId: f.pontoId, VistoriaAppId: v.id, Ordem: f.ordem,
        Arquivo: f.caminho, CapturadaEm: f.capturadaEm, ...(f.direcao == null ? {} : { Direcao: f.direcao }), Hash: f.hash, HashConferido: true, Largura: f.w, Altura: f.h, Origem: f.origem || 'camera' });
      f.enviado = true; await DB.put('fotos', f);
    }
    const arqs = await DB.by('arquivos', 'vistoriaId', v.id);
    let changed = false;
    for (const a of arqs.filter(x => !x.enviado)) {
      const ext = (a.blob.type || '').includes('png') ? 'png' : 'jpg';
      a.caminho = `${v.id}/${a.tipo}_${a.id.slice(0, 8)}.${ext}`;
      await G.upload('Fotos', a.caminho, a.blob);
      a.enviado = true; await DB.put('arquivos', a); changed = true;
    }
    const all = await DB.by('arquivos', 'vistoriaId', v.id);
    const mapa = all.find(a => a.tipo === 'mapa' && a.enviado);
    const anexos = (v.anexos || []).map(x => { const a = all.find(y => y.id === x.arquivoId); return a && a.enviado ? { titulo: x.titulo, arquivo: a.caminho, hash: a.hash } : null; }).filter(Boolean);
    const mc = mapa ? mapa.caminho : '';
    if (mc !== (v.mapaCaminho || '') || JSON.stringify(anexos) !== JSON.stringify(v.anexosRemotos || [])) { v.mapaCaminho = mc; v.anexosRemotos = anexos; changed = true; }
    if (v.dirty || changed) { await G.update('Vistorias', v.spId, vFields(v, ref)); v.dirty = false; await DB.put('vistorias', v); }
  }

  async function pushAudit() {
    const q = (await DB.kv('audit')) || [];
    while (q.length) {
      const a = q[0];
      await G.create('Auditoria', { Title: a.acao, Usuario: a.usuario, Item: a.item, Detalhe: a.detalhe, Quando: a.quando });
      q.shift(); await DB.kv('audit', q);
    }
  }

  /* ---------- baixar do SharePoint (revisão em outro aparelho) ---------- */
  async function pull(ref) {
    const me = Auth.email();
    const admin = (ref.usuarios.find(u => u.email === me) || {}).perfil === 'Administrador';
    const remote = (await G.items('Vistorias')).filter(r => admin || String(r.VistoriadorEmail || '').toLowerCase() === me);
    const local = await DB.all('vistorias');
    const fresh = remote.filter(r => !local.find(l => l.id === r.AppId));
    let pontos = null, fotos = null;
    for (const r of fresh) {
      if (!pontos) { pontos = await G.items('Pontos'); fotos = await G.items('FotosRegistros'); }
      const v = {
        id: r.AppId, spId: r.id, numero: r.Numero || null, clienteId: String(r.ClienteLookupId || ''), contratoId: String(r.ContratoLookupId || ''),
        empresaId: String(r.EmpresaLookupId || ''), projeto: r.Projeto || '', local: r.Local || '', data: String(r.DataVistoria || '').slice(0, 10),
        vistEmail: r.VistoriadorEmail || '', vistNome: r.VistoriadorNome || '', condicoes: JSON.parse(r.Condicoes || '{}'), resumo: r.ResumoExecutivo || '',
        descricao: r.Descricao || '', situacao: r.Situacao || 'Aberta', guardarFotos: !!r.GuardarFotos, numeroRelatorio: r.NumeroRelatorio || '',
        emitidaEm: r.EmitidaEm || '', pdfCaminho: r.PdfCaminho || '', pdfHash: r.PdfHash || '', mapaCaminho: r.Mapa || '',
        anexosRemotos: JSON.parse(r.Anexos || '[]'), anexos: [], fotosExcluidas: !!r.FotosExcluidasEm, dirty: false, criadoEm: r.Created || ''
      };
      if (v.mapaCaminho) await DB.put('arquivos', { id: uid(), vistoriaId: v.id, tipo: 'mapa', titulo: 'Mapa de locação', blob: null, enviado: true, caminho: v.mapaCaminho });
      for (const x of v.anexosRemotos) { const id = uid(); v.anexos.push({ arquivoId: id, titulo: x.titulo }); await DB.put('arquivos', { id, vistoriaId: v.id, tipo: 'anexo', titulo: x.titulo, blob: null, hash: x.hash, enviado: true, caminho: x.arquivo }); }
      for (const p of pontos.filter(x => x.VistoriaAppId === v.id)) {
        await DB.put('pontos', { id: p.AppId, spId: p.id, vistoriaId: v.id, numero: p.Numero, titulo: p.Title, lat: p.Latitude == null ? null : p.Latitude, lng: p.Longitude == null ? null : p.Longitude, prec: p.Precisao == null ? null : p.Precisao,
          leituras: p.Leituras, capturadoEm: p.CapturadoEm, status: p.Status, texto: p.Consideracoes || '', excluido: !!p.Excluido, motivo: p.MotivoExclusao || '', dirty: false });
      }
      for (const f of fotos.filter(x => x.VistoriaAppId === v.id)) {
        await DB.put('fotos', { id: f.AppId, spId: f.id, pontoId: f.PontoAppId, vistoriaId: v.id, ordem: f.Ordem, blob: null, hash: f.Hash, capturadaEm: f.CapturadaEm,
          direcao: f.Direcao, origem: f.Origem || 'camera', w: f.Largura, h: f.Altura, enviado: true, conferido: !!f.HashConferido, caminho: f.Arquivo });
      }
      await DB.put('vistorias', v);
    }
    for (const r of remote) {           // atualiza situação das que não têm alteração local
      const l = local.find(x => x.id === r.AppId);
      if (l && !l.dirty && r.Situacao && r.Situacao !== l.situacao) { Object.assign(l, { situacao: r.Situacao, numeroRelatorio: r.NumeroRelatorio || '', emitidaEm: r.EmitidaEm || '', pdfCaminho: r.PdfCaminho || '', pdfHash: r.PdfHash || '', fotosExcluidas: !!r.FotosExcluidasEm }); await DB.put('vistorias', l); }
    }
  }

  async function run({ withPull = true } = {}) {
    if (C.DEMO || S.running || !navigator.onLine) { await count(); return S; }
    S.running = true; S.lastError = ''; emit();
    try {
      const ref = await loadRef();
      for (const v of await DB.all('vistorias')) await pushVistoria(v, ref);
      await pushAudit();
      if (withPull) await pull(ref);
      S.lastOk = new Date();
    } catch (e) { console.error(e); S.lastError = e.message || String(e); }
    S.running = false; await count(); return S;
  }

  /* ---------- arquivos sob demanda ---------- */
  async function blobOf(store, rec) {
    if (rec.blob) return rec.blob;
    if (C.DEMO || !rec.caminho) return null;
    rec.blob = await G.download('Fotos', rec.caminho);
    await DB.put(store, rec);
    return rec.blob;
  }
  async function logo(emp) {
    if (!emp || !emp.logo || C.DEMO) return null;
    const k = 'logo_' + emp.id + '_' + emp.logo;
    let b = await DB.kv(k);
    if (!b && navigator.onLine) { try { b = await G.download('Identidade', emp.logo); await DB.kv(k, b); } catch (e) { console.warn(e); } }
    return b || null;
  }

  /* ---------- emissão e envio ---------- */
  async function nextRelatorio() {
    const y = new Date().getFullYear();
    let max = 0;
    if (C.DEMO) { (await DB.all('vistorias')).forEach(v => { const m = /RVT-(\d{4})-(\d+)/.exec(v.numeroRelatorio || ''); if (m && +m[1] === y) max = Math.max(max, +m[2]); }); }
    else (await G.items('Vistorias', 'NumeroRelatorio')).forEach(v => { const m = /RVT-(\d{4})-(\d+)/.exec(v.NumeroRelatorio || ''); if (m && +m[1] === y) max = Math.max(max, +m[2]); });
    return `RVT-${y}-${String(max + 1).padStart(3, '0')}`;
  }

  async function emitir(v, build) {
    if (!C.DEMO) {
      if (!navigator.onLine) throw new Error('A emissão precisa de internet.');
      const ref = await loadRef();
      await pushVistoria(v, ref);
      v = await DB.get('vistorias', v.id);
    }
    const numero = await nextRelatorio();
    const emitidaEm = new Date().toISOString();
    const { blob } = await build(v, numero, emitidaEm);
    const hash = await sha256(blob);
    const caminho = `${numero.slice(4, 8)}/${numero}_${hash.slice(0, 8)}.pdf`;   // nome único: evita conflito com envio interrompido
    if (!C.DEMO) {
      await G.upload('Relatorios', caminho, blob);
      await G.update('Vistorias', v.spId, { Situacao: 'Emitida', NumeroRelatorio: numero, EmitidaEm: emitidaEm, PdfCaminho: '/Relatorios/' + caminho, PdfHash: hash });
    }
    Object.assign(v, { situacao: 'Emitida', numeroRelatorio: numero, emitidaEm, pdfCaminho: '/Relatorios/' + caminho, pdfHash: hash, dirty: false });
    await DB.put('vistorias', v);
    await DB.kv('pdf_' + v.id, blob);
    await audit('Relatório emitido', numero, 'hash ' + hash);
    if (!C.DEMO) await pushAudit().catch(() => {});
    await count();
    return { v, blob };
  }

  async function pdfDe(v) {
    let b = await DB.kv('pdf_' + v.id);
    if (!b && !C.DEMO && v.pdfCaminho) { b = await G.download('Relatorios', v.pdfCaminho.replace(/^\/Relatorios\//, '')); await DB.kv('pdf_' + v.id, b); }
    return b;
  }

  async function enviar(v, emails, assunto, mensagem) {
    const rec = { Title: v.numeroRelatorio, VistoriaAppId: v.id, NumeroRelatorio: v.numeroRelatorio, PdfCaminho: v.pdfCaminho, Destinatarios: emails.join(';'),
      Assunto: assunto, Mensagem: mensagem, Status: 'Pendente', EnviadoPor: Auth.email() };
    if (C.DEMO) { const l = (await DB.kv('envios_' + v.id)) || []; l.unshift({ ...rec, Created: new Date().toISOString(), Status: 'Demonstração (não enviado)' }); await DB.kv('envios_' + v.id, l); return; }
    await G.create('Envios', rec);
    await audit('Envio solicitado', v.numeroRelatorio, emails.join(';'));
    await pushAudit().catch(() => {});
  }

  async function envios(v) {
    if (C.DEMO) return (await DB.kv('envios_' + v.id)) || [];
    return (await G.items('Envios')).filter(e => e.VistoriaAppId === v.id).sort((a, b) => String(b.Created).localeCompare(String(a.Created)));
  }

  return { state: S, on(f) { subs.add(f); f(S); return () => subs.delete(f); }, loadRef, count, run, audit, blobOf, logo, emitir, pdfDe, enviar, envios, nextRelatorio };
})();
