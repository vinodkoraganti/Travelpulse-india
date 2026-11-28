import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowRight, Lightbulb, TrendingDown, TrendingUp } from 'lucide-react';
import { api } from '../services/api';
import { formatDateTime } from '../utils/format';
import { Card, DataTypeBadge, SeverityBadge } from '../components/ui';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../components/ui/Feedback';

const CATEGORIES = ['all', 'Data Quality', 'Market Trend', 'Price Alert', 'Cost Saving', 'Volatility'];
const SEVERITIES = ['all', 'high', 'medium', 'low', 'info'];

function CategoryIcon({ category }: { category: string }) {
  const c = category.toLowerCase();
  if (c.includes('alert')) return <TrendingUp className="h-4 w-4 text-rose-600" />;
  if (c.includes('saving')) return <TrendingDown className="h-4 w-4 text-emerald-600" />;
  if (c.includes('volatility')) return <AlertCircle className="h-4 w-4 text-amber-600" />;
  return <Lightbulb className="h-4 w-4 text-blue-600" />;
}

export function InsightsPage() {
  const [category, setCategory] = useState('all');
  const [severity, setSeverity] = useState('all');

  const query = useQuery({
    queryKey: ['insights', category, severity],
    queryFn: () =>
      api.getInsights({
        category: category === 'all' ? undefined : category,
        severity: severity === 'all' ? undefined : severity,
      }),
  });

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  category === cat
                    ? 'bg-[#0B132B] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat === 'all' ? 'All Categories' : cat}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Severity:</span>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
            >
              {SEVERITIES.map((sev) => (
                <option key={sev} value={sev}>
                  {sev === 'all' ? 'All Severities' : sev.toUpperCase()}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {query.isLoading ? (
        <LoadingSkeleton cards={4} withChart={false} />
      ) : query.isError ? (
        <ErrorBanner
          message={query.error instanceof Error ? query.error.message : 'Failed to load insights.'}
          onRetry={() => query.refetch()}
        />
      ) : !query.data || query.data.items.length === 0 ? (
        <EmptyState
          title="No insights match these filters"
          description="Try selecting All Categories or All Severities to view all backend-generated signals."
        />
      ) : (
        <>
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Showing <strong className="text-slate-800">{query.data.items.length}</strong> rule-based insights
            </span>
            <DataTypeBadge label={query.data.data_label} />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {query.data.items.map((item, idx) => (
              <Card key={`${item.category}-${idx}`} className="flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100">
                        <CategoryIcon category={item.category} />
                      </div>
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        {item.category}
                      </span>
                    </div>
                    <SeverityBadge severity={item.severity} />
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.description}</p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-400">
                  <span>Generated {formatDateTime(item.generated_at)}</span>
                  {item.route_id && (
                    <Link
                      to={`/trends?route_id=${encodeURIComponent(item.route_id)}`}
                      className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-700"
                    >
                      Inspect {item.route || 'route'} <ArrowRight className="h-3 w-3" />
                    </Link>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
