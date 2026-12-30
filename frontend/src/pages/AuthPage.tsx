import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Shield } from 'lucide-react';
import { useBelieveFit } from '../context/BelieveFitContext';
import { BrandLogo } from '../components/common/BrandLogo';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/storage/supabaseClient';

type AuthMode = 'signin' | 'signup';

function resolveAuthMode(searchParams: URLSearchParams, state: unknown): AuthMode {
  const queryMode = (searchParams.get('mode') ?? searchParams.get('tab') ?? '').toLowerCase();
  if (queryMode === 'signup') return 'signup';
  if (queryMode === 'signin') return 'signin';
  const stateMode = (state as { mode?: string } | null)?.mode?.toLowerCase();
  return stateMode === 'signup' ? 'signup' : 'signin';
}

export const AuthPage: React.FC = () => {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [mode, setMode] = useState<AuthMode>(() => resolveAuthMode(searchParams, location.state));
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { signIn, signUp } = useBelieveFit();
  const navigate = useNavigate();

  useEffect(() => {
    const resolved = resolveAuthMode(searchParams, location.state);
    setMode((prev) => (prev === resolved ? prev : resolved));
  }, [searchParams, location.state]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (mode === 'signup' && !fullName.trim()) {
      setError('Enter your name to create an account.');
      return;
    }

    const supabase = getSupabaseClient();
    if (isSupabaseConfigured && supabase) {
      setSubmitting(true);
      try {
        if (mode === 'signup') {
          const { data, error: authErr } = await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: { data: { full_name: fullName.trim() } },
          });
          if (authErr) {
            setError(authErr.message);
            return;
          }
          if (data.session) {
            signIn(email, fullName);
            navigate('/dashboard');
          } else {
            signUp(email, fullName);
            setNotice('Account created! Check your email to confirm your address, or continue in Guest Mode.');
          }
        } else {
          const { data, error: authErr } = await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });
          if (authErr) {
            setError(authErr.message);
            return;
          }
          const displayName =
            typeof data.user?.user_metadata?.full_name === 'string'
              ? data.user.user_metadata.full_name
              : undefined;
          signIn(email, displayName || fullName || undefined);
          navigate('/dashboard');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to reach authentication service.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'signup') {
      signUp(email, fullName);
      navigate('/otp');
    } else {
      signIn(email, fullName || undefined);
      navigate('/dashboard');
    }
  };

  const handleDemoAccess = () => {
    signIn('alex@believefit.app', 'Alex Mercer');
    navigate('/dashboard');
  };

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 bg-bf-grid flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to home
        </Link>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="mt-6 rounded-2xl border border-slate-800 bg-[#0f1625] p-7 sm:p-8"
        >
          <BrandLogo size="lg" asHeading className="text-white" />
          <p className="mt-1 text-sm text-slate-400">
            {mode === 'signin'
              ? 'Sign in to access your workouts, analysis history, and dashboard.'
              : 'Create your local athlete profile to begin onboarding.'}
          </p>

          <div className="mt-6 grid grid-cols-2 rounded-xl bg-slate-900 p-1">
            {(['signin', 'signup'] as const).map((tab) => {
              const active = mode === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setMode(tab);
                    setError(null);
                    setSearchParams({ mode: tab }, { replace: true });
                  }}
                  className={`relative rounded-lg py-2 text-sm font-medium transition-colors ${
                    active ? 'text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="auth-mode-tab"
                      transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-slate-800"
                    />
                  )}
                  <span className="relative z-10">{tab === 'signin' ? 'Sign In' : 'Sign Up'}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Mercer"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="athlete@example.com"
                className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-lg bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
                {error}
              </p>
            )}

            {notice && (
              <p role="status" className="rounded-lg bg-emerald-500/15 px-3 py-2 text-xs text-emerald-300">
                {notice}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-cyan-400 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-300 disabled:opacity-60"
            >
              {submitting
                ? 'Please wait…'
                : mode === 'signin'
                  ? 'Sign In'
                  : 'Create Account & Continue'}
            </button>
          </form>

          <div className="mt-5 border-t border-slate-800 pt-5 space-y-2.5">
            <button
              type="button"
              onClick={handleDemoAccess}
              className="w-full rounded-xl border border-slate-700 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-white"
            >
              Continue with Local Prototype Profile
            </button>
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="w-full rounded-xl py-2 text-xs font-medium text-slate-400 transition-colors hover:text-cyan-300"
            >
              Continue as Guest (localStorage progress)
            </button>
            <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
              <Shield className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-400" aria-hidden="true" />
              <span>
                Auth runs locally in prototype mode until Supabase credentials are provided in
                environment variables.
              </span>
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
