import { useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { SignIn } from '@clerk/clerk-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { isLoaded, isSignedIn } = useAuth();

  useEffect(() => {
    if (!isLoaded || isSignedIn) return;
    // Start the backend while the user is signing in.
    fetch('/api/system/health', { cache: 'no-store', signal: AbortSignal.timeout(60000) }).catch(() => {});
  }, [isLoaded, isSignedIn]);

  if (isLoaded && isSignedIn) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-textMain">
      <header className="h-[76px] sm:h-[90px] px-6 sm:px-10 border-b border-border bg-surface flex items-center">
        <Link to="/" className="rn-brand">
          <span className="rn-mark" aria-hidden="true">
            <i className="fa-solid fa-briefcase" />
          </span>
          RoleNova
        </Link>
      </header>

      <main className="flex-1 flex items-start sm:items-center justify-center px-6 py-12 sm:py-16">
        <div className="w-full max-w-[400px]">
          <h1 className="text-[28px] sm:text-[32px] font-semibold leading-tight mb-2.5 text-textMain">
            Your next role starts here.
          </h1>
          <p className="text-textMuted mb-8">Sign in to your RoleNova workspace.</p>
          <SignIn
            routing="path"
            path="/login"
            fallbackRedirectUrl="/"
            appearance={{
              variables: {
                colorPrimary: '#25664d',
                colorText: '#202a25',
                borderRadius: '6px',
                fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
              },
              elements: {
                cardBox: 'shadow-none border border-[#dfe5e1] rounded-lg',
                card: 'shadow-none',
              },
            }}
          />
        </div>
      </main>

      <footer className="py-5 px-4 text-center text-xs text-textMuted">
        RoleNova · Your job search workspace
      </footer>
    </div>
  );
}
