/* Dados iniciais: usados pela instalação (setup) e pelo modo demonstração */
window.SEED = {
  condicoes: [
    ['ambientacao', 'Ambientação'], ['clima', 'Condições climáticas'], ['acesso', 'Acesso'],
    ['obra', 'Obra'], ['topografia', 'Topografia preponderante'], ['vegetacao', 'Vegetação'],
    ['solo', 'Solo'], ['area', 'Área']
  ],
  listas: {
    status: [['Conforme', '#1f8a4c'], ['Observação', '#e8a500'], ['Não conforme', '#d9442a'], ['Crítico', '#8e1b3a']],
    ambientacao: ['Interno (área fechada/coberta)', 'Externo (ao ar livre)'],
    clima: ['Tempo bom', 'Nublado', 'Chuva leve', 'Chuva forte'],
    acesso: ['Todas as áreas acessíveis', 'Parcialmente acessível', 'Inacessível'],
    obra: ['Industrial', 'Infraestrutura', 'Residencial', 'Logístico', 'Comercial', 'OA', 'Hospitalar', 'Outro'],
    topografia: ['Acidentado', 'Acidentado leve', 'Plano', 'Plano leve'],
    vegetacao: ['Inexistente', 'Densidade baixa', 'Densidade alta', 'Nativa'],
    solo: ['Rochoso', 'Silte-arenoso', 'Argiloso', 'Impermeabilizado', 'Não classificado'],
    area: ['Urbana', 'Rural', 'Suburbana', 'Não classificada']
  },
  empresas: [
    { nome: 'Andrade Junior Engenharia', razao: 'Andrade Junior Engenharia' },
    { nome: 'Traço Consultoria', razao: 'Traço Consultoria' }
  ],
  clientes: [{ nome: 'DOX' }, { nome: 'JHSF' }],
  contratos: [{ numero: 'A CONSULTAR', cliente: 'DOX', empresa: 'Traço Consultoria' },
              { numero: 'A CONSULTAR', cliente: 'JHSF', empresa: 'Traço Consultoria' }],
  // somente modo demonstração
  demo: {
    usuarios: [{ email: 'demo@inspecto.app', nome: 'Marina Couto', trat: 'Eng.', crea: 'CREA-SP 0000000000', perfil: 'Administrador', empresaId: '2' }],
    contatos: [{ clienteId: '1', nome: 'Contato DOX', email: 'contato@dox.exemplo', recebe: true },
               { clienteId: '2', nome: 'Contato JHSF', email: 'contato@jhsf.exemplo', recebe: true }]
  }
};
