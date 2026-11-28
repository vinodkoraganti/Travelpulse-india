import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Database, Info, Server } from 'lucide-react';
import { api } from '../services/api';
import { formatDateTime } from '../utils/format';
import { Card, DataTypeBadge, SectionHeader } from '../components/ui';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../components/ui/Feedback';

function StatusPill({ status }: { status: string }) {
  const s = status.toLowerCase();
  const isOk = s === 'active' || s === 'ready' || s === 'ok' || s === 'connected';
  const isDisabled = s === 'disabled' || s === 'unconfigured' || s === 'inactive';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
        isOk
          ? 'bg-emerald-50 text-emerald-700'
          : isDisabled
            ? 'bg-slate-100 text-slate-600'
            : 'bg-amber-50 text-amber-800'
      }`}
    >
      {isOk ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
      {status}
    </span>
  );
}

export function DataSourcesPage() {
  const query = useQuery({
    queryKey: ['data-sources'],
    queryFn: api.getDataSources,
  });

  if (query.isLoading) {
    return <LoadingSkeleton cards={3} withChart={false} />;
  }

  if (query.isError) {
    return (
      <ErrorBanner
        message={query.error instanceof Error ? query.error.message : 'Failed to load data sources.'}
        onRetry={() => query.refetch()}
      />
    );
  }

  const data = query.data;
  if (!data) {
    return <EmptyState title="No data sources" description="Backend did not return any source metadata." />;
  }

  return (
    <div className="space-y-6">
      {/* Transparency Banner */}
      <Card className="border-amber-200/80 bg-amber-50/60">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="space-y-1 text-xs text-amber-900">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold">Data Provenance & Transparency</h2>
              <DataTypeBadge
                dataType={data.demo_mode ? 'Simulated' : 'Real'}
                label={data.demo_mode ? 'DEMO MODE ACTIVE' : 'CONNECTED'}
              />
            </div>
            <p className="leading-relaxed">
              Storage backend: <strong className="uppercase">{data.database}</strong>. Simulated demo rows are
              clearly labeled <strong>DEMO DATA — SIMULATED</strong> and are never presented as live airline or bus
              scrapes. Imported CSV/JSON rows are tagged <strong>Imported</strong>. Live collectors only activate when
              explicitly configured and permitted.
            </p>
          </div>
        </div>
      </Card>

      {/* Sources Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {data.items.map((src) => (
          <Card key={src.id} className="flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                    {src.source_type.toLowerCase().includes('db') || src.id.includes('demo') ? (
                      <Database className="h-4 w-4" />
                    ) : (
                      <Server className="h-4 w-4" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{src.name}</h3>
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">
                      {src.source_type} · ID: {src.id}
                    </p>
                  </div>
                </div>
                <StatusPill status={src.status} />
              </div>

              {src.last_error && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {src.last_error}
                </div>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
              <span>
                Records collected:{' '}
                <strong className="text-slate-900 tabular-nums">
                  {src.records_collected.toLocaleString('en-IN')}
                </strong>
              </span>
              <span>
                Last success:{' '}
                <strong className="text-slate-700">
                  {src.last_successful_collection ? formatDateTime(src.last_successful_collection) : '—'}
                </strong>
              </span>
            </div>
          </Card>
        ))}
      </div>

      {/* Provenance Legend */}
      <Card>
        <SectionHeader
          title="Data Classification Guide"
          subtitle="How TravelPulse India labels every fare record"
        />
        <div className="grid grid-cols-1 gap-4 text-xs md:grid-cols-3">
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5">
            <DataTypeBadge dataType="Simulated" label="DEMO DATA — SIMULATED" />
            <p className="mt-2 text-slate-600">
              Synthetic fares generated by the deterministic demo generator or the Refresh Demo Data action for
              offline/hackathon demonstration.
            </p>
          </div>
          <div className="rounded-xl border border-cyan-200/80 bg-cyan-50/40 p-3.5">
            <DataTypeBadge dataType="Imported" label="IMPORTED DATA" />
            <p className="mt-2 text-slate-600">
              User-uploaded fare records validated and ingested via CSV or JSON import endpoints.
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5">
            <DataTypeBadge dataType="Real" label="LIVE DATA" />
            <p className="mt-2 text-slate-600">
              Permitted API or collector feeds when external credentials and endpoints are explicitly enabled.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
