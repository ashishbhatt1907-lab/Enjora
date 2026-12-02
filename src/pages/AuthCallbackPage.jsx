import { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'

function getSafeNextPath(value) {
  if (!value?.startsWith('/') || value.startsWith('//')) return null

  try {
    const destination = new URL(value, window.location.origin)
    if (
      destination.origin !== window.location.origin ||
      destination.pathname === '/auth/callback'
    ) {
      return null
    }
    return `${destination.pathname}${destination.search}${destination.hash}`
  } catch {
    return null
  }
}

function AuthCallbackPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { loading, user, authError } = useAuth()
  const callbackParams = new URLSearchParams(location.search)
  const isRecovery = callbackParams.get('flow') === 'recovery'
  const nextPath = getSafeNextPath(callbackParams.get('next'))

  useEffect(() => {
    if (!loading && user && !authError) {
      navigate(
        isRecovery ? '/reset-password' : nextPath || '/onboarding',
        { replace: true },
      )
    }
  }, [authError, isRecovery, loading, navigate, nextPath, user])

  return (
    <main className="route-state">
      {loading ? (
        <p>Verifying your Enjora session…</p>
      ) : user && !authError ? (
        <p>{isRecovery ? 'Opening password reset…' : 'Opening your onboarding…'}</p>
      ) : (
        <>
          <p className="eyebrow">Session verification</p>
          <h1>We couldn’t verify your sign-in.</h1>
          <p>{authError || 'Please try signing in again.'}</p>
          <Link className="text-link" to="/login">
            Back to log in
          </Link>
        </>
      )}
    </main>
  )
}

export default AuthCallbackPage
