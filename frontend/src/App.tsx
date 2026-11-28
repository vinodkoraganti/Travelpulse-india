import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { RoutesPage } from './pages/RoutesPage';
import { ComparePage } from './pages/ComparePage';
import { TrendsPage } from './pages/TrendsPage';
import { TravelIndexPage } from './pages/TravelIndexPage';
import { VolatilityPage } from './pages/VolatilityPage';
import { InsightsPage } from './pages/InsightsPage';
import { DataSourcesPage } from './pages/DataSourcesPage';
import { ImportExportPage } from './pages/ImportExportPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/routes" element={<RoutesPage />} />
            <Route path="/compare" element={<ComparePage />} />
            <Route path="/trends" element={<TrendsPage />} />
            <Route path="/index" element={<TravelIndexPage />} />
            <Route path="/volatility" element={<VolatilityPage />} />
            <Route path="/insights" element={<InsightsPage />} />
            <Route path="/sources" element={<DataSourcesPage />} />
            <Route path="/import-export" element={<ImportExportPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
