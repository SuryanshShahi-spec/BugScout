import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  BarChart3,
  Bug,
  ClipboardList,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  PlayCircle,
  Settings,
  X,
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { useApp } from '../../context/AppContext';

const mainNav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/live-testing', label: 'New Task', icon: PlayCircle },
  { to: '/bugs', label: 'Bug Report', icon: Bug },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/execution', label: 'Test History', icon: ClipboardList },
];

const bottomNav = [
  { to: '/settings', label: 'Settings', icon: Settings },
];

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  open,
  onClose,
  collapsed,
  onToggleCollapsed,
}) => {
  const { bugs, isExecuting, isExecutionPaused } = useApp();
  const openBugsCount = bugs.filter((b) => b.retestStatus !== 'Fixed').length;

  return (
    <>
      {open && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[1px] lg:hidden"
        />
      )}
      <aside
        className={cn(
          'fixed top-0 left-0 z-50 flex h-screen shrink-0 flex-col border-r border-[#1F2937] bg-[#111827]/95 shadow-[12px_0_40px_rgba(0,0,0,0.12)] backdrop-blur-xl transition-all duration-200 lg:sticky lg:translate-x-0',
          collapsed ? 'w-64 lg:w-[76px]' : 'w-64',
          open ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Brand */}
        <div className={cn('flex h-16 items-center justify-between border-b border-[#1F2937]', collapsed ? 'px-4 lg:justify-center lg:px-0' : 'px-5')}>
          <NavLink to="/" className={cn('flex min-w-0 items-center gap-3', collapsed && 'lg:justify-center')} onClick={onClose}>
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-500/35 bg-gradient-to-br from-cyan-500/15 to-violet-500/10 text-blue-400 shadow-[0_0_20px_rgba(34,211,238,0.1)]">
              <img src="/bugscout-logo.png" alt="" className="bugscout-logo-mark h-7 w-7 object-contain" />
              <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#111827] bg-emerald-400" />
            </div>
            <div className={cn('min-w-0', collapsed && 'lg:hidden')}>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold tracking-tight text-white">BugScout</span>
                <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-violet-300 border border-violet-500/25">
                  AI
                </span>
              </div>
              <p className="truncate text-[11px] text-slate-400">AI testing platform</p>
            </div>
          </NavLink>
          <button
            onClick={onClose}
            aria-label="Close sidebar"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Main Navigation */}
        <nav className={cn('flex-1 overflow-y-auto py-4', collapsed ? 'px-3 lg:px-2' : 'px-3')} aria-label="Main navigation">
          <p className={cn('mb-2 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500', collapsed && 'lg:hidden')}>
            Workspace
          </p>
          <ul className="space-y-0.5">
            {mainNav.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  onClick={onClose}
                  title={collapsed ? label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'group relative flex items-center justify-between rounded-xl px-2.5 py-2.5 text-[13px] font-medium transition-all duration-150',
                      collapsed && 'lg:justify-center lg:px-0',
                      isActive
                        ? 'bg-gradient-to-r from-blue-500/15 to-violet-500/10 text-blue-300 shadow-[inset_0_0_0_1px_rgba(96,165,250,0.12)]'
                        : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <span className="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-r bg-blue-500" />
                      )}
                      <span className={cn('flex items-center gap-2.5', collapsed && 'lg:justify-center')}>
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0 transition-colors',
                            isActive
                              ? 'text-blue-400'
                              : 'text-slate-500 group-hover:text-slate-300'
                          )}
                        />
                        <span className={cn(collapsed && 'lg:hidden')}>{label}</span>
                      </span>
                      {to === '/bugs' && openBugsCount > 0 && (
                        <span className={cn('rounded-full border border-rose-500/20 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-400', collapsed && 'lg:hidden')}>
                          {openBugsCount}
                        </span>
                      )}
                      {to === '/execution' && isExecuting && (
                        <span
                          className={cn(
                            'h-2 w-2 rounded-full',
                            isExecutionPaused ? 'bg-amber-400' : 'animate-pulse bg-blue-400'
                          )}
                        />
                      )}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        {/* Bottom Navigation */}
        <div className={cn('border-t border-[#1F2937] py-3', collapsed ? 'px-3 lg:px-2' : 'px-3')}>
          <ul className="space-y-0.5">
            {bottomNav.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  onClick={onClose}
                  title={collapsed ? label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-[13px] font-medium transition-colors',
                      collapsed && 'lg:justify-center lg:px-0',
                      isActive
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0 text-slate-500" />
                  <span className={cn(collapsed && 'lg:hidden')}>{label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="mt-3 hidden h-9 w-full items-center gap-2.5 rounded-xl px-2.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-800/60 hover:text-slate-200 lg:flex"
          >
            {collapsed ? <PanelLeftOpen className="mx-auto h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            <span className={cn(collapsed && 'lg:hidden')}>Collapse sidebar</span>
          </button>
        </div>
      </aside>
    </>
  );
};
