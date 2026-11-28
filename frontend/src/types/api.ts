export type RangeKey = '7d' | '30d' | '90d' | '6m' | '1y';
export type TransportMode = 'all' | 'flight' | 'bus';
export type SingleMode = 'flight' | 'bus';
export type DataType = 'Simulated' | 'Imported' | 'Real' | 'Mixed';
export type TrendLabel = 'Rising' | 'Falling' | 'Stable' | string;

export interface HealthResponse {
  status: string;
  mode: 'demo' | 'supabase' | string;
  database: string;
  supabase: boolean;
  demo_mode: boolean;
  data_type: DataType;
  data_label: string;
  routes: number;
  records: number;
}

export interface CitiesResponse {
  cities: string[];
}

export interface OperatorItem {
  id: string;
  name: string;
  transport_mode: SingleMode;
  operator_type: string;
  active: number | boolean;
}

export interface OperatorsResponse {
  items: OperatorItem[];
}

export interface IndexBlock {
  baseline_price: number | null;
  current_average_price: number | null;
  index_value: number | null;
  variation_percentage: number | null;
  trend: TrendLabel | null;
  status: string;
}

export interface RouteSummary {
  id: string;
  source_city: string;
  source_state: string;
  destination_city: string;
  destination_state: string;
  distance_km: number;
  popularity: number;
  label: string;
  flight_avg: number | null;
  bus_avg: number | null;
  flight_index: number | null;
  bus_index: number | null;
  flight_variation: number | null;
  bus_variation: number | null;
  flight_block: IndexBlock;
  bus_block: IndexBlock;
  composite_index: number | null;
  composite_variation: number | null;
  variation: number | null;
  trend: TrendLabel | null;
  volatility: number | null;
  typical_volatility: number | null;
  cheapest_mode: SingleMode | null;
  cheapest_fare: number | null;
  sparkline: number[];
  flight_mean: number | null;
  bus_mean: number | null;
  mean_composite: number | null;
  latest_composite: number | null;
  last_updated: string | null;
  data_type: DataType;
  flight_operators: string[];
  bus_operators: string[];
  observations: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  page_size: number;
  total: number;
  pages: number;
  data_label?: string;
  data_type?: DataType;
}

export interface PriceRecord {
  id: number;
  route_id: string;
  operator_id: string;
  transport_mode: SingleMode;
  travel_date: string;
  departure_time: string | null;
  arrival_time: string | null;
  arrival_offset: number;
  duration_minutes: number | null;
  fare: number;
  currency: string;
  source_name: string;
  source_url: string | null;
  data_type: DataType;
  stops: number | null;
  service_class: string | null;
  is_ac: number | boolean | null;
  layout: string | null;
  collected_at: string;
  created_at: string;
  route: string;
  operator: string;
  source_city?: string;
  destination_city?: string;
}

export interface CompareOption {
  id: number | null;
  operator: string;
  operator_id: string;
  departure: string | null;
  arrival: string | null;
  arrival_offset: number;
  duration_minutes: number | null;
  fare: number;
  total_fare: number;
  stops: number | null;
  service_class: string | null;
  is_ac: boolean;
  layout: string | null;
  source_name: string;
  data_type: DataType;
  collected_at: string;
  currency: string;
  mode: SingleMode;
}

export interface CompareSummary {
  cheapest_flight: number | null;
  cheapest_bus: number | null;
  average_flight: number | null;
  average_bus: number | null;
  highest_flight: number | null;
  highest_bus: number | null;
  price_difference: number | null;
  percentage_difference: number | null;
  best_value_mode: SingleMode | null;
}

export interface CompareResponse {
  route: {
    id: string;
    label: string;
    source_city: string;
    destination_city: string;
    distance_km: number;
    source_state: string;
    destination_state: string;
  } | null;
  message: string | null;
  suggestion: {
    route_id: string;
    from: string;
    to: string;
  } | null;
  travel_date?: string | null;
  matched_date?: string | null;
  passengers?: number;
  flights: CompareOption[];
  buses: CompareOption[];
  summary: CompareSummary | null;
  chart: Array<{ name: string; fare: number; mode: SingleMode }>;
  return_note?: string;
  data_label: string;
  data_type: DataType;
}

export interface KpiMetric {
  value: number | null;
  change: number | null;
  trend: TrendLabel;
  sparkline: number[];
  hint: string;
}

export interface IndexTrendPoint {
  date: string;
  flight: number | null;
  bus: number | null;
  overall: number | null;
}

export interface FareComparisonPoint {
  date: string;
  flight: number | null;
  bus: number | null;
}

export interface InsightItem {
  route_id: string | null;
  route: string | null;
  category: string;
  title: string;
  description: string;
  severity: 'high' | 'medium' | 'low' | 'info' | string;
  generated_at: string;
}

export interface RecentUpdateItem {
  route_id: string;
  route: string;
  operator: string;
  mode: SingleMode;
  previous: number | null;
  current: number;
  change: number | null;
  collected_at: string;
  travel_date: string;
  source_name: string;
  data_type: DataType;
}

