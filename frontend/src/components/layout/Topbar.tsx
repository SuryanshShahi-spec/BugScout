import React, { useRef, useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  Bell,
  ChevronRight,
  Menu,
  Moon,
  Search,
  Sun,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { cn } from '../../utils/cn';

const routeMeta: Record<string, { title: string; breadcrumb: string }> = {
  '/': { title: 'Dashboard', breadcrumb: 'Overview' },
  '/live-testing': { title: 'New Task', breadcrumb: 'Autonomous Control Center' },
  '/execution': { title: 'Test History', breadcrumb: 'Execution Archive' },
  '/bugs': { title: 'Bug Report', breadcrumb: 'Defect Triage' },
  '/analytics': { title: 'Analytics', breadcrumb: 'Quality Intelligence' },
  '/settings': { title: 'Settings', breadcrumb: 'Platform Configuration' },
};

interface TopbarProps {
  onMenuClick: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({ onMenuClick }) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const {
    globalSearch,
    setGlobalSearch,
    backendConnected,
    backendLatencyMs,
    checkingHealth,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
  } = useApp();

  const [notifOpen, setNotifOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    window.localStorage.getItem('bugscout-theme') === 'light' ? 'light' : 'dark'
  );
  const notifRef = useRef<HTMLDivElement>(null);

  const meta = routeMeta[pathname] ?? { title: 'AutoQA Agent', breadcrumb: 'Workspace' };
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const savedTheme = window.localStorage.getItem('bugscout-theme');
    if (savedTheme === 'dark' || savedTheme === 'light') setTheme(savedTheme);
  }, [pathname]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem('bugscout-theme', theme);
  }, [theme]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!globalSearch.trim()) return;
    if (pathname !== '/bugs' && pathname !== '/execution') {
      navigate('/bugs');
    }
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#1F2937] bg-[#0B0F19]/90 px-4 backdrop-blur-md lg:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          onClick={onMenuClick}
          aria-label="Open navigation menu"
          className="rounded-lg border border-[#1F2937] bg-[#111827] p-2 text-slate-300 hover:text-white lg:hidden cursor-pointer"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <div className="hidden items-center gap-1.5 text-[11px] text-slate-500 sm:flex">
            <span>BugScout AI</span>
            <ChevronRight className="h-3 w-3" />
            <span className="truncate text-slate-400">{meta.breadcrumb}</span>
          </div>
          <h1 className="truncate text-sm font-semibold text-slate-100 sm:text-base">{meta.title}</h1>
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        {(checkingHealth || backendConnected) && (
          <div
            className="hidden items-center gap-2 rounded-full border border-[#1F2937] bg-[#111827]/80 px-2.5 py-1.5 sm:flex"
            title={
              checkingHealth
                ? 'Checking API connection'
                : `API connected${backendLatencyMs ? ` · ${backendLatencyMs} ms` : ''}`
            }
          >
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                checkingHealth
                  ? 'animate-pulse bg-amber-400'
                  : 'animate-pulse bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.65)]'
              )}
            />
            <span className="text-[10px] font-medium text-slate-400">
              {checkingHealth ? 'Connecting' : 'API online'}
            </span>
          </div>
        )}

        {pathname !== '/live-testing' && (
          <button
            type="button"
            onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            aria-pressed={theme === 'light'}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            className="neon-control inline-flex h-9 w-9 items-center justify-center rounded-lg border border-violet-500/25 bg-[#111827] text-violet-300 transition-colors hover:text-violet-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/50 cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        )}

        {/* Global Search */}
        <form onSubmit={handleSearchSubmit} className="relative hidden md:block">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Search scenarios, bugs, apps..."
            aria-label="Global search"
            className="h-9 w-56 rounded-lg border border-[#1F2937] bg-[#111827] pr-3 pl-9 text-xs text-slate-200 placeholder-slate-500 transition-colors focus:w-64 focus:border-blue-500/60 focus:outline-none lg:w-64"
          />
        </form>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setNotifOpen((o) => !o)}
            aria-label="Notifications"
            className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[#1F2937] bg-[#111827] text-slate-300 transition-colors hover:border-[#2B3648] hover:text-white cursor-pointer"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 flex h-2 w-2 rounded-full bg-blue-500 ring-2 ring-[#111827]" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-[#2B3648] bg-[#111827] shadow-2xl">
              <div className="flex items-center justify-between border-b border-[#1F2937] px-4 py-3">
                <span className="text-xs font-semibold text-slate-100">
                  Notifications {unreadCount > 0 && `(${unreadCount})`}
                </span>
                <button
                  onClick={markAllNotificationsRead}
                  className="text-[11px] font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
                >
                  Mark all read
                </button>
              </div>
              <div className="max-h-72 divide-y divide-[#1F2937] overflow-y-auto">
                {notifications.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => markNotificationRead(n.id)}
                    className={cn(
                      'w-full px-4 py-3 text-left transition-colors hover:bg-slate-800/50 cursor-pointer',
                      !n.read && 'bg-blue-500/[0.04]'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-medium text-slate-200">{n.title}</p>
                      <span className="shrink-0 text-[10px] text-slate-500">{n.time}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{n.description}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div
          className="hidden items-center gap-1.5 rounded-lg border border-emerald-500/15 bg-emerald-500/[0.05] px-2.5 py-2 text-[10px] font-medium text-emerald-300 md:flex"
          title="BugScout works without an account"
        >
          <BadgeCheck className="h-3.5 w-3.5" />
          <span>No sign-in required</span>
        </div>
      </div>
    </header>
  );
};
