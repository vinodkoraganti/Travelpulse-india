import type {
  CitiesResponse,
  CompareResponse,
  DashboardResponse,
  DataSourcesResponse,
  HealthResponse,
  ImportResponse,
  InsightsResponse,
  OperatorsResponse,
  PaginatedResponse,
  PriceRecord,
  RangeKey,
  RefreshResponse,
  RouteAnalyticsResponse,
  RouteSummary,
  TransportMode,
  TravelIndexResponse,
  TrendsResponse,
  VolatilityResponse,
} from '../types/api';

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || 'http://127.0.0.1:8001';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      sp.set(key, String(value));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiError('Unable to reach the TravelPulse backend server. Check that FastAPI is running on ' + API_BASE_URL, 0);
  }
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { detail?: string };
      if (body?.detail) detail = body.detail;
    } catch {
      // ignore non-json error body
    }
    throw new ApiError(detail, res.status);
  }
  return (await res.json()) as T;
}

export const api = {
  getHealth: () => request<HealthResponse>('/api/health'),

  getCities: () => request<CitiesResponse>('/api/cities'),

  getOperators: (mode?: TransportMode) =>
    request<OperatorsResponse>(`/api/operators${buildQuery({ mode })}`),

  getRoutes: (params: {
    source_city?: string;
    destination_city?: string;
    mode?: TransportMode;
    q?: string;
    operator?: string;
    min_fare?: number | string;
    max_fare?: number | string;
    travel_date?: string;
    sort?: 'cheapest' | 'expensive' | 'variation' | 'popularity';
    page?: number;
    page_size?: number;
  }) => request<PaginatedResponse<RouteSummary>>(`/api/routes${buildQuery(params)}`),

  getRouteDetail: (routeId: string) =>
    request<RouteSummary>(`/api/routes/${encodeURIComponent(routeId)}`),

  getPricesHistory: (params: {
    source_city?: string;
    destination_city?: string;
    mode?: TransportMode;
    operator?: string;
    travel_date?: string;
    collected_from?: string;
    collected_to?: string;
    min_fare?: number | string;
    max_fare?: number | string;
    sort?: 'date_desc' | 'fare_asc' | 'fare_desc';
    page?: number;
    page_size?: number;
  }) => request<PaginatedResponse<PriceRecord>>(`/api/prices/history${buildQuery(params)}`),

  getCurrentPrices: (params: { page?: number; page_size?: number; mode?: TransportMode }) =>
    request<PaginatedResponse<PriceRecord>>(`/api/prices/current${buildQuery(params)}`),

  compareFares: (params: {
    from: string;
    to: string;
    travel_date?: string;
    mode?: TransportMode;
    passengers?: number;
  }) => request<CompareResponse>(`/api/compare${buildQuery(params)}`),

  getDashboard: (params: { range: RangeKey; mode: TransportMode }) =>
    request<DashboardResponse>(`/api/analytics/dashboard${buildQuery(params)}`),

  getTravelIndex: (params: { range: RangeKey }) =>
    request<TravelIndexResponse>(`/api/analytics/index${buildQuery(params)}`),

  getTrends: (params: {
    route_id?: string;
    mode?: TransportMode;
    operator_id?: string;
    range?: RangeKey;
  }) => request<TrendsResponse>(`/api/analytics/trends${buildQuery(params)}`),

  getRouteAnalytics: (routeId: string, params: { range?: RangeKey; mode?: TransportMode }) =>
    request<RouteAnalyticsResponse>(`/api/analytics/route/${encodeURIComponent(routeId)}${buildQuery(params)}`),

  getVolatility: (params: { range: RangeKey; mode: TransportMode }) =>
    request<VolatilityResponse>(`/api/analytics/volatility${buildQuery(params)}`),

  getInsights: (params?: { category?: string; severity?: string; route_id?: string }) =>
    request<InsightsResponse>(`/api/insights${buildQuery(params ?? {})}`),

  getDataSources: () => request<DataSourcesResponse>('/api/data-sources'),

  refreshDemoData: (note?: string) =>
    request<RefreshResponse>('/api/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(note ? { note } : {}),
    }),

  importCsv: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<ImportResponse>('/api/import/csv', {
      method: 'POST',
      body: formData,
    });
  },

  importJson: (records: unknown[]) =>
    request<ImportResponse>('/api/import/json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records }),
    }),

  exportCsvUrl: (params: {
    dataset: 'current' | 'history' | 'index' | 'operators' | 'routes';
    route_id?: string;
    mode?: TransportMode;
  }) => `${API_BASE_URL}/api/export/csv${buildQuery(params)}`,

  downloadExportCsv: async (params: {
    dataset: 'current' | 'history' | 'index' | 'operators' | 'routes';
    route_id?: string;
    mode?: TransportMode;
  }) => {
    const url = `${API_BASE_URL}/api/export/csv${buildQuery(params)}`;
    let res: Response;
    try {
      res = await fetch(url);
    } catch {
      throw new ApiError('Unable to reach backend for CSV export.', 0);
    }
    if (!res.ok) {
      throw new ApiError(`Export failed (${res.status})`, res.status);
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = `travelpulse-${params.dataset}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objectUrl);
  },
};
