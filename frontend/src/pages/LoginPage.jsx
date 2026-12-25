import { Navigate } from 'react-router-dom';
import { SignIn } from '@clerk/clerk-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { isLoaded, isSignedIn } = useAuth();

  if (isLoaded && isSignedIn) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-900 p-4">
      <div className="max-w-md w-full flex flex-col items-center">
        <div className="mb-8 flex items-center gap-3 text-indigo-500 font-bold text-3xl tracking-wide">
          <i className="fas fa-layer-group" />
          RoleNova
        </div>
        <SignIn routing="path" path="/login" fallbackRedirectUrl="/" />
      </div>
    </div>
  );
}
