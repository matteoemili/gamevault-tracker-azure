import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { getClientPrincipal, type ClientPrincipal } from '@/lib/auth';

type AccountState =
  | { status: 'loading' }
  | { status: 'ready'; principal: ClientPrincipal | null }
  | { status: 'error' };

export function AccountControl() {
  const [state, setState] = useState<AccountState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    getClientPrincipal()
      .then(principal => {
        if (active) setState({ status: 'ready', principal });
      })
      .catch(error => {
        console.error('Unable to check sign-in status:', error);
        if (active) setState({ status: 'error' });
      });
    return () => { active = false; };
  }, [attempt]);

  if (state.status === 'loading') {
    return <span className="text-xs text-muted-foreground" role="status">Checking sign-in...</span>;
  }
  if (state.status === 'error') {
    return (
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground" role="alert">Sign-in unavailable</span>
        <Button variant="outline" size="sm" onClick={() => setAttempt(value => value + 1)}>Retry</Button>
      </div>
    );
  }
  if (state.principal) {
    const logoutUrl = new URL('/.auth/logout', window.location.origin);
    logoutUrl.searchParams.set('post_logout_redirect_uri', new URL('/access-denied.html?signed_out=1', window.location.origin).href);
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Signed in as {state.principal.userDetails}</span>
        <Button variant="outline" size="sm" asChild><a href={logoutUrl.href}>Sign out</a></Button>
      </div>
    );
  }
  return (
    <Button variant="outline" size="sm" asChild>
      <a href="/.auth/login/aad">Sign in with Microsoft</a>
    </Button>
  );
}
