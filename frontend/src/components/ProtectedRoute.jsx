import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children, requireAdmin = false, requireSuperAdmin = false }) {
  const { isLoaded, isSignedIn, loading, error, user, isAdmin, isSuperAdmin, signOut } = useAuth();

  if (!isLoaded || loading) {
    return (
      <div className="min-h-screen bg-background text-textMuted flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm">
          <i className="fa-solid fa-spinner fa-spin text-primary" />
          Loading RoleNova...
        </div>
      </div>
    );
  }

  if (!isSignedIn) {
    return <Navigate to="/login" replace />;
  }

  if (error || !user) {
    return (
      <div className="min-h-screen bg-background text-textMain flex items-center justify-center p-6">
        <div className="bg-surface border border-border rounded-xl p-6 max-w-md w-full text-center space-y-4">
          <i className="fa-solid fa-shield-halved text-3xl text-error" />
          <h1 className="text-lg font-bold">Access Unavailable</h1>
          <p className="text-sm text-textMuted">{error?.message || 'Could not load your account.'}</p>
          <button
            type="button"
            onClick={() => signOut({ redirectUrl: '/login' })}
            className="px-4 py-2 bg-primary hover:bg-primaryHover text-white rounded-md text-sm font-medium"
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
