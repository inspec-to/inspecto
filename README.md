# InspecTo · app de Relatório de Vistoria Técnica

Produto da Andrade Junior Engenharia e da Traço Consultoria. Versão 1.0.0.

O passo a passo completo de implantação está no documento **"InspecTo — Guia de implantação"**. Resumo:

1. Publique esta pasta inteira no GitHub Pages (repositório `inspecto`, mantendo as pastas).
2. Teste no celular em modo demonstração (`DEMO: true` em `js/config.js`).
3. Faça a Etapa 0 no Microsoft 365 e registre as URLs `.../inspecto/` e `.../inspecto/setup.html` no app do Entra ID.
4. Edite `js/config.js` (`DEMO: false`, IDs e endereço do site) e aumente a versão em `js/config.js` e `sw.js`.
5. Abra `setup.html` no computador, entre como administrador e clique em "Instalar / atualizar estrutura".
6. Complete os cadastros no SharePoint e crie os dois fluxos do Power Automate.

## Arquivos

| Arquivo | Função |
| --- | --- |
| `index.html` | O app |
| `setup.html`, `js/setup.js` | Instalação das listas e bibliotecas no SharePoint |
| `js/config.js` | **Único arquivo a editar**: IDs, site e parâmetros |
| `js/app.js` | Telas |
| `js/db.js` | Banco local no aparelho (trabalho sem internet) |
| `js/sync.js` | Sincronização com o SharePoint, numeração, emissão e envio |
| `js/graph.js` | Comunicação com o Microsoft Graph |
| `js/auth.js` | Login Microsoft (MSAL) |
| `js/camera.js` | Câmera, carimbo, bússola e GPS com média |
| `js/pdf.js` | Montagem do relatório em PDF (jsPDF) |
| `js/kml.js` | Exportação KML e CSV |
| `js/seed.js` | Listas e dados iniciais |
| `css/app.css` | Visual (manual de marca v1.2) |
| `sw.js`, `manifest.webmanifest`, `icons/` | Instalação na tela inicial e funcionamento sem internet |

Bibliotecas externas (carregadas e guardadas no aparelho no primeiro acesso): MSAL Browser 3.27.0 e jsPDF 2.5.2.

O código não contém dados de clientes nem senhas. Os IDs do Entra ID não são segredos.
