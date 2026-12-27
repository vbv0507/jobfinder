import { createContext, useContext, useEffect, useState } from 'react';
import { useAuth as useClerkAuth } from '@clerk/clerk-react';
import { setTokenGetter } from '../lib/api';
import { loadAccount } from '../lib/account';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { isLoaded, isSignedIn, userId, getToken, signOut } = useClerkAuth();
  const [request, setRequest] = useState(0);
  const [account, setAccount] = useState(null);
  const current = isSignedIn && account?.id === userId && account?.request === request;
  const user = current ? account.user : null;
  const error = current ? account.error : null;

  useEffect(() => {
    setTokenGetter(isSignedIn ? getToken : null);
    return () => setTokenGetter(null);
  }, [isSignedIn, getToken]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) {
      setAccount(null);
      return;
    }
    const controller = new AbortController();
    function finish(result) {
      if (!controller.signal.aborted) setAccount({ id: userId, request, ...result });
    }
    loadAccount(controller.signal).then(user => finish({ user }), error => finish({ error }));
    return () => controller.abort();
  }, [isLoaded, isSignedIn, userId, request]);

  const value = {
    isLoaded,
    isSignedIn: Boolean(isSignedIn),
    user,
    loading: !isLoaded || (isSignedIn && !current),
    error,
    isAdmin: Boolean(user?.isAdmin),
    isSuperAdmin: Boolean(user?.isSuperAdmin),
    getToken,
    signOut,
    refreshUser: () => setRequest(n => n + 1),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
