import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBelieveFit } from '../context/BelieveFitContext';
import { BrandLogo } from '../components/common/BrandLogo';

export const OtpPage: React.FC = () => {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { pendingEmail, store, verifyOtp } = useBelieveFit();
  const navigate = useNavigate();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyOtp(code)) {
      navigate('/onboarding/profile');
    } else {
      setError('Enter a 6-digit verification code (for this local prototype, use 123456).');
    }
  };

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 bg-bf-grid flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0f1625] p-8">
        <div className="mb-5">
          <BrandLogo size="sm" className="text-white" />
        </div>
        <h1 className="font-display text-3xl font-bold tracking-wide text-white">Verify Email</h1>
        <p className="mt-2 text-sm text-slate-400">
          Enter the 6-digit code sent to{' '}
          <span className="text-slate-200">{pendingEmail ?? store.user?.email ?? 'your email'}</span>.
        </p>
        <p className="mt-2 rounded-lg bg-slate-900/90 px-3 py-2 text-xs text-slate-400">
          Prototype mode: email delivery is not connected. Enter any 6 digits such as{' '}
          <span className="font-mono-tabular text-cyan-300">123456</span>.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="otp-input" className="block text-xs font-medium text-slate-300 mb-1.5">
              6-Digit Code
            </label>
            <input
              id="otp-input"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="123456"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-center font-mono-tabular text-xl tracking-[0.4em] text-white placeholder-slate-600 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="w-full rounded-xl bg-cyan-400 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-300"
          >
            Verify & Continue
          </button>
        </form>
      </div>
    </div>
  );
};
