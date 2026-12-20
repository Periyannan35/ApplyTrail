import { useState } from 'react';
import { SignInScreen } from './components/SignInScreen';

export default function App() {
  const [email, setEmail] = useState<string | null>(null);
  if (!email) return <SignInScreen onSignIn={setEmail} />;
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
      Workspace for {email} is under construction.
    </main>
  );
}
