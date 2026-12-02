import { lazy, Suspense } from 'react'
import { Link, Route, Routes, useLocation } from 'react-router-dom'
import { ThemeProvider } from './contexts/ThemeContext.jsx'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import ProtectedRoute from './auth/ProtectedRoute.jsx'
import EnjoraSiteHeader from './components/EnjoraSiteHeader.jsx'
import EnjoraSiteFooter from './components/EnjoraSiteFooter.jsx'
import './App.css'
import './FeaturePages.css'
import './ds.css'
import './SublevelApp.css'

const AuthCallbackPage = lazy(() => import('./pages/AuthCallbackPage.jsx'))
const ActivityDetailsPage = lazy(() => import('./pages/ActivityDetailsPage.jsx'))
const ActivityChatPage = lazy(() => import('./pages/ActivityChatPage.jsx'))
const AuthPage = lazy(() => import('./pages/AuthPage.jsx'))
const CreateActivityPage = lazy(() => import('./pages/CreateActivityPage.jsx'))
const DiscoverPage = lazy(() => import('./pages/DiscoverPage.jsx'))
const JoinedActivitiesPage = lazy(
  () => import('./pages/JoinedActivitiesPage.jsx'),
)
const MyActivitiesPage = lazy(() => import('./pages/MyActivitiesPage.jsx'))
const NotificationsPage = lazy(() => import('./pages/NotificationsPage.jsx'))
const OnboardingPage = lazy(() => import('./pages/OnboardingPage.jsx'))
const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx'))
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'))
const HomePage = lazy(() => import('./pages/HomePage.jsx'))

function ComingSoonPage() {
  return (
    <main className="coming-soon">
      <p className="eyebrow">A little more life is on its way</p>
      <h1>This screen is coming in a later phase.</h1>
      <p>
        No account, private data, or backend action is available on this
        prototype route yet.
      </p>
      <Link className="text-link" to="/">
        <ArrowLeft size={17} aria-hidden="true" />
        Back to home
      </Link>
    </main>
  )
}

function NotFoundPage() {
  return (
    <main className="coming-soon">
      <p className="eyebrow">404 · Wrong turn</p>
      <h1>We can't find that page.</h1>
      <p>Let's get you back to finding your next favorite thing to do.</p>
      <Link className="text-link" to="/">
        Back to Enjora
        <ArrowRight size={17} aria-hidden="true" />
      </Link>
    </main>
  )
}

function App() {
  const location = useLocation()
  const isLandingRoute = location.pathname === '/'
  const isAuthRoute = ['/login', '/signup', '/reset-password'].includes(
    location.pathname,
  )
  const isShell = !isLandingRoute && !isAuthRoute

  return (
    <ThemeProvider>
      <div
        className={[
          'app-shell',
          isLandingRoute ? 'app-shell--landing' : '',
          isShell ? 'enjora-shell eds-grain' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {isShell && <EnjoraSiteHeader />}
        <Suspense
          fallback={
            <main
              className={isLandingRoute ? 'route-loading route-loading--landing' : 'route-loading'}
              role="status"
            >
              Loading Enjora…
            </main>
          }
        >
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<AuthPage key={location.pathname} />} />
            <Route path="/signup" element={<AuthPage key={location.pathname} />} />
            <Route
              path="/reset-password"
              element={<AuthPage key={location.pathname} />}
            />
            <Route path="/auth/callback" element={<AuthCallbackPage />} />
            <Route
              path="/onboarding"
              element={
                <ProtectedRoute allowIncompleteOnboarding>
                  <OnboardingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/discover"
              element={
                <ProtectedRoute>
                  <DiscoverPage />
                </ProtectedRoute>
              }
            />
            <Route path="/activity/:id" element={<ActivityDetailsPage />} />
            <Route
              path="/activity/:id/chat"
              element={
                <ProtectedRoute>
                  <ActivityChatPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/create"
              element={
                <ProtectedRoute>
                  <CreateActivityPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/activity/:id/edit"
              element={
                <ProtectedRoute>
                  <CreateActivityPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-activities"
              element={
                <ProtectedRoute>
                  <MyActivitiesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/joined-activities"
              element={
                <ProtectedRoute>
                  <JoinedActivitiesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/connections"
              element={
                <ProtectedRoute>
                  <ComingSoonPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/messages"
              element={
                <ProtectedRoute>
                  <ComingSoonPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute>
                  <NotificationsPage />
                </ProtectedRoute>
              }
            />
            <Route path="/admin" element={<ComingSoonPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
        {isShell && <EnjoraSiteFooter />}
      </div>
    </ThemeProvider>
  )
}

export default App
