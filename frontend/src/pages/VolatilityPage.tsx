import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Activity, ShieldCheck } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../services/api';
import type { RangeKey, TransportMode } from '../types/api';
import { formatINR, formatNumber } from '../utils/format';
import { Card, DataTypeBadge, SectionHeader, TrendBadge } from '../components/ui';
import { ModeFilter, RangeSelector } from '../components/ui/FilterControls';
import { CoverageNotice, EmptyState, ErrorBanner, LoadingSkeleton } from '../components/ui/Feedback';

export function VolatilityPage() {
  const [range, setRange] = useState<RangeKey>('30d');
  const [mode, setMode] = useState<TransportMode>('all');

  const query = useQuery({
    queryKey: ['volatility', range, mode],
    queryFn: () => api.getVolatility({ range, mode }),
  });

  if (query.isLoading) {
    return <LoadingSkeleton cards={2} withChart />;
  }

  if (query.isError) {
    return (
      <ErrorBanner
        message={query.error instanceof Error ? query.error.message : 'Failed to load volatility data.'}
        onRetry={() => query.refetch()}
      />
    );
  }

  const data = query.data;
  if (!data || data.routes.length === 0) {
    return (
      <EmptyState
        title="No volatility metrics available"
        description="Not enough price observations in the selected range to compute route volatility."
      />
    );
  }

  const highFluctuation = data.routes.slice(0, 4);
  const lowFluctuation = [...data.routes].reverse().slice(0, 4);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <DataTypeBadge label={data.data_label} />
        <div className="flex flex-wrap items-center gap-2.5">
          <ModeFilter value={mode} onChange={setMode} />
          <RangeSelector value={range} onChange={setRange} />
        </div>
      </div>

      <CoverageNotice note={data.coverage_note} />

      {/* High vs Low Fluctuation Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <SectionHeader
            title="Highest Price Fluctuations"
            subtitle="Routes with greatest fare dispersion (Coefficient of Variation %)"
          />
          <div className="space-y-2.5">
            {highFluctuation.map((r) => (
              <div
                key={r.route_id}
                className="flex items-center justify-between rounded-xl border border-rose-100 bg-rose-50/40 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <Activity className="h-4 w-4 text-rose-600" />
                  <Link to={`/trends?route_id=${r.route_id}`} className="text-xs font-semibold text-slate-900 hover:text-blue-600">
                    {r.label}
                  </Link>
                </div>
                <span className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-rose-700 shadow-xs tabular-nums">
                  {formatNumber(r.volatility, 1)}% CV
                </span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <SectionHeader
            title="Most Price-Stable Routes"
            subtitle="Lowest fare volatility across tracked observations"
          />
          <div className="space-y-2.5">
            {lowFluctuation.map((r) => (
              <div
                key={r.route_id}
                className="flex items-center justify-between rounded-xl border border-emerald-100 bg-emerald-50/40 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <Link to={`/trends?route_id=${r.route_id}`} className="text-xs font-semibold text-slate-900 hover:text-blue-600">
                    {r.label}
                  </Link>
                </div>
                <span className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-emerald-700 shadow-xs tabular-nums">
                  {formatNumber(r.volatility, 1)}% CV
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Volatility Chart */}
      <Card>
        <SectionHeader
          title="Route Volatility Comparison"
          subtitle="Coefficient of variation (%) across all tracked routes"
        />
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.routes} margin={{ top: 8, right: 12, left: -12, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: '#64748B' }}
                angle={-18}
                textAnchor="end"
                height={52}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v: number) => `${v}%`}
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip formatter={(val) => `${Number(val).toFixed(2)}%`} />
              <Bar dataKey="volatility" name="Volatility (CV %)" radius={[6, 6, 0, 0]} barSize={28}>
                {data.routes.map((r) => (
                  <Cell
                    key={r.route_id}
                    fill={r.volatility >= 8 ? '#E11D48' : r.volatility >= 5 ? '#F59E0B' : '#06B6D4'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Full Table */}
      <Card>
        <SectionHeader title="Route Volatility Table" subtitle="Sorted from highest to lowest fluctuation" />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="pb-2.5 font-semibold">Route</th>
                <th className="pb-2.5 text-right font-semibold">Volatility (CV)</th>
                <th className="pb-2.5 text-right font-semibold">Variation</th>
                <th className="pb-2.5 text-right font-semibold">Flight Avg</th>
                <th className="pb-2.5 text-right font-semibold">Bus Avg</th>
                <th className="pb-2.5 text-right font-semibold">Data Type</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.routes.map((r) => (
                <tr key={r.route_id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 font-semibold text-slate-900">
                    <Link to={`/trends?route_id=${r.route_id}`} className="hover:text-blue-600">
                      {r.label}
                    </Link>
                  </td>
                  <td className="py-2.5 text-right font-bold text-slate-900 tabular-nums">
                    {formatNumber(r.volatility, 2)}%
                  </td>
                  <td className="py-2.5 text-right">
                    <TrendBadge value={r.variation} />
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-slate-700">{formatINR(r.flight_avg)}</td>
                  <td className="py-2.5 text-right tabular-nums text-slate-700">{formatINR(r.bus_avg)}</td>
                  <td className="py-2.5 text-right">
                    <DataTypeBadge dataType={r.data_type} label={r.data_type} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
