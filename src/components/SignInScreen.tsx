import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Mail, Briefcase, Bell, Sparkles } from 'lucide-react';
import { isValidEmail } from '../utils/security';

interface SignInScreenProps {
  onSignIn: (email: string) => void;
}

const SIGNIN_IMAGE = '/src/assets/images/signin_workspace_minimal_1798716045968.jpg';

export function SignInScreen({ onSignIn }: SignInScreenProps) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [step, setStep] = useState<'email' | 'sent'>('email');
  const [imgFailed, setImgFailed] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!isValidEmail(cleaned)) {
      setError('Enter a valid email address to open your workspace.');
      return;
    }
    setError('');
    setEmail(cleaned);
    setStep('sent');
  };

  const handleQuickDemo = () => {
    setEmail('alex.chen@university.edu');
    setError('');
    onSignIn('alex.chen@university.edu');
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col lg:grid lg:grid-cols-2">
      {/* Left: Visual Editorial Panel */}
      <div className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-slate-900 p-10 text-white">
        {!imgFailed ? (
          <img
            src={SIGNIN_IMAGE}
            alt="Minimalist desk workspace with laptop and royal blue pen"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-80"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-blue-950 via-slate-900 to-slate-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/45 to-slate-950/35" />

        <div className="relative z-10 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
            <Briefcase className="h-4 w-4" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
            ApplyTrail
          </span>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <h1
            className="font-display text-3xl font-bold leading-tight tracking-tight text-white"
            style={{ textWrap: 'balance' }}
          >
            Every internship and application, calm and organized.
          </h1>
          <div className="space-y-3 text-sm text-slate-200">
            <div className="flex items-start gap-3">
              <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
              <span>Add a job in under 15 seconds — or paste a one-line title and hit Enter.</span>
            </div>
            <div className="flex items-start gap-3">
              <Bell className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
              <span>Automatic follow-ups, deadline alerts, and stale-application nudges.</span>
            </div>
            <div className="flex items-start gap-3">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
              <span>Paste emails or job descriptions for instant extraction and interview prep.</span>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-300/90">
          Built for focused students hunting internships and new-grad roles.
        </p>
      </div>

      {/* Right: Clean Magic-Link Style Sign-In */}
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Briefcase className="h-4 w-4" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              ApplyTrail
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            {step === 'email' ? (
              <>
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Sign in to your workspace
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                  Enter your email to open your personal job tracker. Everything saves automatically to your email workspace on this browser.
                </p>

                <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="signin-email"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                    >
                      Email address
                    </label>
                    <div className="relative mt-1.5">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="signin-email"
                        type="email"
                        autoFocus
                        autoComplete="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (error) setError('');
                        }}
                        placeholder="you@university.edu"
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? 'signin-email-error' : undefined}
                        className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500"
                      />
                    </div>
                    {error && (
                      <p
                        id="signin-email-error"
                        role="alert"
                        className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400"
                      >
                        {error}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 cursor-pointer"
                  >
                    <span>Send magic link</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>

                <div className="mt-6 flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  <span className="text-xs text-slate-400">or</span>
                  <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                </div>

                <button
                  type="button"
                  onClick={handleQuickDemo}
                  className="mt-4 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Continue with demo student email
                </button>
              </>
            ) : (
              <div className="space-y-5">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    Magic link ready
                  </h2>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                    Signed in locally for{' '}
                    <span className="font-medium text-slate-900 dark:text-slate-100">{email}</span>.
                    No password or waiting required — your applications, reminders, and settings are isolated to this email workspace.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onSignIn(email)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 cursor-pointer"
                >
                  <span>Open workspace</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setStep('email')}
                  className="w-full text-center text-xs font-medium text-slate-500 transition-colors hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                >
                  Use a different email
                </button>
              </div>
            )}
          </div>

          <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-500">
            Local workspace storage · Ready to connect Firebase or Supabase later
          </p>
          <p className="mt-1.5 text-center text-xs text-slate-400 dark:text-slate-600">
            Built by <span className="font-medium text-slate-600 dark:text-slate-400">Vaelqir</span> ·{' '}
            <a
              href="mailto:vaelqir.designs@gmail.com"
              className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
            >
              vaelqir.designs@gmail.com
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
