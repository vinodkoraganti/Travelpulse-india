import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, Bus, IndianRupee, Plane, Users } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../services/api';
import type { CompareOption, TransportMode } from '../types/api';
import { formatDateShort, formatDuration, formatINR } from '../utils/format';
import { Card, DataTypeBadge, ModeBadge, SectionHeader, StatCard } from '../components/ui';
import { ModeFilter } from '../components/ui/FilterControls';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../components/ui/Feedback';

function OperatorTable({
  title,
  items,
  mode,
  passengers,
}: {
  title: string;
  items: CompareOption[];
  mode: 'flight' | 'bus';
  passengers: number;
}) {
  const Icon = mode === 'flight' ? Plane : Bus;
  return (
    <Card>
      <SectionHeader
        title={title}
        subtitle={`${items.length} option${items.length === 1 ? '' : 's'} sorted by lowest fare`}
        action={<ModeBadge mode={mode} />}
      />
      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-8 text-center">
          <Icon className="h-6 w-6 text-slate-300" />
          <p className="mt-2 text-xs text-slate-500">No {mode} fares available for this selection.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="pb-2.5 font-semibold">Operator</th>
                <th className="pb-2.5 font-semibold">Schedule</th>
                <th className="pb-2.5 font-semibold">Duration</th>
                <th className="pb-2.5 font-semibold">Class / Type</th>
                <th className="pb-2.5 text-right font-semibold">Per Pax</th>
                <th className="pb-2.5 text-right font-semibold">Total ({passengers} pax)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item, idx) => (
                <tr key={`${item.operator_id}-${item.departure}-${idx}`} className="hover:bg-slate-50/70">
                  <td className="py-2.5">
                    <div className="font-semibold text-slate-900">{item.operator}</div>
                    <div className="text-[11px] text-slate-400">{item.source_name}</div>
                  </td>
                  <td className="py-2.5 tabular-nums text-slate-700">
                    {item.departure && item.arrival ? (
                      <>
                        {item.departure} → {item.arrival}
                        {item.arrival_offset > 0 && (
                          <span className="ml-1 text-[10px] font-semibold text-amber-600">
                            +{item.arrival_offset}d
                          </span>
                        )}
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-2.5 tabular-nums text-slate-600">{formatDuration(item.duration_minutes)}</td>
                  <td className="py-2.5 text-slate-600">
                    {mode === 'flight'
                      ? `${item.service_class || 'Economy'}${item.stops !== null ? ` · ${item.stops === 0 ? 'Non-stop' : `${item.stops} stop`}` : ''}`
                      : `${item.layout || 'Sleeper/Seater'} · ${item.is_ac ? 'AC' : 'Non-AC'}`}
                  </td>
                  <td className="py-2.5 text-right font-semibold text-slate-900 tabular-nums">
                    {formatINR(item.fare)}
                  </td>
                  <td className="py-2.5 text-right font-bold text-blue-700 tabular-nums">
                    {formatINR(item.total_fare)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function ComparePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const fromCity = searchParams.get('from') || 'Delhi';
  const toCity = searchParams.get('to') || 'Mumbai';
  const setFromCity = (next: string) => {
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      p.set('from', next);
      p.set('to', toCity);
      return p;
    });
  };
  const setToCity = (next: string) => {
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      p.set('from', fromCity);
      p.set('to', next);
      return p;
    });
  };
  const [travelDate, setTravelDate] = useState('');
  const [mode, setMode] = useState<TransportMode>('all');
  const [passengers, setPassengers] = useState(1);

  const citiesQuery = useQuery({ queryKey: ['cities'], queryFn: api.getCities });
  const cities = citiesQuery.data?.cities ?? [];

  const compareQuery = useQuery({
    queryKey: ['compare', fromCity, toCity, travelDate, mode, passengers],
    queryFn: () =>
      api.compareFares({
        from: fromCity,
        to: toCity,
        travel_date: travelDate || undefined,
        mode,
        passengers,
      }),
    enabled: Boolean(fromCity && toCity),
  });

  const swapCities = () => {
    setSearchParams({ from: toCity, to: fromCity });
  };

  const data = compareQuery.data;

  return (
    <div className="space-y-6">
      {/* Search / Controls */}
      <Card>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              From City
            </label>
            <select
              value={fromCity}
              onChange={(e) => setFromCity(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-center md:col-span-1">
            <button
              type="button"
              onClick={swapCities}
              title="Swap origin and destination"
              className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>
          </div>

          <div className="md:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              To City
            </label>
            <select
              value={toCity}
              onChange={(e) => setToCity(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Travel Date
            </label>
            <input
              type="date"
              value={travelDate}
              onChange={(e) => setTravelDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Passengers (1–9)
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Users className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="number"
                  min={1}
                  max={9}
                  value={passengers}
                  onChange={(e) => setPassengers(Math.min(9, Math.max(1, Number(e.target.value) || 1)))}
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <ModeFilter value={mode} onChange={setMode} />
            </div>
          </div>
        </div>
      </Card>

      {compareQuery.isLoading ? (
        <LoadingSkeleton cards={4} withChart />
      ) : compareQuery.isError ? (
        <ErrorBanner
          message={compareQuery.error instanceof Error ? compareQuery.error.message : 'Comparison failed.'}
          onRetry={() => compareQuery.refetch()}
        />
      ) : !data || !data.route ? (
        <EmptyState
          title="City pair not in tracked catalog"
          description={data?.message || 'Select a tracked origin and destination pair to compare fares.'}
          action={
            data?.suggestion ? (
              <button
                type="button"
                onClick={() => {
                  setFromCity(data.suggestion!.from);
                  setToCity(data.suggestion!.to);
                }}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Switch to {data.suggestion.from} → {data.suggestion.to}
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-2">
              <DataTypeBadge dataType={data.data_type} label={data.data_label} />
              <span>
                Corridor: <strong className="text-slate-800">{data.route.label}</strong> ({data.route.distance_km} km) ·
                Matched date: <strong className="text-slate-800">{formatDateShort(data.matched_date)}</strong>
              </span>
            </div>
            {data.return_note && <span className="text-[11px] text-slate-400">{data.return_note}</span>}
          </div>

          {data.summary && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Cheapest Flight"
                value={formatINR(data.summary.cheapest_flight)}
                subtext={`Highest: ${formatINR(data.summary.highest_flight)} · Avg: ${formatINR(data.summary.average_flight)}`}
                icon={<Plane className="h-4 w-4" />}
                accent="blue"
              />
              <StatCard
                label="Cheapest Bus"
                value={formatINR(data.summary.cheapest_bus)}
                subtext={`Highest: ${formatINR(data.summary.highest_bus)} · Avg: ${formatINR(data.summary.average_bus)}`}
                icon={<Bus className="h-4 w-4" />}
                accent="cyan"
              />
              <StatCard
                label="Avg Price Difference"
                value={formatINR(data.summary.price_difference !== null ? Math.abs(data.summary.price_difference) : null)}
                subtext={
                  data.summary.percentage_difference !== null
                    ? `Bus is ${Math.abs(data.summary.percentage_difference).toFixed(1)}% ${
                        data.summary.percentage_difference >= 0 ? 'cheaper' : 'costlier'
                      } on average`
                    : 'Single-mode comparison'
                }
                icon={<IndianRupee className="h-4 w-4" />}
                accent="navy"
              />
              <StatCard
                label="Best Value Mode"
                value={data.summary.best_value_mode ? data.summary.best_value_mode.toUpperCase() : '—'}
                subtext={`For ${passengers} passenger${passengers > 1 ? 's' : ''}`}
                accent="emerald"
              />
            </div>
          )}

          {data.chart.length > 0 && (
            <Card>
              <SectionHeader
                title="Operator Fare Comparison"
                subtitle="Per-passenger fare across flight (blue) and bus (cyan) operators"
              />
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.chart} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis
                      tickFormatter={(v: number) => `₹${v}`}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip formatter={(val) => formatINR(Number(val))} />
                    <Bar dataKey="fare" name="Fare" radius={[8, 8, 0, 0]} barSize={36}>
                      {data.chart.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.mode === 'flight' ? '#2563EB' : '#06B6D4'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {(mode === 'all' || mode === 'flight') && (
              <OperatorTable title="Flight Operators" items={data.flights} mode="flight" passengers={passengers} />
            )}
            {(mode === 'all' || mode === 'bus') && (
              <OperatorTable title="Bus Operators" items={data.buses} mode="bus" passengers={passengers} />
            )}
          </div>
        </>
      )}
    </div>
  );
}
