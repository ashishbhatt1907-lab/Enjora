import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react'
import { supabaseClient, supabaseConfigError } from '../lib/supabaseClient.js'

const AuthContext = createContext(null)

function getAuthRedirectUrl(path) {
  const configuredSiteUrl = import.meta.env.VITE_SITE_URL?.trim()
  let redirectOrigin

  try {
    const siteUrl = new URL(configuredSiteUrl || window.location.origin)
    if (
      (siteUrl.protocol !== 'https:' &&
        siteUrl.hostname !== 'localhost' &&
        siteUrl.hostname !== '127.0.0.1') ||
      siteUrl.pathname !== '/' ||
      siteUrl.search ||
      siteUrl.hash
    ) {
      throw new Error()
    }
    redirectOrigin = siteUrl.origin
  } catch {
    throw new Error(
      'VITE_SITE_URL must be an HTTPS site origin without a path, query, or fragment.',
    )
  }

  return new URL(path, redirectOrigin).toString()
}

async function getAccountAccess(userId) {
  const { data, error } = await supabaseClient
    .from('profile_preferences')
    .select('adult_confirmed_at, onboarding_completed_at')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw error

  return {
    adultConfirmed: Boolean(data?.adult_confirmed_at),
    onboardingComplete: Boolean(data?.onboarding_completed_at),
  }
}

function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [accountAccess, setAccountAccess] = useState({
    adultConfirmed: false,
    onboardingComplete: false,
  })
  const [loading, setLoading] = useState(Boolean(supabaseClient))
  const [authError, setAuthError] = useState('')
  const sessionUserId = session?.user?.id

  const refreshAccountAccess = useCallback(async () => {
    if (!supabaseClient || !sessionUserId) {
      return false
    }

    try {
      const access = await getAccountAccess(sessionUserId)
      setAccountAccess(access)
      setAuthError('')
      return access.adultConfirmed && access.onboardingComplete
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : 'Could not load account eligibility.',
      )
      throw error
    }
  }, [sessionUserId])

  useEffect(() => {
    if (!supabaseClient) return undefined

    let active = true
    let accessTimeout
    const {
      data: { subscription },
    } = supabaseClient.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return
      setSession(nextSession)
      setAuthError('')
      if (!nextSession?.user) {
        window.clearTimeout(accessTimeout)
        setAccountAccess({ adultConfirmed: false, onboardingComplete: false })
        return
      }

      window.clearTimeout(accessTimeout)
      accessTimeout = window.setTimeout(() => {
        void getAccountAccess(nextSession.user.id)
          .then((access) => {
            if (active) setAccountAccess(access)
          })
          .catch((error) => {
            if (active) {
              setAuthError(
                error instanceof Error
                  ? error.message
                  : 'Could not load account eligibility.',
              )
            }
          })
      }, 0)
    })

    async function restoreSession() {
      try {
        const { data, error } = await supabaseClient.auth.getSession()
        if (error) throw error
        if (!active) return
        setSession(data.session)
        if (data.session?.user) {
          const access = await getAccountAccess(data.session.user.id)
          if (active) setAccountAccess(access)
        } else if (active) {
          setAccountAccess({ adultConfirmed: false, onboardingComplete: false })
        }
      } catch (error) {
        if (active) {
          setAuthError(
            error instanceof Error ? error.message : 'Could not restore the session.',
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void restoreSession()

    return () => {
      active = false
      window.clearTimeout(accessTimeout)
      subscription.unsubscribe()
    }
  }, [])

  async function signUp({ email, password, fullName, username }) {
    if (!supabaseClient) throw new Error(supabaseConfigError)

    const { data, error } = await supabaseClient.auth.signUp({
      email,
      password,
      options: {
        data: {
          adult_confirmed: true,
          full_name: fullName,
          username,
        },
        emailRedirectTo: getAuthRedirectUrl('/auth/callback'),
      },
    })

    if (error) throw error
    return data
  }

  async function signIn({ email, password }) {
    if (!supabaseClient) throw new Error(supabaseConfigError)

    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email,
      password,
    })

    if (error) throw error
    return data
  }

  async function requestPasswordReset(email) {
    if (!supabaseClient) throw new Error(supabaseConfigError)

    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
      redirectTo: getAuthRedirectUrl('/auth/callback?flow=recovery'),
    })

    if (error) throw error
  }

  async function updatePassword(password) {
    if (!supabaseClient) throw new Error(supabaseConfigError)

    const { error } = await supabaseClient.auth.updateUser({ password })
    if (error) throw error
  }

  async function signInWithGoogle(nextPath) {
    if (!supabaseClient) throw new Error(supabaseConfigError)

    const redirectUrl = new URL(getAuthRedirectUrl('/auth/callback'))
    if (nextPath) redirectUrl.searchParams.set('next', nextPath)

    const { data, error } = await supabaseClient.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: redirectUrl.toString(),
      },
    })

    if (error) throw error
    return data
  }

  async function signOut() {
    if (!supabaseClient) throw new Error(supabaseConfigError)

    const { error } = await supabaseClient.auth.signOut()
    if (error) throw error
  }

  const value = {
    session,
    user: session?.user ?? null,
    loading,
    authError,
    accountAccess,
    isConfigured: Boolean(supabaseClient),
    configurationError: supabaseConfigError,
    signUp,
    signIn,
    requestPasswordReset,
    updatePassword,
    signInWithGoogle,
    signOut,
    refreshAccountAccess,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return context
}

export { AuthProvider, useAuth }
