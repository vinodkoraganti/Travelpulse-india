import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import type { RangeKey, TransportMode } from '../types/api';
import { formatDateShort, formatINR, formatNumber, formatShortAxisDate } from '../utils/format';
import { Card, DataTypeBadge, ModeBadge, SectionHeader, StatCard } from '../components/ui';
import { ModeFilter, RangeSelector } from '../components/ui/FilterControls';
import { CoverageNotice, EmptyState, ErrorBanner, LoadingSkeleton } from '../components/ui/Feedback';

export function TrendsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const routeId = searchParams.get('route_id') || '';
  const setRouteId = (next: string) => {
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      if (next) p.set('route_id', next);
      else p.delete('route_id');
      return p;
    });
  };
  const [mode, setMode] = useState<TransportMode>('all');
  const [operatorId, setOperatorId] = useState('');
  const [range, setRange] = useState<RangeKey>('30d');
  const [historyPage, setHistoryPage] = useState(1);
  const [historySort, setHistorySort] = useState<'date_desc' | 'fare_asc' | 'fare_desc'>('date_desc');

  const routesListQuery = useQuery({
    queryKey: ['routes-list-all'],
    queryFn: () => api.getRoutes({ page: 1, page_size: 100 }),
  });

  const trendsQuery = useQuery({
    queryKey: ['trends', routeId, mode, operatorId, range],
    queryFn: () =>
      api.getTrends({
        route_id: routeId || undefined,
        mode,
        operator_id: operatorId || undefined,
        range,
      }),
  });

  const activeRouteId = routeId || trendsQuery.data?.route?.id || '';

  const routeDetailQuery = useQuery({
    queryKey: ['route-analytics', activeRouteId, range, mode],
    queryFn: () => api.getRouteAnalytics(activeRouteId, { range, mode }),
    enabled: Boolean(activeRouteId),
  });

  const activeRouteObj = routesListQuery.data?.items.find((r) => r.id === activeRouteId);

  const historyQuery = useQuery({
    queryKey: ['price-history', activeRouteObj?.source_city, activeRouteObj?.destination_city, mode, historySort, historyPage],
    queryFn: () =>
      api.getPricesHistory({
        source_city: activeRouteObj?.source_city,
        destination_city: activeRouteObj?.destination_city,
        mode,
        sort: historySort,
        page: historyPage,
        page_size: 10,
      }),
    enabled: Boolean(activeRouteObj),
  });

  const data = trendsQuery.data;
  const routes = routesListQuery.data?.items ?? [];

  return (
    <div className="space-y-6">
      {/* Controls */}
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[220px]">
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Route Corridor
              </label>
              <select
                value={activeRouteId}
                onChange={(e) => {
                  setRouteId(e.target.value);
                  setOperatorId('');
                  setHistoryPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label} ({r.distance_km} km)
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[180px]">
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Operator Filter
              </label>
              <select
                value={operatorId}
                onChange={(e) => setOperatorId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                <option value="">All Operators</option>
                {(data?.operator_options ?? []).map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.name} ({op.transport_mode})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <ModeFilter
              value={mode}
              onChange={(m) => {
                setMode(m);
                setOperatorId('');
                setHistoryPage(1);
              }}
            />
            <RangeSelector value={range} onChange={setRange} />
          </div>
        </div>
      </Card>

      {trendsQuery.isLoading ? (
        <LoadingSkeleton cards={4} withChart />
      ) : trendsQuery.isError ? (
        <ErrorBanner
          message={trendsQuery.error instanceof Error ? trendsQuery.error.message : 'Failed to load price trends.'}
          onRetry={() => trendsQuery.refetch()}
        />
      ) : !data || data.insufficient ? (
        <EmptyState
          title="Insufficient trend observations"
          description={data?.message || 'Not enough historical data points for the selected filters.'}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <DataTypeBadge dataType={data.data_type} label={data.data_label} />
              {data.route && (
                <span>
                  <strong className="text-slate-800">{data.route.label}</strong> · {data.route.distance_km} km
                </span>
              )}
            </div>
            {routeDetailQuery.data?.last_updated && (
              <span>Last updated: {formatDateShort(routeDetailQuery.data.last_updated)}</span>
            )}
          </div>

          <CoverageNotice note={data.coverage_note} />

          {/* Stats Cards */}
          {data.stats && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Average Fare"
                value={formatINR(data.stats.average)}
                change={data.stats.change}
                subtext={`Median: ${formatINR(data.stats.median)} · Std Dev: ${formatINR(data.stats.std)}`}
                accent="blue"
              />
              <StatCard
                label="Lowest Observed"
                value={formatINR(data.stats.minimum)}
                subtext={
                  data.stats.cheapest_period
                    ? `On ${formatDateShort(data.stats.cheapest_period.date)}`
                    : undefined
                }
                accent="emerald"
              />
              <StatCard
                label="Highest Observed"
                value={formatINR(data.stats.maximum)}
                subtext={
                  data.stats.expensive_period
                    ? `On ${formatDateShort(data.stats.expensive_period.date)}`
                    : undefined
                }
                accent="navy"
              />
              <StatCard
                label="Route Volatility"
                value={data.stats.volatility !== null ? `${formatNumber(data.stats.volatility, 1)}%` : '—'}
                subtext="Coefficient of variation across selected window"
                accent="cyan"
              />
            </div>
          )}

          {/* Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <SectionHeader
                title="Fare Movement Over Time"
                subtitle="Average daily fare (₹) for selected route, mode & operator"
              />
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.fare_trend ?? []} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickFormatter={formatShortAxisDate}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v: number) => `₹${v}`}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip formatter={(val) => formatINR(Number(val))} />
                    <Line
                      type="monotone"
                      dataKey="fare"
                      name="Average Fare"
                      stroke="#2563EB"
                      strokeWidth={2.5}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card>
              <SectionHeader
                title="Flight vs Bus Daily Fare Comparison"
                subtitle="Separate mode series on the same corridor"
              />
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.comparison ?? []} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickFormatter={formatShortAxisDate}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v: number) => `₹${v}`}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip formatter={(val) => formatINR(Number(val))} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    {(mode === 'all' || mode === 'flight') && (
                      <Line
                        type="monotone"
                        dataKey="flight"
                        name="Flight Avg"
                        stroke="#2563EB"
                        strokeWidth={2}
                        dot={false}
                      />
                    )}
                    {(mode === 'all' || mode === 'bus') && (
                      <Line
                        type="monotone"
                        dataKey="bus"
                        name="Bus Avg"
                        stroke="#06B6D4"
                        strokeWidth={2}
                        dot={false}
                      />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Latest Operator Snapshot for this Route */}
          {data.operators && data.operators.length > 0 && (
            <Card>
              <SectionHeader
                title="Latest Operator Fares on Corridor"
                subtitle="Most recent travel date snapshot per operator"
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-400">
                      <th className="pb-2 font-semibold">Operator</th>
                      <th className="pb-2 font-semibold">Mode</th>
                      <th className="pb-2 font-semibold">Details</th>
                      <th className="pb-2 font-semibold">Source</th>
                      <th className="pb-2 text-right font-semibold">Fare</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.operators.map((op) => (
                      <tr key={op.operator_id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 font-semibold text-slate-900">{op.operator || op.operator_id}</td>
                        <td className="py-2.5">
                          <ModeBadge mode={op.mode} />
                        </td>
                        <td className="py-2.5 text-slate-600">
                          {op.mode === 'flight'
                            ? op.service_class || 'Economy'
                            : `${op.layout || 'Standard'} · ${op.is_ac ? 'AC' : 'Non-AC'}`}
                        </td>
                        <td className="py-2.5 text-slate-500">{op.source_name}</td>
                        <td className="py-2.5 text-right font-bold text-slate-900 tabular-nums">
                          {formatINR(op.fare)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* Historical Fare Records Table */}
          <Card>
            <SectionHeader
              title="Historical Fare Records"
              subtitle="Raw fare observations from /api/prices/history"
              action={
                <select
                  value={historySort}
                  onChange={(e) => {
                    setHistorySort(e.target.value as typeof historySort);
                    setHistoryPage(1);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                >
                  <option value="date_desc">Newest First</option>
                  <option value="fare_asc">Lowest Fare</option>
                  <option value="fare_desc">Highest Fare</option>
                </select>
              }
            />
            {historyQuery.isLoading ? (
              <div className="py-8 text-center text-xs text-slate-400">Loading historical records…</div>
            ) : !historyQuery.data || historyQuery.data.items.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">No historical records match this filter.</div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-400">
                        <th className="pb-2 font-semibold">Travel Date</th>
                        <th className="pb-2 font-semibold">Operator</th>
                        <th className="pb-2 font-semibold">Mode</th>
                        <th className="pb-2 font-semibold">Data Type</th>
                        <th className="pb-2 font-semibold">Source</th>
                        <th className="pb-2 text-right font-semibold">Fare</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {historyQuery.data.items.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50/70">
                          <td className="py-2 tabular-nums text-slate-700">{formatDateShort(row.travel_date)}</td>
                          <td className="py-2 font-medium text-slate-900">{row.operator}</td>
                          <td className="py-2">
                            <ModeBadge mode={row.transport_mode} />
                          </td>
                          <td className="py-2">
                            <DataTypeBadge dataType={row.data_type} label={row.data_type} />
                          </td>
                          <td className="py-2 text-slate-500">{row.source_name}</td>
                          <td className="py-2 text-right font-semibold text-slate-900 tabular-nums">
                            {formatINR(row.fare)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {historyQuery.data.pages > 1 && (
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                    <span className="text-slate-500">
                      Page {historyQuery.data.page} of {historyQuery.data.pages} ({historyQuery.data.total} records)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={historyPage <= 1}
                        onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" /> Prev
                      </button>
                      <button
                        type="button"
                        disabled={historyPage >= historyQuery.data.pages}
                        onClick={() => setHistoryPage((p) => p + 1)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        Next <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