export interface DashboardResponse {
  mode: string;
  database: string;
  demo_mode: boolean;
  data_type: DataType;
  data_label: string;
  methodology: string;
  limitations: string;
  weighting: string;
  baseline: {
    days: number;
    start: string | null;
    end: string | null;
    description: string;
  };
  as_of: string | null;
  filters: { range: RangeKey; mode: TransportMode };
  coverage_note: string | null;
  kpis: {
    overall_index: KpiMetric;
    flight_index: KpiMetric;
    bus_index: KpiMetric;
    weekly_change: KpiMetric;
    routes_tracked: KpiMetric;
    records: KpiMetric;
  };
  index_trend: IndexTrendPoint[];
  fare_comparison: FareComparisonPoint[];
  cheapest_routes: Array<{
    route_id: string;
    label: string;
    flight_avg: number | null;
    bus_avg: number | null;
    cheapest_mode: SingleMode | null;
    fare: number | null;
    variation: number | null;
    index: number | null;
  }>;
  volatile_routes: Array<{
    route_id: string;
    label: string;
    volatility: number | null;
    variation: number | null;
    mode: TransportMode;
  }>;
  recent_updates: RecentUpdateItem[];
  insights: InsightItem[];
  collection: {
    last_updated: string | null;
    sources: number;
    status: string;
    freshness: string;
    data_type: DataType;
    data_label: string;
    records: number;
    active_sources: number;
  };
}

export interface TravelIndexRouteRow {
  route_id: string;
  label: string;
  source_city: string;
  destination_city: string;
  flight: IndexBlock;
  bus: IndexBlock;
  overall: IndexBlock;
}

export interface TravelIndexResponse {
  methodology: string;
  limitations: string;
  weighting: string;
  baseline: {
    days: number;
    start: string | null;
    end: string | null;
    description: string;
  };
  as_of: string | null;
  coverage_note: string | null;
  filters: { range: RangeKey };
  overall: KpiMetric;
  flight: KpiMetric;
  bus: KpiMetric;
  index_trend: IndexTrendPoint[];
  routes: TravelIndexRouteRow[];
  data_label: string;
  data_type: DataType;
}

export interface TrendsResponse {
  route: {
    id: string;
    label: string;
    source_city: string;
    destination_city: string;
    distance_km: number;
  } | null;
  filters?: { range: RangeKey; mode: TransportMode; operator_id: string | null };
  coverage_note?: string | null;
  insufficient: boolean;
  message: string | null;
  stats?: {
    average: number | null;
    minimum: number | null;
    maximum: number | null;
    median: number | null;
    std: number | null;
    volatility: number | null;
    change: number | null;
    cheapest_period: { date: string; fare: number } | null;
    expensive_period: { date: string; fare: number } | null;
  };
  fare_trend?: Array<{ date: string; fare: number; index: number | null }>;
  index_trend?: IndexTrendPoint[];
  comparison?: FareComparisonPoint[];
  operators?: Array<{
    operator_id: string;
    operator: string | null;
    mode: SingleMode;
    fare: number;
    service_class: string | null;
    is_ac: boolean;
    layout: string | null;
    data_type: DataType;
    source_name: string;
  }>;
  operator_options?: Array<{ id: string; name: string; transport_mode: SingleMode }>;
  variation?: Array<{ date: string; change: number | null }>;
  distribution?: Array<{ label: string; count: number }>;
  data_label?: string;
  data_type?: DataType;
}

export interface RouteAnalyticsResponse {
  route: RouteSummary;
  coverage_note: string | null;
  methodology: string;
  insights: InsightItem[];
  history: Array<{ date: string; fare: number; index: number | null }>;
  index_trend: IndexTrendPoint[];
  comparison: FareComparisonPoint[];
  operators: NonNullable<TrendsResponse['operators']>;
  stats: {
    average: number | null;
    minimum: number | null;
    maximum: number | null;
    median: number | null;
    std: number | null;
    volatility: number | null;
    change: number | null;
  };
  data_type: DataType;
  data_label: string;
  last_updated: string | null;
  filters: { range: RangeKey; mode: TransportMode };
}

export interface VolatilityRouteItem {
  route_id: string;
  label: string;
  volatility: number;
  variation: number | null;
  flight_avg: number | null;
  bus_avg: number | null;
  data_type: DataType;
}

export interface VolatilityResponse {
  coverage_note: string | null;
  filters: { range: RangeKey; mode: TransportMode };
  routes: VolatilityRouteItem[];
  data_label: string;
}

export interface InsightsResponse {
  items: InsightItem[];
  data_label: string;
}

export interface DataSourceItem {
  id: string;
  name: string;
  source_type: string;
  status: string;
  last_successful_collection: string | null;
  last_error: string | null;
  records_collected: number;
}

export interface DataSourcesResponse {
  items: DataSourceItem[];
  demo_mode: boolean;
  database: string;
}

export interface RefreshResponse {
  status: string;
  data_type: DataType;
  data_label: string;
  message: string;
  records_added: number;
  travel_date: string;
}

export interface ImportErrorItem {
  row: number;
  message: string;
}

export interface ImportResponse {
  added: number;
  errors: ImportErrorItem[];
  data_type: DataType;
  data_label: string;
}
