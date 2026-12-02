/* Login com a conta Microsoft (Entra ID), pela biblioteca oficial MSAL */
window.Auth = (() => {
  const C = window.INSPECTO_CONFIG;
  const SCOPES = ['User.Read', 'Sites.ReadWrite.All'];
  let app = null, account = null;

  const redirectUri = () => location.origin + location.pathname;

  async function init() {
    if (C.DEMO) { account = { name: 'Usuário de demonstração', username: 'demo@inspecto.app', idTokenClaims: {} }; return account; }
    if (!window.msal) throw new Error('Biblioteca de login não carregou. Abra o app com internet ao menos uma vez.');
    app = new msal.PublicClientApplication({
      auth: { clientId: C.CLIENT_ID, authority: 'https://login.microsoftonline.com/' + C.TENANT_ID, redirectUri: redirectUri(), navigateToLoginRequestUrl: false },
      cache: { cacheLocation: 'localStorage' }
    });
    await app.initialize();
    const r = await app.handleRedirectPromise().catch(e => { console.warn(e); return null; });
    account = (r && r.account) || app.getAllAccounts()[0] || null;
    if (account) app.setActiveAccount(account);
    return account;
  }

  function login(extra = []) { return app.loginRedirect({ scopes: [...SCOPES, ...extra], prompt: 'select_account', redirectUri: redirectUri() }); }

  async function token(extra = []) {
    if (C.DEMO) return 'demo';
    const scopes = [...SCOPES, ...(extra || [])];
    try { return (await app.acquireTokenSilent({ scopes, account })).accessToken; }
    catch (e) {
      if (e instanceof msal.InteractionRequiredAuthError || /no_tokens_found|login_required|interaction_required/.test(e.errorCode || '')) {
        await app.acquireTokenRedirect({ scopes, account, redirectUri: redirectUri() });
        return null;
      }
      throw e;
    }
  }

  function email() {
    if (!account) return '';
    const c = account.idTokenClaims || {};
    return String(c.email || c.preferred_username || account.username || '').toLowerCase();
  }

  function logout() { if (!C.DEMO && app) return app.logoutRedirect({ account, postLogoutRedirectUri: redirectUri() }); }

  return { init, login, token, email, logout, get account() { return account; } };
})();
