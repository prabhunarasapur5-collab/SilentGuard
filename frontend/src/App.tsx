import { AppProvider, useApp } from './context/AppContext';
import { LandingPage } from './pages/LandingPage';
import { DashboardPage } from './pages/DashboardPage';
import { AddWebsitePage } from './pages/AddWebsitePage';
import { ProjectDetailsPage } from './pages/ProjectDetailsPage';
import { ScanProgressPage } from './pages/ScanProgressPage';
import { ScanResultsPage } from './pages/ScanResultsPage';
import { DiagnosticReportPage } from './pages/DiagnosticReportPage';
import { ScanHistoryComparisonPage } from './pages/ScanHistoryComparisonPage';

function AppRouter() {
  const { route } = useApp();

  switch (route.page) {
    case 'landing':
      return <LandingPage />;
    case 'dashboard':
      return <DashboardPage />;
    case 'add-website':
      return <AddWebsitePage />;
    case 'project-details':
      return <ProjectDetailsPage projectId={route.projectId} />;
    case 'scan-progress':
      return <ScanProgressPage scanId={route.scanId} />;
    case 'scan-results':
      return <ScanResultsPage scanId={route.scanId} />;
    case 'diagnostic-report':
      return <DiagnosticReportPage scanId={route.scanId} />;
    case 'history':
      return <ScanHistoryComparisonPage initialProjectId={route.projectId} />;
    default:
      return <LandingPage />;
  }
}

export default function App() {
  return (
    <AppProvider>
      <AppRouter />
    </AppProvider>
  );
}
