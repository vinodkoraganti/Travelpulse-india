import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowRight,
  Bus,
  Database,
  Gauge,
  IndianRupee,
  Plane,
  Route as RouteIcon,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import type { RangeKey, TransportMode } from '../types/api';
import { formatDateShort, formatINR, formatNumber, formatShortAxisDate } from '../utils/format';
import { Card, DataTypeBadge, ModeBadge, SectionHeader, SeverityBadge, StatCard, TrendBadge } from '../components/ui';
import { ModeFilter, RangeSelector } from '../components/ui/FilterControls';
import { CoverageNotice, EmptyState, ErrorBanner, LoadingSkeleton } from '../components/ui/Feedback';

export function DashboardPage() {
  const [range, setRange] = useState<RangeKey>('30d');
  const [mode, setMode] = useState<TransportMode>('all');

  const query = useQuery({
    queryKey: ['dashboard', range, mode],
    queryFn: () => api.getDashboard({ range, mode }),
  });

  if (query.isLoading) {
    return <LoadingSkeleton cards={6} withChart />;
  }

  if (query.isError) {
    return (
      <ErrorBanner
        title="Dashboard unavailable"
        message={query.error instanceof Error ? query.error.message : 'Could not fetch dashboard analytics.'}
        onRetry={() => query.refetch()}
      />
    );
  }

  const data = query.data;
  if (!data) {
    return <EmptyState title="No dashboard data" description="No analytics returned from the backend." />;
  }

  const latestFarePoint = [...data.fare_comparison].reverse().find((p) => p.flight !== null || p.bus !== null);
  const cheapestRoute = data.cheapest_routes[0];

  const modeComparisonBars = [
    {
      name: 'Latest Avg Fare',
      Flight: latestFarePoint?.flight ?? 0,
      Bus: latestFarePoint?.bus ?? 0,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <DataTypeBadge dataType={data.data_type} label={data.data_label} />
          <span className="text-xs text-slate-500">
            As of <strong className="text-slate-700">{formatDateShort(data.as_of)}</strong> ·{' '}
            {data.collection.freshness}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <ModeFilter value={mode} onChange={setMode} />
          <RangeSelector value={range} onChange={setRange} />
        </div>
      </div>

      <CoverageNotice note={data.coverage_note} />

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label="Overall Travel Index"
          value={formatNumber(data.kpis.overall_index.value, 1)}
          change={data.kpis.overall_index.change}
          trend={data.kpis.overall_index.trend}
          subtext={data.kpis.overall_index.hint}
          icon={<Gauge className="h-4 w-4" />}
          accent="blue"
        />
        <StatCard
          label="Flight Price Index"
          value={formatNumber(data.kpis.flight_index.value, 1)}
          change={data.kpis.flight_index.change}
          trend={data.kpis.flight_index.trend}
          subtext={
            latestFarePoint?.flight
              ? `Latest avg flight fare: ${formatINR(latestFarePoint.flight)}`
              : data.kpis.flight_index.hint
          }
          icon={<Plane className="h-4 w-4" />}
          accent="navy"
        />
        <StatCard
          label="Bus Price Index"
          value={formatNumber(data.kpis.bus_index.value, 1)}
          change={data.kpis.bus_index.change}
          trend={data.kpis.bus_index.trend}
          subtext={
            latestFarePoint?.bus
              ? `Latest avg bus fare: ${formatINR(latestFarePoint.bus)}`
              : data.kpis.bus_index.hint
          }
          icon={<Bus className="h-4 w-4" />}
          accent="cyan"
        />
        <StatCard
          label="Routes Monitored"
          value={String(data.kpis.routes_tracked.value ?? 0)}
          subtext={data.kpis.routes_tracked.hint}
          icon={<RouteIcon className="h-4 w-4" />}
          accent="navy"
        />
        <StatCard
          label="Fare Records (Range)"
          value={(data.kpis.records.value ?? 0).toLocaleString('en-IN')}
          change={data.kpis.records.change}
          trend={data.kpis.records.trend}
          subtext={`Total in store: ${data.collection.records.toLocaleString('en-IN')} records`}
          icon={<Database className="h-4 w-4" />}
          accent="blue"
        />
        <StatCard
          label="Cheapest Available Fare"
          value={formatINR(cheapestRoute?.fare)}
          subtext={
            cheapestRoute
              ? `${cheapestRoute.label} (${cheapestRoute.cheapest_mode ?? '—'}) · 7d index move: ${
                  data.kpis.weekly_change.value !== null ? `${data.kpis.weekly_change.value.toFixed(1)}%` : '—'
                }`
              : 'No route fare available'
          }
          icon={<IndianRupee className="h-4 w-4" />}
          accent="emerald"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <SectionHeader
            title="Travel Price Index Trajectory"
            subtitle={`Base 100 = first ${data.baseline.days} observed days (${formatDateShort(data.baseline.start)} – ${formatDateShort(data.baseline.end)})`}
          />
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.index_trend} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="tpOverallGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatShortAxisDate}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                {(mode === 'all' || mode === 'flight') && (
                  <Area
                    type="monotone"
                    dataKey="flight"
                    name="Flight Index"
                    stroke="#2563EB"
                    strokeWidth={2}
                    fillOpacity={0}
                  />
                )}
                {(mode === 'all' || mode === 'bus') && (
                  <Area
                    type="monotone"
                    dataKey="bus"
                    name="Bus Index"
                    stroke="#06B6D4"
                    strokeWidth={2}
                    fillOpacity={0}
                  />
                )}
                {mode === 'all' && (
                  <Area
                    type="monotone"
                    dataKey="overall"
                    name="Composite Index"
                    stroke="#0B132B"
                    strokeWidth={2.5}
                    fill="url(#tpOverallGrad)"
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <SectionHeader
            title="Flight vs Bus Avg Fare"
            subtitle="Latest observed day across tracked routes"
          />
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={modeComparisonBars} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v: number) => `₹${Math.round(v / 1000)}k`}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip formatter={(val) => formatINR(Number(val))} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Flight" fill="#2563EB" radius={[8, 8, 0, 0]} barSize={44} />
                <Bar dataKey="Bus" fill="#06B6D4" radius={[8, 8, 0, 0]} barSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs">
            <div>
              <span className="text-slate-500">Flight Avg</span>
              <div className="mt-0.5 font-bold text-slate-900 tabular-nums">
                {formatINR(latestFarePoint?.flight)}
              </div>
            </div>
            <div>
              <span className="text-slate-500">Bus Avg</span>
              <div className="mt-0.5 font-bold text-slate-900 tabular-nums">
                {formatINR(latestFarePoint?.bus)}
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Popular/Cheapest Routes & Volatility */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <SectionHeader
            title="Cheapest Tracked Corridors"
            subtitle="Lowest latest average fares across modes"
            action={
              <Link
                to="/routes"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                Explore all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="pb-2.5 font-semibold">Route</th>
                  <th className="pb-2.5 font-semibold">Best Mode</th>
                  <th className="pb-2.5 text-right font-semibold">Cheapest Avg</th>
                  <th className="pb-2.5 text-right font-semibold">Variation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.cheapest_routes.map((r) => (
                  <tr key={r.route_id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 font-medium text-slate-900">
                      <Link to={`/trends?route_id=${r.route_id}`} className="hover:text-blue-600">
                        {r.label}
                      </Link>
                    </td>
                    <td className="py-2.5">
                      <ModeBadge mode={r.cheapest_mode} />
                    </td>
                    <td className="py-2.5 text-right font-semibold text-slate-900 tabular-nums">
                      {formatINR(r.fare)}
                    </td>
                    <td className="py-2.5 text-right">
                      <TrendBadge value={r.variation} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <SectionHeader
            title="Most Volatile Routes"
            subtitle="Ranked by coefficient of variation (CV %)"
            action={
              <Link
                to="/volatility"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                Volatility view <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <div className="space-y-3">
            {data.volatile_routes.map((r) => (
              <div
                key={r.route_id}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                    <Activity className="h-4 w-4" />
                  </div>
                  <div>
                    <Link
                      to={`/trends?route_id=${r.route_id}`}
                      className="text-xs font-semibold text-slate-900 hover:text-blue-600"
                    >
                      {r.label}
                    </Link>
                    <div className="text-[11px] text-slate-500">
                      Variation vs baseline:{' '}
                      {r.variation !== null ? `${r.variation > 0 ? '+' : ''}${r.variation.toFixed(1)}%` : '—'}
                    </div>
                  </div>
                </div>
                <span className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-slate-900 shadow-xs tabular-nums">
                  {r.volatility !== null ? `${r.volatility.toFixed(1)}% CV` : '—'}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Recent Insights & Recent Updates */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <SectionHeader
            title="Recent Market Insights"
            subtitle="Rule-based signals generated from observed fare analytics"
            action={
              <Link
                to="/insights"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                All insights <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <div className="space-y-3">
            {data.insights.slice(0, 5).map((item, idx) => (
              <div key={`${item.category}-${idx}`} className="rounded-xl border border-slate-100 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-600">
                    {item.category}
                  </span>
                  <SeverityBadge severity={item.severity} />
                </div>
                <h3 className="mt-1 text-xs font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-0.5 text-xs text-slate-600">{item.description}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <SectionHeader
            title="Latest Fare Observations"
            subtitle="Most recent records per route & operator"
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="pb-2 font-semibold">Route / Operator</th>
                  <th className="pb-2 font-semibold">Mode</th>
                  <th className="pb-2 text-right font-semibold">Fare</th>
                  <th className="pb-2 text-right font-semibold">Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recent_updates.map((u, idx) => (
                  <tr key={`${u.route_id}-${u.operator}-${idx}`} className="hover:bg-slate-50/70">
                    <td className="py-2">
                      <div className="font-medium text-slate-900">{u.route}</div>
                      <div className="text-[11px] text-slate-500">
                        {u.operator} · {formatDateShort(u.travel_date)}
                      </div>
                    </td>
                    <td className="py-2">
                      <ModeBadge mode={u.mode} />
                    </td>
                    <td className="py-2 text-right font-semibold text-slate-900 tabular-nums">
                      {formatINR(u.current)}
                    </td>
                    <td className="py-2 text-right">
                      <TrendBadge value={u.change} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
