import { useCallback, useEffect, useState } from 'react';
import type { NavigateFunction } from 'react-router-dom';
import { Currency } from '@/domain/currency';
import type { UserIdentity } from '@/domain/user';

export function useAuthSession({
  setDisplayCurrency,
  navigate,
}: {
  setDisplayCurrency: (currency: Currency) => void;
  navigate: NavigateFunction;
}) {
  const [user, setUser] = useState<UserIdentity | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    fetch('/api/v1/auth/me')
      .then(async (response) => {
        if (response.ok) {
          const payload = (await response.json()) as { user: UserIdentity };
          if (payload.user.currency) setDisplayCurrency(payload.user.currency);
          setUser({
            ...payload.user,
            avatar: payload.user.avatar ?? localStorage.getItem(`crypto-avatar:${payload.user.id}`),
          });
          setAuthenticated(true);
        }
      })
      .finally(() => setCheckingSession(false));
  }, [setDisplayCurrency]);

  const login = useCallback(
    (nextUser: UserIdentity) => {
      setDisplayCurrency(nextUser.currency ?? Currency.EUR);
      setUser({
        ...nextUser,
        avatar: nextUser.avatar ?? localStorage.getItem(`crypto-avatar:${nextUser.id}`),
      });
      setAuthenticated(true);
      const oauthReturn = new URLSearchParams(window.location.search).get('mcp_oauth_return');
      if (oauthReturn?.startsWith('/api/oauth/authorize?')) window.location.assign(oauthReturn);
    },
    [setDisplayCurrency],
  );
  const completeSignOut = useCallback(
    async (navigateAfter = true) => {
      await fetch('/api/v1/auth/logout', { method: 'POST' });
      setUser(null);
      setAuthenticated(false);
      if (navigateAfter) navigate('/');
    },
    [navigate],
  );

  return { user, setUser, authenticated, checkingSession, login, completeSignOut };
}
