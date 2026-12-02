/* InspecTo · configuração
   Este é o ÚNICO arquivo que você precisa editar.
   Depois de editar, aumente o número em VERSAO para os celulares baixarem a versão nova. */
window.INSPECTO_CONFIG = {
  // true = modo demonstração: funciona sem Microsoft 365, com dados de exemplo guardados só no aparelho.
  // Mude para false depois de concluir a Etapa 0 e preencher os campos abaixo.
  DEMO: true,

  // Do registro do app no Entra ID (página "Visão geral" do app InspecTo)
  TENANT_ID: 'COLE-AQUI-O-ID-DO-DIRETORIO',
  CLIENT_ID: 'COLE-AQUI-O-ID-DO-APLICATIVO',

  // Endereço do site SharePoint, separado em duas partes.
  // Ex.: https://andradejunior.sharepoint.com/sites/InspecTo
  SITE_HOST: 'andradejunior.sharepoint.com',
  SITE_PATH: '/sites/InspecTo',

  // Parâmetros de campo
  GPS_LEITURAS: 5,        // leituras de GPS para a média
  GPS_LIMITE_M: 10,       // precisão máxima aceita sem confirmação (metros)
  FOTO_LADO_MAX: 1920,    // pixels no lado maior da foto guardada
  FOTO_QUALIDADE: 0.85,   // qualidade JPEG (0 a 1)
  CLIMA_AUTOMATICO: false,// sugestão de clima pelo Open-Meteo (uso comercial exige plano pago)

  VERSAO: '1.0.1'
};
