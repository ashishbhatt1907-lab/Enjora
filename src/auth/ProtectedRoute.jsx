import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext.jsx'

function ProtectedRoute({ children, allowIncompleteOnboarding = false }) {
  const location = useLocation()
  const {
    loading,
    user,
    isConfigured,
    configurationError,
    accountAccess,
    authError,
  } = useAuth()

  if (loading) {
    return (
      <main className="route-state">
        <p>Restoring your session…</p>
      </main>
    )
  }

  if (!isConfigured) {
    return (
      <main className="route-state">
        <p className="eyebrow">Supabase setup needed</p>
        <h1>Connect your Enjora project.</h1>
        <p>{configurationError}</p>
        <p>
          Apply the database migration at
          {' '}
          <code>supabase/migrations/20261117000000_initial_profiles_activities.sql</code>
          {' '}and restart Vite.
        </p>
        {authError && <p className="route-error">{authError}</p>}
      </main>
    )
  }

  if (authError) {
    return (
      <main className="route-state">
        <p className="eyebrow">Could not verify your account</p>
        <h1>We couldn’t load your account status.</h1>
        <p>{authError}</p>
      </main>
    )
  }

  if (!user) {
    return (
      <Navigate
        replace
        state={{ from: `${location.pathname}${location.search}${location.hash}` }}
        to="/login"
      />
    )
  }

  const isEmailVerified =
    Boolean(user.email_confirmed_at || user.confirmed_at) ||
    user.app_metadata?.provider === 'google'
  if (!isEmailVerified) {
    return (
      <main className="route-state">
        <p className="eyebrow">One more step</p>
        <h1>Verify your email to continue.</h1>
        <p>Open the verification link we sent you, then sign in again.</p>
      </main>
    )
  }

  if (!allowIncompleteOnboarding && !accountAccess.adultConfirmed) {
    return <Navigate replace to="/onboarding" />
  }

  if (!allowIncompleteOnboarding && !accountAccess.onboardingComplete) {
    return <Navigate replace to="/onboarding" />
  }

  if (
    allowIncompleteOnboarding &&
    accountAccess.adultConfirmed &&
    accountAccess.onboardingComplete
  ) {
    return <Navigate replace to="/discover" />
  }

  return children
}

export default ProtectedRoute
