import { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'

function AuthCallbackPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { loading, user, authError } = useAuth()
  const isRecovery = new URLSearchParams(location.search).get('flow') === 'recovery'

  useEffect(() => {
    if (!loading && user && !authError) {
      navigate(isRecovery ? '/reset-password' : '/onboarding', { replace: true })
    }
  }, [authError, isRecovery, loading, navigate, user])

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
