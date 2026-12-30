import React from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  Camera,
  Dumbbell,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Settings,
  User,
  Utensils,
} from 'lucide-react';
import { useBelieveFit } from '../../context/BelieveFitContext';
import { isSupabaseConfigured } from '../../lib/storage/supabaseClient';
import { InteractiveButton } from '../ui/InteractiveButton';
import { BrandLogo } from '../common/BrandLogo';
import { PlanBadge } from '../PlanBadge';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/workouts', label: 'Workouts', icon: Dumbbell },
  { to: '/progress', label: 'Progress', icon: Activity },
  { to: '/diet', label: 'Diet', icon: Utensils },
  { to: '/progress-images', label: 'Photos', icon: ImageIcon },
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const MOBILE_NAV_ITEMS = [
  { to: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { to: '/workouts', label: 'Train', icon: Dumbbell },
  { to: '/workouts/squat/analyze', label: 'Analyze', icon: Camera },
  { to: '/progress', label: 'Progress', icon: Activity },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export const AppShell: React.FC<{ children: React.ReactNode; title: string }> = ({
  children,
  title,
}) => {
  const { store, signOut } = useBelieveFit();
  const navigate = useNavigate();
  const location = useLocation();

  const handleSignOut = () => {
    signOut();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-[#f4f7fb] text-slate-900 dark:bg-[#090d16] dark:text-slate-100 bg-bf-grid flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-[#0c1220]/90 backdrop-blur-md sticky top-0 h-screen">
        <div className="flex h-16 items-center px-6 border-b border-slate-200 dark:border-slate-800/80">
          <NavLink
            to="/dashboard"
            className="text-slate-900 dark:text-white shrink-0 transition-opacity hover:opacity-90"
          >
            <BrandLogo size="md" />
          </NavLink>
        </div>

        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              location.pathname === item.to ||
              (item.to !== '/dashboard' && location.pathname.startsWith(item.to));
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={`group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-cyan-700 dark:text-cyan-200'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-xl bg-cyan-500/15 border border-cyan-500/20"
                  />
                )}
                <Icon
                  className="relative z-10 h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110"
                  aria-hidden="true"
                />
                <span className="relative z-10 transition-transform duration-200 group-hover:translate-x-0.5">
                  {item.label}
                </span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 dark:border-slate-800/80 p-3 space-y-2">
          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => navigate('/progress#ai-coach')}
            className="flex w-full items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 transition-colors hover:border-cyan-500/50 hover:bg-cyan-500/5 hover:text-cyan-600 dark:hover:text-cyan-300 whitespace-nowrap"
          >
            <span className="flex items-center gap-2.5">
              <MessageSquare className="h-4 w-4 text-cyan-500 dark:text-[#4cc9f0]" aria-hidden="true" />
              AI Coach
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-[#6ee787]">
              Beta
            </span>
          </motion.button>
          {store.user ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={handleSignOut}
              className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-rose-500/10 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 whitespace-nowrap"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              Sign Out
            </motion.button>
          ) : (
            <NavLink
              to="/auth"
              className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium text-cyan-700 dark:text-cyan-300 transition-colors hover:bg-cyan-500/10 whitespace-nowrap"
            >
              <User className="h-4 w-4 shrink-0" aria-hidden="true" />
              Sign In
            </NavLink>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex flex-1 min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800/80 bg-white/85 dark:bg-[#090d16]/85 backdrop-blur-md px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 min-w-0">
            <NavLink
              to="/dashboard"
              className="lg:hidden text-slate-900 dark:text-white shrink-0"
            >
              <BrandLogo size="sm" />
            </NavLink>
            <span className="lg:hidden text-slate-400 dark:text-slate-600" aria-hidden="true">
              /
            </span>
            <h1 className="truncate font-display text-xl sm:text-2xl font-bold tracking-wide text-slate-900 dark:text-slate-100">
              {title}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <PlanBadge />
            <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {store.user ? store.profile.fullName : 'Guest Mode'}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {store.user && isSupabaseConfigured ? 'Cloud sync' : 'On-device mode'}
            </span>
            {!store.user && (
              <NavLink
                to="/auth"
                className="hidden sm:inline-flex items-center rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-500/50 transition-colors whitespace-nowrap"
              >
                Sign In
              </NavLink>
            )}
            <InteractiveButton
              onClick={() => navigate('/workouts/squat/analyze')}
              className="px-3.5 py-2 text-xs sm:text-sm"
            >
              Start Analysis
            </InteractiveButton>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {children}
          <footer className="mt-12 border-t border-slate-200 dark:border-slate-800/70 pt-5 text-xs text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p>BelieveFit provides camera-based fitness technique guidance and is not a medical evaluation.</p>
            <p className="whitespace-nowrap">On-device analysis · Raw video is not uploaded</p>
          </footer>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-14 border-t border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#0b101d]/95 backdrop-blur-md grid grid-cols-5"
      >
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            location.pathname === item.to ||
            (item.to !== '/dashboard' && item.to !== '/workouts/squat/analyze' && location.pathname.startsWith(item.to));
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors active:scale-95 ${
                active
                  ? 'text-cyan-600 dark:text-cyan-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mobile-active-indicator"
                  transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                  className="absolute top-0 h-0.5 w-8 rounded-full bg-cyan-400"
                />
              )}
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
};
