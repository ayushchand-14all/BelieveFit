import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Camera, Lock, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { SUPPORTED_EXERCISES } from '../lib/exercise-analysis/exercises/registry';
import { ExerciseBlueprintSvg } from '../components/exercise/ExerciseBlueprintSvg';
import { useBelieveFit } from '../context/BelieveFitContext';
import { InteractiveButton } from '../components/ui/InteractiveButton';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { BrandLogo } from '../components/common/BrandLogo';

const HERO_IMAGE = '/src/assets/images/hero_believefit_athlete_1798440459042.jpg';

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { store, openUnavailable } = useBelieveFit();

  const handlePrimaryCta = () => {
    if (store.user) {
      navigate('/dashboard');
    } else {
      navigate('/auth');
    }
  };

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 bg-bf-grid">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#090d16]/88 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-5 sm:px-8">
          <Link
            to="/"
            className="text-white shrink-0 transition-opacity hover:opacity-90"
          >
            <BrandLogo size="md" />
          </Link>

          <nav aria-label="Landing navigation" className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#capabilities" className="relative hover:text-white transition-colors after:absolute after:-bottom-1 after:left-0 after:h-[1.5px] after:w-0 after:bg-cyan-400 after:transition-all after:duration-200 hover:after:w-full whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#exercises" className="relative hover:text-white transition-colors after:absolute after:-bottom-1 after:left-0 after:h-[1.5px] after:w-0 after:bg-cyan-400 after:transition-all after:duration-200 hover:after:w-full whitespace-nowrap shrink-0">
              Exercises
            </a>
            <a href="#privacy" className="relative hover:text-white transition-colors after:absolute after:-bottom-1 after:left-0 after:h-[1.5px] after:w-0 after:bg-cyan-400 after:transition-all after:duration-200 hover:after:w-full whitespace-nowrap shrink-0">
              Privacy
            </a>
            <button
              type="button"
              onClick={() => openUnavailable('aiCoach')}
              className="relative hover:text-white transition-colors after:absolute after:-bottom-1 after:left-0 after:h-[1.5px] after:w-0 after:bg-violet-400 after:transition-all after:duration-200 hover:after:w-full whitespace-nowrap shrink-0"
            >
              AI Coach
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <InteractiveButton onClick={handlePrimaryCta} className="px-4 py-2 text-xs sm:text-sm">
              {store.user ? 'Open Dashboard' : 'Sign In'}
            </InteractiveButton>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-slate-800/70">
          <div className="mx-auto grid max-w-6xl grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 px-5 sm:px-8 py-14 lg:py-20 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 flex flex-col justify-center"
            >
              <p className="text-sm font-medium text-cyan-300">
                On-device MediaPipe Pose Landmarker
              </p>
              <h1
                className="mt-3 font-display font-bold tracking-tight text-white leading-[1.03]"
                style={{ fontSize: 'clamp(2.45rem, 4.4vw, 3.65rem)', textWrap: 'balance' }}
              >
                Real-time movement analysis built for athletes who care about form.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300">
                Count repetitions, inspect joint alignment, and track technique scores across seven
                strength and calisthenics exercises directly in your browser. Your raw camera feed
                stays on your device.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <InteractiveButton onClick={handlePrimaryCta} className="px-6 py-3 text-sm">
                  <span>Start Training</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                </InteractiveButton>
                <motion.a
                  href="#exercises"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  className="rounded-xl border border-slate-700 px-5 py-3 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-500/40 hover:text-white whitespace-nowrap"
                >
                  Explore Exercises
                </motion.a>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="group lg:col-span-6 relative min-h-[280px] sm:min-h-[340px] lg:min-h-[420px] rounded-2xl overflow-hidden border border-slate-800 bg-[#0d1424]"
            >
              <img
                src={HERO_IMAGE}
                alt="Athlete performing a deep barbell squat inside a dark modern training facility"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#090d16]/85 via-[#090d16]/20 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-cyan-300">Camera-based technique guidance</p>
                  <p className="mt-1 font-display text-2xl font-bold text-white">Squat · Deadlift · Calisthenics</p>
                </div>
                <span className="font-mono-tabular text-xs text-slate-300 whitespace-nowrap">
                  7 live analyzers
                </span>
              </div>
            </motion.div>
          </div>

          {/* Grounded 4-column metric strip below hero split */}
          <div className="border-t border-slate-800/70 bg-[#0c1220]/70">
            <div className="mx-auto grid max-w-6xl grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-800/70">
              <div className="px-6 py-5 transition-colors hover:bg-white/[0.02]">
                <p className="font-mono-tabular text-2xl font-semibold text-white">7</p>
                <p className="mt-1 text-xs text-slate-400">Live biomechanical analyzers</p>
              </div>
              <div className="px-6 py-5 transition-colors hover:bg-white/[0.02]">
                <p className="font-mono-tabular text-2xl font-semibold text-white">33 pts</p>
                <p className="mt-1 text-xs text-slate-400">Client-side MediaPipe landmarks</p>
              </div>
              <div className="px-6 py-5 transition-colors hover:bg-white/[0.02]">
                <p className="font-mono-tabular text-2xl font-semibold text-white">0–100</p>
                <p className="mt-1 text-xs text-slate-400">Weighted form score separated from confidence</p>
              </div>
              <div className="px-6 py-5 transition-colors hover:bg-white/[0.02]">
                <p className="font-mono-tabular text-2xl font-semibold text-white">0 KB</p>
                <p className="mt-1 text-xs text-slate-400">Raw webcam video uploaded</p>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities */}
        <section id="capabilities" className="mx-auto max-w-6xl px-5 sm:px-8 py-16">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Engineered for reliable feedback, not guesswork.
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-400 leading-relaxed">
              Every session separates technical form scoring from landmark detection confidence, so
              you never receive a misleading score when a limb leaves the frame.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            <SpotlightCard as="article" className="p-6 border-slate-800 bg-[#0f1625]">
              <Camera className="h-5 w-5 text-cyan-400" aria-hidden="true" />
              <h3 className="mt-4 font-display text-2xl font-bold text-white">
                01. Guided Camera Setup
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                Each movement recommends the exact viewing angle and automatically pauses scoring
                with region-specific instructions if ankles, hips, or wrists are hidden.
              </p>
            </SpotlightCard>

            <SpotlightCard
              as="article"
              spotlightColor="rgba(167, 139, 250, 0.24)"
              className="p-6 border-slate-800 bg-[#0f1625]"
            >
              <SlidersHorizontal className="h-5 w-5 text-violet-400" aria-hidden="true" />
              <h3 className="mt-4 font-display text-2xl font-bold text-white">
                02. Smoothed Rep State Machine
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                Configurable temporal smoothing and multi-phase rep detection eliminate false
                counts from jitter, partial dips, or brief tracking drops.
              </p>
            </SpotlightCard>

            <SpotlightCard
              as="article"
              spotlightColor="rgba(110, 231, 135, 0.22)"
              className="p-6 border-slate-800 bg-[#0f1625]"
            >
              <ShieldCheck className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              <h3 className="mt-4 font-display text-2xl font-bold text-white">
                03. Transparent Limitations
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                Single-camera webcams cannot measure bar path, chest touch point, or load safety.
                BelieveFit states these limits clearly instead of fabricating metrics.
              </p>
            </SpotlightCard>
          </div>
        </section>

        {/* Supported Exercises */}
        <section id="exercises" className="border-t border-slate-800/70 bg-[#0c1220]/50">
          <div className="mx-auto max-w-6xl px-5 sm:px-8 py-16">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                  Seven Supported Movements
                </h2>
                <p className="mt-2 text-sm text-slate-400">
                  Dedicated scoring weights, angle thresholds, and camera guidance per exercise.
                </p>
              </div>
              <button
                type="button"
                onClick={handlePrimaryCta}
                className="group inline-flex items-center gap-1.5 text-sm font-medium text-cyan-400 hover:text-cyan-300 whitespace-nowrap"
              >
                <span>Open full workout library</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {SUPPORTED_EXERCISES.slice(0, 6).map((ex) => (
                <SpotlightCard
                  key={ex.id}
                  onClick={handlePrimaryCta}
                  className="group flex flex-col border-slate-800 bg-[#0f1625]"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#0a0f1c]">
                    {ex.imageUrl ? (
                      <img
                        src={ex.imageUrl}
                        alt={ex.imageAlt}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]">
                        <ExerciseBlueprintSvg exerciseId={ex.id} />
                      </div>
                    )}
                  </div>
                  <div className="p-5 flex-1 flex flex-col">
                    <p className="text-xs text-slate-400">
                      {ex.category}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {ex.mode === 'hold' ? 'Static Hold' : 'Rep Tracking'}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {ex.difficulty}
                    </p>
                    <h3 className="mt-1.5 font-display text-2xl font-bold text-white transition-colors group-hover:text-cyan-300">
                      {ex.name}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-slate-400 flex-1">
                      {ex.cameraGuidance}
                    </p>
                  </div>
                </SpotlightCard>
              ))}
            </div>
          </div>
        </section>

        {/* Privacy & Disclaimer */}
        <section id="privacy" className="mx-auto max-w-6xl px-5 sm:px-8 py-16">
          <SpotlightCard interactive={false} className="p-6 sm:p-8 border-slate-800 bg-[#0f1625]">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="max-w-2xl">
                <div className="flex items-center gap-2.5 text-cyan-400">
                  <Lock className="h-5 w-5" aria-hidden="true" />
                  <span className="text-sm font-medium">Privacy-first architecture</span>
                </div>
                <h2 className="mt-2 font-display text-3xl font-bold text-white">
                  Your live camera analysis runs on your device.
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  Video is not uploaded for form analysis. Only compact numerical summaries—reps,
                  duration, scores, and feedback cues—are stored for your progress history.
                </p>
              </div>
              <InteractiveButton onClick={handlePrimaryCta} className="px-6 py-3 text-sm shrink-0">
                Launch BelieveFit
              </InteractiveButton>
            </div>
          </SpotlightCard>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-8">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-start sm:items-center justify-between gap-3 px-5 sm:px-8 text-xs text-slate-500">
          <p>
            BelieveFit provides camera-based fitness technique guidance and is not a medical
            evaluation.
          </p>
          <div className="flex items-center gap-2">
            <BrandLogo size="sm" showWordmark={false} />
            <span>© {new Date().getFullYear()} BelieveFit</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
