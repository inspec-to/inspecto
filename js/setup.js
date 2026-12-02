/* Instalação: cria listas, colunas, bibliotecas e dados iniciais no site SharePoint */
(async () => {
  const C = window.INSPECTO_CONFIG, log = t => { const l = document.getElementById('log'); l.textContent += t + '\n'; l.scrollTop = l.scrollHeight; };
  const who = document.getElementById('who'), go = document.getElementById('go');
  if (C.DEMO) { who.innerHTML = 'O arquivo <b>js/config.js</b> está com <b>DEMO: true</b>. Mude para <b>false</b>, preencha TENANT_ID, CLIENT_ID, SITE_HOST e SITE_PATH e publique de novo.'; return; }
  const EXTRA = ['Sites.Manage.All'];
  let acc;
  try { acc = await Auth.init(); } catch (e) { who.textContent = e.message; return; }
  if (!acc) { who.innerHTML = '<button type="button" class="btn pri" id="in">Entrar com a conta de administrador</button>'; document.getElementById('in').onclick = () => Auth.login(EXTRA); return; }
  who.innerHTML = `Conectado como <b>${Auth.email()}</b>. Site: <b>https://${C.SITE_HOST}${C.SITE_PATH}</b>`;
  G.useScopes(EXTRA); go.disabled = false;

  const T = n => ({ name: n, text: {} });
  const M = n => ({ name: n, text: { allowMultipleLines: true, textType: 'plain', linesForEditing: 6 } });
  const N = n => ({ name: n, number: {} });
  const D = n => ({ name: n, dateTime: { format: 'dateTime' } });
  const DO = n => ({ name: n, dateTime: { format: 'dateOnly' } });
  const B = (n, def) => ({ name: n, boolean: {}, ...(def ? { defaultValue: { value: '1' } } : {}) });
  const CH = (n, ch, def) => ({ name: n, choice: { choices: ch, displayAs: 'dropDownMenu' }, ...(def ? { defaultValue: { value: def } } : {}) });
  const L = (n, list) => ({ name: n, lookup: { listName: list, columnName: 'Title' }, indexed: true });
  const I = c => ({ ...c, indexed: true });
  const LISTAS_NOMES = ['status', ...SEED.condicoes.map(c => c[0])];
  const SCHEMA = [
    ['Empresas', [T('RazaoSocial'), T('CNPJ'), T('Endereco'), T('LogoArquivo')]],
    ['Clientes', [T('NomeRelatorio'), T('CNPJ'), T('Endereco'), B('Ativo', 1)]],
    ['Contatos', [L('Cliente', 'Clientes'), T('Cargo'), T('Email'), T('Telefone'), B('RecebeRelatorio', 1), B('Ativo', 1)]],
    ['Contratos', [L('Cliente', 'Clientes'), L('Empresa', 'Empresas'), M('Objeto'), DO('Inicio'), DO('Fim'), CH('Situacao', ['Ativo', 'Encerrado'], 'Ativo'), B('GuardarFotos')]],
    ['Usuarios', [I(T('Email')), L('Empresa', 'Empresas'), T('Tratamento'), T('CREA'), CH('Perfil', ['Administrador', 'Vistoriador'], 'Vistoriador'), B('Ativo', 1)]],
    ['ListasClassificacao', [CH('Lista', LISTAS_NOMES), N('Ordem'), T('Cor'), B('Ativa', 1)]],
    ['Vistorias', [I(T('AppId')), L('Cliente', 'Clientes'), L('Contrato', 'Contratos'), L('Empresa', 'Empresas'), N('Numero'), T('NumeroRelatorio'), T('Projeto'), T('Local'),
      D('DataVistoria'), I(T('VistoriadorEmail')), T('VistoriadorNome'), M('Condicoes'), M('ResumoExecutivo'), M('Descricao'), I(CH('Situacao', ['Aberta', 'Emitida', 'Cancelada'], 'Aberta')),
      D('EmitidaEm'), T('PdfCaminho'), T('PdfHash'), B('GuardarFotos'), D('FotosExcluidasEm'), D('AvisoExclusaoEm'), T('Mapa'), M('Anexos')]],
    ['Pontos', [I(T('AppId')), I(T('VistoriaAppId')), N('Numero'), N('Latitude'), N('Longitude'), N('Precisao'), N('Leituras'), D('CapturadoEm'), T('Status'), M('Consideracoes'), B('Excluido'), T('MotivoExclusao')]],
    ['FotosRegistros', [I(T('AppId')), I(T('PontoAppId')), I(T('VistoriaAppId')), N('Ordem'), T('Arquivo'), D('CapturadaEm'), N('Direcao'), T('Hash'), B('HashConferido'), N('Largura'), N('Altura'), T('Origem')]],
    ['Envios', [I(T('VistoriaAppId')), T('NumeroRelatorio'), T('PdfCaminho'), M('Destinatarios'), T('Assunto'), M('Mensagem'), CH('Status', ['Pendente', 'Enviado', 'Erro'], 'Pendente'), T('EnviadoPor'), D('EnviadoEm'), M('Erro')]],
    ['Auditoria', [T('Usuario'), T('Item'), M('Detalhe'), D('Quando')]]
  ];
  const BIBLIOTECAS = ['Fotos', 'Relatorios', 'Identidade'];

  go.onclick = async () => {
    go.disabled = true;
    try {
      const s = await G.siteId(); log('Site encontrado.');
      let lists = await G.loadLists(true);
      for (const b of BIBLIOTECAS) {
        if (lists['lib:' + b]) { log('Biblioteca ' + b + ': já existe'); continue; }
        await G.call('POST', `/sites/${s}/lists`, { displayName: b, list: { template: 'documentLibrary' } }); log('Biblioteca ' + b + ': criada');
      }
      for (const [nome, cols] of SCHEMA) {
        lists = await G.loadLists(true);
        if (!lists[nome]) { await G.call('POST', `/sites/${s}/lists`, { displayName: nome, list: { template: 'genericList' } }); log('Lista ' + nome + ': criada'); lists = await G.loadLists(true); }
        else log('Lista ' + nome + ': já existe');
        const lid = lists[nome];
        const have = (await G.call('GET', `/sites/${s}/lists/${lid}/columns?$select=name&$top=200`)).value.map(c => c.name);
        for (const c of cols) {
          if (have.includes(c.name)) continue;
          const body = { ...c };
          if (body.lookup) body.lookup = { listId: lists[c.lookup.listName], columnName: 'Title' };
          await G.call('POST', `/sites/${s}/lists/${lid}/columns`, body); log('   coluna ' + c.name);
        }
      }
      G.reset();
      log('Cadastrando dados iniciais…');
      const emp = await G.items('Empresas');
      if (!emp.length) for (const e of SEED.empresas) await G.create('Empresas', { Title: e.nome, RazaoSocial: e.razao });
      const empAll = await G.items('Empresas');
      const empId = n => (empAll.find(e => e.Title === n) || {}).id;
      if (!(await G.items('ListasClassificacao')).length) {
        let o = 0;
        for (const [t, cor] of SEED.listas.status) await G.create('ListasClassificacao', { Title: t, Lista: 'status', Ordem: ++o, Cor: cor, Ativa: true });
        for (const [k] of SEED.condicoes) { o = 0; for (const t of SEED.listas[k]) await G.create('ListasClassificacao', { Title: t, Lista: k, Ordem: ++o, Ativa: true }); }
        log('Listas de classificação cadastradas.');
      }
      if (!(await G.items('Clientes')).length) {
        for (const c of SEED.clientes) await G.create('Clientes', { Title: c.nome, NomeRelatorio: c.nome, Ativo: true });
        const cli = await G.items('Clientes');
        for (const c of SEED.contratos) await G.create('Contratos', { Title: c.numero, ClienteLookupId: (cli.find(x => x.Title === c.cliente) || {}).id, EmpresaLookupId: empId(c.empresa), Situacao: 'Ativo', GuardarFotos: false });
        log('Clientes DOX e JHSF e contratos cadastrados.');
      }
      const usu = await G.items('Usuarios');
      const me = await G.me();
      const meEmail = Auth.email();
      if (!usu.find(u => String(u.Email).toLowerCase() === meEmail)) { await G.create('Usuarios', { Title: me.displayName || meEmail, Email: meEmail, EmpresaLookupId: empId('Andrade Junior Engenharia'), Tratamento: 'Eng.', Perfil: 'Administrador', Ativo: true }); log('Usuário administrador cadastrado: ' + meEmail); }
      const tr = document.getElementById('tr').value.trim().toLowerCase();
      if (tr && !usu.find(u => String(u.Email).toLowerCase() === tr)) { await G.create('Usuarios', { Title: tr, Email: tr, EmpresaLookupId: empId('Traço Consultoria'), Tratamento: 'Eng.', Perfil: 'Administrador', Ativo: true }); log('Usuário da Traço cadastrado: ' + tr); }
      log('\nPronto. Agora complete os cadastros no SharePoint: nomes e CREA na lista Usuarios, logos na biblioteca Identidade e o nome do arquivo em Empresas › LogoArquivo, números reais dos contratos e os contatos dos clientes.');
    } catch (e) { console.error(e); log('ERRO: ' + e.message); }
    go.disabled = false;
  };
})();
