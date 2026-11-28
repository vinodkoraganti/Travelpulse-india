import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  CheckCircle2,
  Compass,
  Database,
  FileSpreadsheet,
  Gauge,
  LayoutDashboard,
  Lightbulb,
  Menu,
  RefreshCw,
  TrendingUp,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import type { RefreshResponse } from '../../types/api';
import { DataTypeBadge } from '../ui';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/routes', label: 'Explore Routes', icon: Compass },
  { to: '/compare', label: 'Compare Prices', icon: ArrowLeftRight },
  { to: '/trends', label: 'Price Trends', icon: TrendingUp },
  { to: '/index', label: 'Travel Price Index', icon: Gauge },
  { to: '/volatility', label: 'Volatility Analysis', icon: Activity },
  { to: '/insights', label: 'Smart Insights', icon: Lightbulb },
  { to: '/sources', label: 'Data Sources', icon: Database },
  { to: '/import-export', label: 'Import & Export', icon: FileSpreadsheet },
];

const PAGE_TITLES: Record<string, { title: string; subtitle: string }> = {
  '/': {
    title: 'Executive Overview',
    subtitle: 'Real-time multi-modal travel price index & fare intelligence across India',
  },
  '/routes': {
    title: 'Explore Routes',
    subtitle: 'Search tracked city pairs, compare flight & bus averages, and inspect route metrics',
  },
  '/compare': {
    title: 'Compare Prices',
    subtitle: 'Side-by-side flight and bus fare comparison across operators and travel dates',
  },
  '/trends': {
    title: 'Price History & Trends',
    subtitle: 'Historical fare records, operator-level trajectories, and route-level analytics',
  },
  '/index': {
    title: 'Travel Price Index',
    subtitle: 'Equal-weighted composite, flight, and bus indices anchored to the 14-day baseline',
  },
  '/volatility': {
    title: 'Volatility Analysis',
    subtitle: 'Coefficient of variation and fare fluctuation rankings across tracked corridors',
  },
  '/insights': {
    title: 'Smart Insights',
    subtitle: 'Rule-based market alerts, cost-saving opportunities, and volatility signals',
  },
  '/sources': {
    title: 'Data Sources',
    subtitle: 'Collector status, database mode, and transparency on simulated vs imported data',
  },
  '/import-export': {
    title: 'Import & Export',
    subtitle: 'Upload CSV/JSON fare records and export analytics datasets',
  },
};

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [refreshBanner, setRefreshBanner] = useState<{
    type: 'success' | 'error';
    message: string;
    detail?: string;
  } | null>(null);

  const location = useLocation();
  const queryClient = useQueryClient();

  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: api.getHealth,
    refetchInterval: 30_000,
    retry: 1,
  });

  const refreshMutation = useMutation({
    mutationFn: () => api.refreshDemoData('Triggered from TravelPulse dashboard'),
    onSuccess: (res: RefreshResponse) => {
      setRefreshBanner({
        type: 'success',
        message: `${res.data_label}: Added ${res.records_added} simulated fare records for ${res.travel_date}.`,
        detail: res.message,
      });
      queryClient.invalidateQueries();
    },
    onError: (err: Error) => {
      setRefreshBanner({
        type: 'error',
        message: err.message || 'Failed to refresh demo data.',
      });
    },
  });

  const meta = PAGE_TITLES[location.pathname] ?? {
    title: 'TravelPulse India',
    subtitle: 'Multi-modal travel price index',
  };

  const health = healthQuery.data;
  const isOnline = health?.status === 'ok';

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0B132B] text-slate-200">
      {/* Brand */}
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-cyan-400 text-white shadow-md shadow-blue-500/20">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white">TravelPulse</div>
            <div className="text-[11px] font-medium text-cyan-300">India Price Index</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-blue-600/90 to-cyan-600/80 text-white shadow-sm shadow-blue-950/40'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Sidebar Footer Status */}
      <div className="border-t border-white/10 p-4">
        <div className="rounded-xl bg-white/5 p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Backend API</span>
            <span
              className={`inline-flex items-center gap-1 font-semibold ${
                isOnline ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {healthQuery.isLoading ? 'Checking…' : isOnline ? 'Connected' : 'Offline'}
            </span>
          </div>
          {health && (
            <div className="mt-2 space-y-1 border-t border-white/10 pt-2 text-[11px] text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">Routes</span>
                <span className="font-semibold tabular-nums">{health.routes}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Fare Records</span>
                <span className="font-semibold tabular-nums">{health.records.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Store</span>
                <span className="uppercase">{health.database}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="fixed inset-y-0 left-0 z-30 w-64">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[80vw] shadow-2xl">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-slate-900">{meta.title}</h1>
                <p className="hidden text-xs text-slate-500 sm:block">{meta.subtitle}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {health ? (
                <DataTypeBadge dataType={health.data_type} label={health.data_label} />
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                  <WifiOff className="h-3 w-3" />
                  Backend Offline
                </span>
              )}

              <button
                type="button"
                onClick={() => refreshMutation.mutate()}
                disabled={refreshMutation.isPending || !isOnline}
                title="Generates simulated demo fare records for the next day (not live scraping)"
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshMutation.isPending ? 'animate-spin' : ''}`} />
                {refreshMutation.isPending ? 'Refreshing Demo…' : 'Refresh Demo Data'}
              </button>
            </div>
          </div>

          {refreshBanner && (
            <div
              className={`flex items-center justify-between gap-3 border-t px-4 py-2 text-xs sm:px-6 ${
                refreshBanner.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  <strong>{refreshBanner.message}</strong>{' '}
                  {refreshBanner.detail && <span className="opacity-80">({refreshBanner.detail})</span>}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setRefreshBanner(null)}
                className="rounded p-0.5 hover:bg-black/5"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
