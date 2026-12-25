import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ClerkProvider } from '@clerk/clerk-react';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import App from './App';
import './index.css';

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {publishableKey ? (
      <ClerkProvider publishableKey={publishableKey} afterSignOutUrl="/login">
        <BrowserRouter>
          <AuthProvider>
            <App />
          </AuthProvider>
        </BrowserRouter>
      </ClerkProvider>
    ) : (
      <div className="min-h-screen bg-background text-textMain flex items-center justify-center p-6">
        <div className="bg-surface border border-border rounded-xl p-6 max-w-md text-center space-y-2">
          <h1 className="text-lg font-bold text-error">Missing Clerk Publishable Key</h1>
          <p className="text-sm text-textMuted">Set <code>VITE_CLERK_PUBLISHABLE_KEY</code> in your environment and restart Vite.</p>
        </div>
      </div>
    )}
  </StrictMode>
);
