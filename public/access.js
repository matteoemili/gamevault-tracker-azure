const heading = document.getElementById('heading');
const message = document.getElementById('message');
const identity = document.getElementById('identity');
const account = document.getElementById('account');
const primary = document.getElementById('primary');
const logout = document.getElementById('logout');
const retry = document.getElementById('retry');

const logoutUrl = new URL('/.auth/logout', location.origin);
logoutUrl.searchParams.set('post_logout_redirect_uri', new URL('/access-denied.html?signed_out=1', location.origin).href);
logout.href = logoutUrl.href;

async function checkAccount() {
  heading.textContent = 'Checking your account';
  message.textContent = 'Please wait a moment.';
  identity.hidden = true;
  primary.hidden = true;
  logout.hidden = true;
  retry.hidden = true;

  try {
    const response = await fetch('/.auth/me', { cache: 'no-store' });
    if (!response.ok) throw new Error(`Authentication service returned ${response.status}`);
    const payload = await response.json();
    if (!payload || !Object.hasOwn(payload, 'clientPrincipal')) throw new Error('Invalid authentication response');
    const principal = payload.clientPrincipal;

    if (principal === null) {
      try {
        sessionStorage.removeItem('gamevault-access-redirect');
      } catch (error) {
        console.warn('Unable to clear automatic navigation state:', error);
      }
      heading.textContent = new URLSearchParams(location.search).has('signed_out') ? 'You are signed out' : 'Welcome to GameVault';
      message.textContent = 'Sign in with an invited Microsoft account to access the collection.';
      const loginUrl = new URL('/.auth/login/aad', location.origin);
      loginUrl.searchParams.set('post_login_redirect_uri', new URL('/', location.origin).href);
      primary.href = loginUrl.href;
      primary.textContent = 'Sign in with Microsoft';
      primary.hidden = false;
      return;
    }

    if (!principal || typeof principal.userDetails !== 'string' || !Array.isArray(principal.userRoles)) {
      throw new Error('Invalid authentication response');
    }
    account.textContent = principal.userDetails;
    identity.hidden = false;
    logout.hidden = false;
    if (principal.userRoles.includes('member')) {
      primary.href = '/';
      primary.textContent = 'Open GameVault';
      primary.hidden = false;
      heading.textContent = 'Your account is ready';
      message.textContent = 'Continue to your collection.';
      try {
        if (sessionStorage.getItem('gamevault-access-redirect') !== 'pending') {
          sessionStorage.setItem('gamevault-access-redirect', 'pending');
          heading.textContent = 'Opening GameVault';
          message.textContent = 'Taking you to your collection.';
          location.replace('/');
        } else {
          message.textContent = 'GameVault could not open automatically. Try again, or sign out and sign in again.';
        }
      } catch (error) {
        console.warn('Automatic navigation is unavailable:', error);
      }
    } else {
      heading.textContent = 'Invitation required';
      message.textContent = 'This account does not have access. Ask the owner for an invitation and open its link, or sign out to use another account.';
    }
  } catch (error) {
    console.error('Unable to check sign-in status:', error);
    heading.textContent = 'Unable to check your account';
    message.textContent = 'Please try again. If the problem continues, contact the owner.';
    retry.hidden = false;
  }
}

retry.addEventListener('click', checkAccount);
checkAccount();
