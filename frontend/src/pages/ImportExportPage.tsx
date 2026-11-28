import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Download, FileCode2, FileSpreadsheet, Upload } from 'lucide-react';
import { api } from '../services/api';
import type { ImportResponse, TransportMode } from '../types/api';
import { Card, DataTypeBadge, SectionHeader } from '../components/ui';
import { ModeFilter } from '../components/ui/FilterControls';

const SAMPLE_CSV = `source_city,destination_city,transport_mode,operator,travel_date,fare,service_class
Delhi,Mumbai,flight,IndiGo,2026-11-29,5150,Economy
Delhi,Mumbai,bus,IntrCity SmartBus,2026-11-29,1450,AC Sleeper`;

const SAMPLE_JSON = JSON.stringify(
  [
    {
      source_city: 'Bengaluru',
      destination_city: 'Hyderabad',
      transport_mode: 'flight',
      operator: 'IndiGo',
      travel_date: '2026-11-29',
      fare: 3650,
      service_class: 'Economy',
    },
  ],
  null,
  2,
);

const EXPORT_DATASETS: Array<{
  id: 'current' | 'history' | 'index' | 'routes' | 'operators';
  title: string;
  description: string;
}> = [
  { id: 'current', title: 'Current Fares', description: 'Latest fare per route & operator' },
  { id: 'history', title: 'Historical Prices', description: 'Full time-series fare observations' },
  { id: 'index', title: 'Travel Price Index', description: 'Route-level flight, bus & overall indices' },
  { id: 'routes', title: 'Route Summaries', description: 'Corridor averages, indices & variation' },
  { id: 'operators', title: 'Operator Snapshot', description: 'Latest operator-level fare records' },
];

export function ImportExportPage() {
  const queryClient = useQueryClient();
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [jsonText, setJsonText] = useState(SAMPLE_JSON);
  const [importResult, setImportResult] = useState<ImportResponse | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const [exportMode, setExportMode] = useState<TransportMode>('all');
  const [exportRouteId, setExportRouteId] = useState('');
  const [exportingDataset, setExportingDataset] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const routesQuery = useQuery({
    queryKey: ['routes-export-list'],
    queryFn: () => api.getRoutes({ page: 1, page_size: 100 }),
  });

  const csvMutation = useMutation({
    mutationFn: (file: File) => api.importCsv(file),
    onSuccess: (res) => {
      setImportError(null);
      setImportResult(res);
      queryClient.invalidateQueries();
    },
    onError: (err: Error) => {
      setImportResult(null);
      setImportError(err.message);
    },
  });

  const jsonMutation = useMutation({
    mutationFn: (records: unknown[]) => api.importJson(records),
    onSuccess: (res) => {
      setImportError(null);
      setImportResult(res);
      queryClient.invalidateQueries();
    },
    onError: (err: Error) => {
      setImportResult(null);
      setImportError(err.message);
    },
  });

  const handleJsonSubmit = () => {
    setImportError(null);
    try {
      const parsed: unknown = JSON.parse(jsonText);
      const records = Array.isArray(parsed)
        ? parsed
        : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { records?: unknown[] }).records)
          ? (parsed as { records: unknown[] }).records
          : null;
      if (!records) {
        setImportError('JSON must be an array of fare objects or an object with a "records" array.');
        return;
      }
      jsonMutation.mutate(records);
    } catch {
      setImportError('Invalid JSON syntax. Please check your payload.');
    }
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'travelpulse-sample-import.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExport = async (dataset: 'current' | 'history' | 'index' | 'routes' | 'operators') => {
    setExportError(null);
    setExportingDataset(dataset);
    try {
      await api.downloadExportCsv({
        dataset,
        mode: exportMode,
        route_id: exportRouteId || undefined,
      });
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExportingDataset(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Import Feedback */}
      {importError && (
        <Card className="border-rose-200 bg-rose-50/70">
          <div className="flex items-center gap-2.5 text-xs text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{importError}</span>
          </div>
        </Card>
      )}

      {importResult && (
        <Card className="border-emerald-200 bg-emerald-50/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>Imported {importResult.added} fare record(s) into the store.</span>
            </div>
            <DataTypeBadge dataType={importResult.data_type} label={importResult.data_label} />
          </div>
          {importResult.errors.length > 0 && (
            <div className="mt-3 rounded-xl border border-amber-200 bg-white p-3 text-xs text-amber-900">
              <div className="font-semibold">Row Validation Warnings ({importResult.errors.length}):</div>
              <ul className="mt-1 list-disc pl-4 space-y-0.5">
                {importResult.errors.slice(0, 8).map((e, i) => (
                  <li key={i}>
                    Row {e.row}: {e.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}

      {/* Import Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <SectionHeader
            title="Import CSV Fare Data"
            subtitle="Upload a UTF-8 CSV matching tracked catalog routes & operators"
            action={
              <button
                type="button"
                onClick={handleDownloadSampleCsv}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                Download Sample CSV
              </button>
            }
          />
          <div className="space-y-4">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center transition hover:border-blue-400 hover:bg-blue-50/30">
              <FileSpreadsheet className="h-8 w-8 text-blue-600" />
              <span className="mt-2 text-xs font-semibold text-slate-800">
                {csvFile ? csvFile.name : 'Choose a .csv file to upload'}
              </span>
              <span className="mt-1 text-[11px] text-slate-500">
                Required columns: source_city, destination_city, transport_mode, operator, travel_date, fare
              </span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)}
              />
            </label>

            <button
              type="button"
              disabled={!csvFile || csvMutation.isPending}
              onClick={() => csvFile && csvMutation.mutate(csvFile)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              {csvMutation.isPending ? 'Uploading CSV…' : 'Import CSV Records'}
            </button>
          </div>
        </Card>

        <Card>
          <SectionHeader
            title="Import JSON Fare Data"
            subtitle="Paste a JSON array of fare objects or upload a .json file"
          />
          <div className="space-y-3">
            <textarea
              rows={7}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                Load .json File
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) setJsonText(await file.text());
                  }}
                />
              </label>

              <button
                type="button"
                disabled={jsonMutation.isPending}
                onClick={handleJsonSubmit}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 disabled:opacity-50"
              >
                <FileCode2 className="h-4 w-4" />
                {jsonMutation.isPending ? 'Importing JSON…' : 'Import JSON Records'}
              </button>
            </div>
          </div>
        </Card>
      </div>

      {/* Export Section */}
      <Card>
        <SectionHeader
          title="Export CSV Datasets"
          subtitle="Download structured CSV exports directly from /api/export/csv"
          action={
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={exportRouteId}
                onChange={(e) => setExportRouteId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
              >
                <option value="">All Routes</option>
                {(routesQuery.data?.items ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
              <ModeFilter value={exportMode} onChange={setExportMode} />
            </div>
          }
        />

        {exportError && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {exportError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {EXPORT_DATASETS.map((ds) => (
            <div
              key={ds.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/60 p-4"
            >
              <div>
                <h3 className="text-xs font-bold text-slate-900">{ds.title}</h3>
                <p className="mt-1 text-[11px] text-slate-500">{ds.description}</p>
              </div>
              <button
                type="button"
                disabled={exportingDataset === ds.id}
                onClick={() => handleExport(ds.id)}
                className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-xs transition hover:border-blue-300 hover:text-blue-700 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                {exportingDataset === ds.id ? 'Exporting…' : 'Download CSV'}
              </button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
