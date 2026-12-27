import { Navigate } from 'react-router-dom';
import { isTemporary } from '../lib/account';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children, requireAdmin = false, requireSuperAdmin = false }) {
  const { isLoaded, isSignedIn, loading, error, user, isAdmin, isSuperAdmin, signOut, refreshUser } = useAuth();

  if (!isLoaded || loading) {
    return (
      <div className="min-h-screen bg-background text-textMuted flex items-center justify-center">
        <div role="status" className="flex items-center gap-3 text-sm p-6">
          <i className="fa-solid fa-spinner fa-spin text-primary" />
          Connecting to RoleNova. The server may take a minute to wake up.
        </div>
      </div>
    );
  }

  if (!isSignedIn) {
    return <Navigate to="/login" replace />;
  }

  if (error || !user) {
    const temporary = isTemporary(error);
    return (
      <div className="min-h-screen bg-background text-textMain flex items-center justify-center p-6">
        <div className="bg-surface border border-border rounded-xl p-6 max-w-md w-full text-center space-y-4">
          <i className="fa-solid fa-shield-halved text-3xl text-error" />
          <h1 className="text-lg font-bold">{temporary ? 'Server unavailable' : 'Access unavailable'}</h1>
          <p role="alert" className="text-sm text-textMuted">
            {temporary ? 'We couldn’t reach the server. You can try again without signing out.'
              : error?.status === 401 ? 'Your session expired. Sign out and sign in again.'
              : error?.message || 'Could not load your account.'}
          </p>
          {temporary && (
            <button type="button" onClick={refreshUser}
              className="mr-3 px-4 py-2 bg-primary hover:bg-primaryHover text-white rounded-md text-sm font-medium">
              Try Again
            </button>
          )}
          <button
            type="button"
            onClick={() => signOut({ redirectUrl: '/login' })}
            className="px-4 py-2 border border-border rounded-md text-sm font-medium"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (requireSuperAdmin && !isSuperAdmin) {
    return (
      <div className="bg-surface border border-border rounded-xl p-8 text-center space-y-2">
        <i className="fa-solid fa-lock text-2xl text-warning" />
        <h2 className="text-lg font-semibold text-textMain">Super-Admin Access Required</h2>
        <p className="text-sm text-textMuted">This page is restricted to the super-admin account.</p>
      </div>
    );
  }

  if (requireAdmin && !isAdmin) {
    return (
      <div className="bg-surface border border-border rounded-xl p-8 text-center space-y-2">
        <i className="fa-solid fa-lock text-2xl text-warning" />
        <h2 className="text-lg font-semibold text-textMain">Admin Access Required</h2>
        <p className="text-sm text-textMuted">Your account has viewer access only.</p>
      </div>
    );
  }

  return children;
}
