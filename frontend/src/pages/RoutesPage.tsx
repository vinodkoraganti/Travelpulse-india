import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, ChevronLeft, ChevronRight, Search, TrendingUp } from 'lucide-react';
import { api } from '../services/api';
import type { TransportMode } from '../types/api';
import { formatINR, formatNumber } from '../utils/format';
import { Card, DataTypeBadge, ModeBadge, TrendBadge } from '../components/ui';
import { ModeFilter } from '../components/ui/FilterControls';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../components/ui/Feedback';

export function RoutesPage() {
  const [sourceCity, setSourceCity] = useState('');
  const [destinationCity, setDestinationCity] = useState('');
  const [mode, setMode] = useState<TransportMode>('all');
  const [operator, setOperator] = useState('');
  const [travelDate, setTravelDate] = useState('');
  const [minFare, setMinFare] = useState('');
  const [maxFare, setMaxFare] = useState('');
  const [searchText, setSearchText] = useState('');
  const [sort, setSort] = useState<'cheapest' | 'expensive' | 'variation' | 'popularity'>('cheapest');
  const [page, setPage] = useState(1);

  const citiesQuery = useQuery({ queryKey: ['cities'], queryFn: api.getCities });
  const operatorsQuery = useQuery({
    queryKey: ['operators', mode],
    queryFn: () => api.getOperators(mode),
  });

  const routesQuery = useQuery({
    queryKey: ['routes', sourceCity, destinationCity, mode, operator, travelDate, minFare, maxFare, searchText, sort, page],
    queryFn: () =>
      api.getRoutes({
        source_city: sourceCity || undefined,
        destination_city: destinationCity || undefined,
        mode,
        operator: operator || undefined,
        travel_date: travelDate || undefined,
        min_fare: minFare || undefined,
        max_fare: maxFare || undefined,
        q: searchText || undefined,
        sort,
        page,
        page_size: 9,
      }),
  });

  const cities = citiesQuery.data?.cities ?? [];
  const operators = operatorsQuery.data?.items ?? [];

  const resetFilters = () => {
    setSourceCity('');
    setDestinationCity('');
    setMode('all');
    setOperator('');
    setTravelDate('');
    setMinFare('');
    setMaxFare('');
    setSearchText('');
    setSort('cheapest');
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Filter Panel */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                setPage(1);
              }}
              placeholder="Search city or corridor (e.g. Delhi, Mumbai)..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>
          <ModeFilter
            value={mode}
            onChange={(m) => {
              setMode(m);
              setOperator('');
              setPage(1);
            }}
          />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Source City
            </label>
            <select
              value={sourceCity}
              onChange={(e) => {
                setSourceCity(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Origins</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Destination City
            </label>
            <select
              value={destinationCity}
              onChange={(e) => {
                setDestinationCity(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Destinations</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Operator
            </label>
            <select
              value={operator}
              onChange={(e) => {
                setOperator(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Operators</option>
              {operators.map((op) => (
                <option key={op.id} value={op.name}>
                  {op.name} ({op.transport_mode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Travel Date
            </label>
            <input
              type="date"
              value={travelDate}
              onChange={(e) => {
                setTravelDate(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Fare Range (₹)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                placeholder="Min"
                value={minFare}
                onChange={(e) => {
                  setMinFare(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
              <input
                type="number"
                min={0}
                placeholder="Max"
                value={maxFare}
                onChange={(e) => {
                  setMaxFare(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Sort By
            </label>
            <div className="flex items-center gap-2">
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as typeof sort);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                <option value="cheapest">Cheapest Fare</option>
                <option value="expensive">Highest Fare</option>
                <option value="variation">Largest Variation</option>
                <option value="popularity">Popularity</option>
              </select>
              <button
                type="button"
                onClick={resetFilters}
                className="shrink-0 rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      </Card>

      {/* Results */}
      {routesQuery.isLoading ? (
        <LoadingSkeleton cards={6} withChart={false} />
      ) : routesQuery.isError ? (
        <ErrorBanner
          message={routesQuery.error instanceof Error ? routesQuery.error.message : 'Failed to load routes.'}
          onRetry={() => routesQuery.refetch()}
        />
      ) : !routesQuery.data || routesQuery.data.items.length === 0 ? (
        <EmptyState
          title="No matching routes"
          description="Try widening your fare range, clearing the travel date, or resetting filters."
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <>
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Showing <strong className="text-slate-800">{routesQuery.data.items.length}</strong> of{' '}
              <strong className="text-slate-800">{routesQuery.data.total}</strong> tracked routes
            </span>
            <DataTypeBadge dataType={routesQuery.data.data_type} label={routesQuery.data.data_label} />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {routesQuery.data.items.map((route) => (
              <Card key={route.id} className="flex flex-col justify-between transition-shadow hover:shadow-md">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{route.label}</h3>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {route.source_state} → {route.destination_state} · {route.distance_km} km
                      </p>
                    </div>
                    <TrendBadge trend={route.trend} value={route.variation} />
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3">
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Flight Avg</div>
                      <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                        {formatINR(route.flight_avg)}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        Index: {formatNumber(route.flight_index, 1)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Bus Avg</div>
                      <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                        {formatINR(route.bus_avg)}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        Index: {formatNumber(route.bus_index, 1)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-500">Cheapest:</span>
                      <ModeBadge mode={route.cheapest_mode} />
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {formatINR(route.cheapest_fare)}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      Volatility: {route.volatility !== null ? `${route.volatility.toFixed(1)}%` : '—'}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <Link
                    to={`/compare?from=${encodeURIComponent(route.source_city)}&to=${encodeURIComponent(route.destination_city)}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    Compare
                  </Link>
                  <Link
                    to={`/trends?route_id=${encodeURIComponent(route.id)}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    <TrendingUp className="h-3.5 w-3.5" />
                    View Trends
                  </Link>
                </div>
              </Card>
            ))}
          </div>

          {/* Pagination */}
          {routesQuery.data.pages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 pt-4 text-xs">
              <span className="text-slate-500">
                Page {routesQuery.data.page} of {routesQuery.data.pages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" /> Prev
                </button>
                <button
                  type="button"
                  disabled={page >= routesQuery.data.pages}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Next <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
