export interface ClientPrincipal {
  identityProvider: string;
  userId: string;
  userDetails: string;
}

export function clearAccessRedirect(): void {
  try {
    sessionStorage.removeItem('gamevault-access-redirect');
  } catch (error) {
    console.warn('Unable to clear automatic navigation state:', error);
  }
}

export async function getClientPrincipal(): Promise<ClientPrincipal | null> {
  const response = await fetch('/.auth/me', { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Authentication service returned ${response.status}`);
  }

  const payload: unknown = await response.json();
  if (typeof payload !== 'object' || payload === null || !('clientPrincipal' in payload)) {
    throw new Error('Invalid authentication response');
  }
  const principal = payload.clientPrincipal;
  if (principal === null) return null;
  if (
    typeof principal !== 'object' || principal === null ||
    !('identityProvider' in principal) || typeof principal.identityProvider !== 'string' ||
    !('userId' in principal) || typeof principal.userId !== 'string' ||
    !('userDetails' in principal) || typeof principal.userDetails !== 'string'
  ) {
    throw new Error('Invalid authentication response');
  }
  return {
    identityProvider: principal.identityProvider,
    userId: principal.userId,
    userDetails: principal.userDetails,
  };
}
