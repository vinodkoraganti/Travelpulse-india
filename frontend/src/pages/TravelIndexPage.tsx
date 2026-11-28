import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bus, Gauge, Info, Plane } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import type { RangeKey } from '../types/api';
import { formatDateShort, formatINR, formatNumber, formatShortAxisDate } from '../utils/format';
import { Card, DataTypeBadge, SectionHeader, StatCard, TrendBadge } from '../components/ui';
import { RangeSelector } from '../components/ui/FilterControls';
import { CoverageNotice, EmptyState, ErrorBanner, LoadingSkeleton } from '../components/ui/Feedback';

export function TravelIndexPage() {
  const [range, setRange] = useState<RangeKey>('30d');

  const query = useQuery({
    queryKey: ['travel-index', range],
    queryFn: () => api.getTravelIndex({ range }),
  });

  if (query.isLoading) {
    return <LoadingSkeleton cards={3} withChart />;
  }

  if (query.isError) {
    return (
      <ErrorBanner
        message={query.error instanceof Error ? query.error.message : 'Failed to load Travel Price Index.'}
        onRetry={() => query.refetch()}
      />
    );
  }

  const data = query.data;
  if (!data) {
    return <EmptyState title="No index data" description="The backend did not return index metrics." />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <DataTypeBadge dataType={data.data_type} label={data.data_label} />
          <span className="text-xs text-slate-500">
            As of <strong className="text-slate-700">{formatDateShort(data.as_of)}</strong> · Weighting:{' '}
            <strong className="uppercase text-slate-700">{data.weighting}</strong>
          </span>
        </div>
        <RangeSelector value={range} onChange={setRange} />
      </div>

      <CoverageNotice note={data.coverage_note} />

      {/* Main Index Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatCard
          label="Overall Travel Price Index"
          value={formatNumber(data.overall.value, 1)}
          change={data.overall.change}
          trend={data.overall.trend}
          subtext={data.overall.hint}
          icon={<Gauge className="h-4 w-4" />}
          accent="blue"
        />
        <StatCard
          label="National Flight Index"
          value={formatNumber(data.flight.value, 1)}
          change={data.flight.change}
          trend={data.flight.trend}
          subtext={data.flight.hint}
          icon={<Plane className="h-4 w-4" />}
          accent="navy"
        />
        <StatCard
          label="National Bus Index"
          value={formatNumber(data.bus.value, 1)}
          change={data.bus.change}
          trend={data.bus.trend}
          subtext={data.bus.hint}
          icon={<Bus className="h-4 w-4" />}
          accent="cyan"
        />
      </div>

      {/* Index Trend Chart */}
      <Card>
        <SectionHeader
          title="Multi-Modal Index Trend (Base = 100)"
          subtitle={`Baseline window: ${formatDateShort(data.baseline.start)} – ${formatDateShort(data.baseline.end)} (${data.baseline.days} days)`}
        />
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data.index_trend} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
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
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <ReferenceLine y={100} stroke="#94A3B8" strokeDasharray="4 4" label={{ value: 'Base 100', fontSize: 10, fill: '#64748B' }} />
              <Line type="monotone" dataKey="overall" name="Composite Index" stroke="#0B132B" strokeWidth={2.5} dot={false} />
              <Line type="monotone" dataKey="flight" name="Flight Index" stroke="#2563EB" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="bus" name="Bus Index" stroke="#06B6D4" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Route-level Index Breakdown Table */}
      <Card>
        <SectionHeader
          title="Route-Level Index Breakdown"
          subtitle="Each route uses its own mode-specific 14-day baseline"
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="pb-2.5 font-semibold">Corridor</th>
                <th className="pb-2.5 text-right font-semibold">Flight Base → Curr</th>
                <th className="pb-2.5 text-right font-semibold">Flight Index</th>
                <th className="pb-2.5 text-right font-semibold">Bus Base → Curr</th>
                <th className="pb-2.5 text-right font-semibold">Bus Index</th>
                <th className="pb-2.5 text-right font-semibold">Composite Index</th>
                <th className="pb-2.5 text-right font-semibold">Variation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.routes.map((r) => (
                <tr key={r.route_id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 font-semibold text-slate-900">{r.label}</td>
                  <td className="py-2.5 text-right tabular-nums text-slate-600">
                    {formatINR(r.flight.baseline_price)} → {formatINR(r.flight.current_average_price)}
                  </td>
                  <td className="py-2.5 text-right font-semibold text-blue-700 tabular-nums">
                    {formatNumber(r.flight.index_value, 1)}
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-slate-600">
                    {formatINR(r.bus.baseline_price)} → {formatINR(r.bus.current_average_price)}
                  </td>
                  <td className="py-2.5 text-right font-semibold text-cyan-700 tabular-nums">
                    {formatNumber(r.bus.index_value, 1)}
                  </td>
                  <td className="py-2.5 text-right font-bold text-slate-900 tabular-nums">
                    {formatNumber(r.overall.index_value, 1)}
                  </td>
                  <td className="py-2.5 text-right">
                    <TrendBadge trend={r.overall.trend} value={r.overall.variation_percentage} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Methodology & Limitations */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="bg-slate-50/70">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">Index Methodology</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{data.methodology}</p>
            </div>
          </div>
        </Card>
        <Card className="bg-amber-50/50 border-amber-200/70">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900">Scope & Limitations</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-amber-800">{data.limitations}</p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
