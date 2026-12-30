import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, HelpCircle, Moon, Search, Sun } from 'lucide-react';
import { useBelieveFit } from '../context/BelieveFitContext';
import { BrandLogo } from '../components/common/BrandLogo';
import { DisciplineSlider } from '../components/landing/DisciplineSlider';
import { RotatingQuote } from '../components/landing/RotatingQuote';

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { store, updatePreferences, openUnavailable } = useBelieveFit();
  const [searchQuery, setSearchQuery] = useState('');

  const isDark = store.preferences.theme === 'dark';

  const handleToggleTheme = () => {
    updatePreferences({ theme: isDark ? 'light' : 'dark' });
  };

  const scrollToDisciplines = () => {
    document.getElementById('disciplines-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openCommunityModal = () => {
    openUnavailable({
      title: 'BelieveFit Community — Coming Soon',
      description:
        'Training circles, shared discipline challenges, and form-review threads are planned for an upcoming release.',
      reason:
        'Right now BelieveFit focuses on private, on-device movement analysis and personal progress tracking.',
    });
  };

  const openHelpModal = () => {
    openUnavailable({
      title: 'About BelieveFit',
      description:
        'Choose from six core training disciplines—Calisthenics, Powerlifting, Cardio, Yoga, Bodybuilding, and Gymnastics—then sign in to track workouts, nutrition, and on-device camera form analysis.',
      reason:
        'Your raw camera feed never leaves your device; only numerical rep counts, technique scores, and cues are saved.',
    });
  };

  return (
    <div
      className={`min-h-screen w-full flex flex-col transition-colors duration-300 ${
        isDark ? 'bf-landing-dark text-slate-100' : 'bf-landing-light text-stone-900'
      }`}
    >
      {/* Top Bar */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md transition-colors duration-300 ${
          isDark
            ? 'border-white/[0.08] bg-[#0b0706]/82'
            : 'border-stone-900/10 bg-[#faf4f0]/85'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
          {/* Left: Sun / Moon Theme Switch + Pill Label */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              id="landing-theme-toggle"
              onClick={handleToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className={`relative inline-flex h-8 w-[60px] items-center rounded-full border p-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400 ${
                isDark
                  ? 'border-white/15 bg-white/[0.06]'
                  : 'border-stone-900/15 bg-stone-900/[0.06]'
              }`}
            >
              <span
                className={`relative z-10 flex h-6 w-6 items-center justify-center rounded-full transition-all duration-300 ${
                  isDark
                    ? 'translate-x-0 bg-gradient-to-br from-[#ff3b30] via-[#ff7a18] to-[#fbbf24] text-white shadow-[0_0_12px_rgba(255,110,36,0.75)]'
                    : 'translate-x-7 bg-gradient-to-br from-[#ff6b1a] to-[#f59e0b] text-white shadow-[0_0_10px_rgba(234,88,12,0.45)]'
                }`}
              >
                {isDark ? (
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </span>
              <span
                className={`pointer-events-none absolute ${
                  isDark ? 'right-2 text-slate-300/75' : 'left-2 text-stone-500'
                }`}
              >
                {isDark ? (
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </span>
            </button>

            <span
              className={`hidden sm:inline-flex items-center rounded-lg border px-2.5 py-1 text-[11px] font-medium tracking-wide whitespace-nowrap ${
                isDark
                  ? 'border-white/12 bg-white/[0.04] text-slate-300'
                  : 'border-stone-900/12 bg-white/70 text-stone-700'
              }`}
            >
              {isDark ? '# Dark Mode' : '# Light Mode'}
            </span>
          </div>

          {/* Center: Navigation Links */}
          <nav
            aria-label="Landing navigation"
            className={`hidden md:flex items-center gap-7 lg:gap-9 text-sm font-medium ${
              isDark ? 'text-slate-200/85' : 'text-stone-700'
            }`}
          >
            <button
              type="button"
              onClick={() => navigate(store.user ? '/workouts' : '/auth?mode=signin')}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                isDark ? 'hover:text-amber-300' : 'hover:text-orange-600'
              }`}
            >
              Workouts
            </button>
            <button
              type="button"
              onClick={scrollToDisciplines}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                isDark ? 'hover:text-amber-300' : 'hover:text-orange-600'
              }`}
            >
              Disciplines
            </button>
            <button
              type="button"
              onClick={() => navigate(store.user ? '/workouts' : '/auth?mode=signup')}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                isDark ? 'hover:text-amber-300' : 'hover:text-orange-600'
              }`}
            >
              Programs
            </button>
            <button
              type="button"
              onClick={openCommunityModal}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                isDark ? 'hover:text-amber-300' : 'hover:text-orange-600'
              }`}
            >
              Community
            </button>
          </nav>

          {/* Right: Help & Discipline Search */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              id="landing-help-btn"
              onClick={openHelpModal}
              aria-label="About BelieveFit"
              title="About BelieveFit"
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400 ${
                isDark
                  ? 'border-white/15 bg-white/[0.04] text-slate-200 hover:border-orange-400/50 hover:text-white'
                  : 'border-stone-900/15 bg-white/70 text-stone-700 hover:border-orange-500/50 hover:text-stone-950'
              }`}
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
            </button>

            <label htmlFor="discipline-search" className="relative flex items-center">
              <Search
                className={`pointer-events-none absolute left-2.5 h-3.5 w-3.5 ${
                  isDark ? 'text-slate-400' : 'text-stone-500'
                }`}
                aria-hidden="true"
              />
              <input
                id="discipline-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search..."
                aria-label="Search disciplines"
                className={`h-8 w-36 sm:w-44 rounded-lg border pl-8 pr-2.5 text-xs outline-none transition-colors ${
                  isDark
                    ? 'border-white/15 bg-white/[0.05] text-white placeholder-slate-400 focus:border-orange-400/65 focus:bg-white/[0.08]'
                    : 'border-stone-900/15 bg-white/80 text-stone-900 placeholder-stone-500 focus:border-orange-500/65 focus:bg-white'
                }`}
              />
            </label>
          </div>
        </div>
      </header>

      {/* Main Centered Landing Experience */}
      <main className="flex-1 flex flex-col justify-center gap-6 sm:gap-7 py-7 sm:py-9 overflow-x-clip">
        {/* Explore Disciplines Header */}
        <section id="disciplines-section" className="w-full">
          <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-10 mb-2">
            <h2
              className={`font-display text-2xl sm:text-3xl font-bold uppercase tracking-[0.04em] leading-none ${
                isDark ? 'text-white' : 'text-stone-950'
              }`}
            >
              EXPLORE DISCIPLINES
            </h2>
            <p
              className={`mt-1.5 text-xs sm:text-sm ${
                isDark ? 'text-slate-300/75' : 'text-stone-600'
              }`}
            >
              Choose your path, master your movement
            </p>
          </div>

          <DisciplineSlider searchQuery={searchQuery} isDark={isDark} />
        </section>

        {/* Emblem + BelieveFit Title + Rotating Quote + Auth CTAs */}
        <section className="mx-auto flex w-full max-w-4xl flex-col items-center gap-4 sm:gap-5 px-5 text-center">
          <BrandLogo variant="flame" size="xl" asHeading />

          <RotatingQuote isDark={isDark} />

          <div className="mt-1 flex flex-wrap items-center justify-center gap-3.5 sm:gap-4">
            <button
              id="landing-signin-btn"
              type="button"
              onClick={() => navigate('/auth?mode=signin', { state: { mode: 'signin' } })}
              className={`min-w-[132px] rounded-xl border px-7 py-2.5 text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400 ${
                isDark
                  ? 'border-orange-500/70 bg-[#140a07]/85 text-amber-300 shadow-[0_0_20px_rgba(255,94,26,0.16)] hover:border-orange-400 hover:bg-[#1e0f0a] hover:text-amber-200'
                  : 'border-orange-600/75 bg-white/90 text-orange-700 hover:border-orange-600 hover:bg-orange-50'
              }`}
            >
              Sign In
            </button>

            <span
              className={`text-xs font-medium uppercase tracking-widest ${
                isDark ? 'text-slate-400' : 'text-stone-500'
              }`}
            >
              or
            </span>

            <button
              id="landing-signup-btn"
              type="button"
              onClick={() => navigate('/auth?mode=signup', { state: { mode: 'signup' } })}
              className="bf-flame-btn min-w-[132px] rounded-xl px-7 py-2.5 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
            >
              Sign Up
            </button>
          </div>

          {store.user && (
            <Link
              to="/dashboard"
              className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${
                isDark
                  ? 'text-slate-400 hover:text-amber-300'
                  : 'text-stone-600 hover:text-orange-700'
              }`}
            >
              <span>Continue to Dashboard as {store.profile.fullName}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </section>
      </main>
    </div>
  );
};
