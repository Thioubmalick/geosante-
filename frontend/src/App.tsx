import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { LoadingState } from './components/ui/States'
import { ToastProvider } from './hooks/ToastContext'
import { UserLocationProvider } from './hooks/UserLocationContext'
import { AppLayout } from './layouts/AppLayout'
import HomePage from './pages/HomePage'

const MapPage = lazy(() => import('./pages/MapPage'))
const FacilitiesPage = lazy(() => import('./pages/FacilitiesPage'))
const FacilityDetailPage = lazy(() => import('./pages/FacilityDetailPage'))
const StatisticsPage = lazy(() => import('./pages/StatisticsPage'))
const AnalysisPage = lazy(() => import('./pages/AnalysisPage'))
const AboutPage = lazy(() => import('./pages/AboutPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

export default function App() {
  return (
    <ToastProvider>
      <UserLocationProvider>
        <BrowserRouter>
          <Suspense fallback={<LoadingState />}>
            <Routes>
              <Route element={<AppLayout />}>
                <Route index element={<HomePage />} />
                <Route path="carte" element={<MapPage />} />
                <Route path="etablissements" element={<FacilitiesPage />} />
                <Route path="etablissements/:id" element={<FacilityDetailPage />} />
                <Route path="statistiques" element={<StatisticsPage />} />
                <Route path="analyse" element={<AnalysisPage />} />
                <Route path="a-propos" element={<AboutPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </UserLocationProvider>
    </ToastProvider>
  )
}
