import { useState } from 'react'
import {
  ArrowRight,
  AtSign,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  Sparkles,
  Sun,
  User,
  Zap,
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import { useTheme } from '../contexts/ThemeContext.jsx'
import './AuthPage.css'

function AuthPage() {
  const location = useLocation()
  const { pathname } = location
  const navigate = useNavigate()
  const { theme, toggleTheme } = useTheme()
  const {
    signUp,
    signIn,
    requestPasswordReset,
    updatePassword,
    signInWithGoogle,
    loading,
    user,
  } = useAuth()
  const isSignup = pathname === '/signup'
  const isReset = pathname === '/reset-password'
  const [isRecovering, setIsRecovering] = useState(false)
  const [feedback, setFeedback] = useState(location.state?.notice ?? '')
  const [feedbackType, setFeedbackType] = useState(
    location.state?.notice ? 'success' : 'error',
  )
  const [isAdult, setIsAdult] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (!event.currentTarget.reportValidity()) return
    setFeedback('')
    setFeedbackType('error')
    setSubmitting(true)

    const formData = new FormData(event.currentTarget)
    const email = formData.get('email')?.toString().trim() ?? ''

    try {
      if (isRecovering) {
        await requestPasswordReset(email)
        setFeedbackType('success')
        setFeedback('If an account exists for that email, a password reset link is on its way.')
        return
      }

      if (isReset) {
        const password = formData.get('password').toString()
        if (password !== formData.get('passwordConfirmation').toString()) {
          setFeedback('Those passwords do not match.')
          return
        }
        if (!user) {
          setFeedback('This reset link is no longer valid. Request a new one to continue.')
          return
        }
        await updatePassword(password)
        navigate('/discover', { replace: true })
        return
      }

      const credentials = {
        email,
        password: formData.get('password').toString(),
      }

      if (isSignup) {
        if (!isAdult) {
          setFeedback('Confirm that you are 18 or older to create an account.')
          return
        }
        const { session } = await signUp({
          ...credentials,
          fullName: formData.get('fullName').toString().trim(),
          username: formData.get('username').toString().trim(),
        })
        if (session) {
          navigate('/onboarding', { replace: true })
        } else {
          setFeedbackType('success')
          setFeedback(
            'Signup request received. Check your email for the verification link before continuing.',
          )
        }
      } else {
        await signIn(credentials)
        const destination = location.state?.from || '/discover'
        navigate(destination, { replace: true })
      }
    } catch (error) {
      setFeedbackType('error')
      setFeedback(
        error instanceof Error ? error.message : 'Authentication could not be completed.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function handleGoogleSignIn() {
    setFeedback('')
    if (isSignup && !isAdult) {
      setFeedback('Confirm that you are 18 or older to continue with Google.')
      return
    }
    setSubmitting(true)
    try {
      await signInWithGoogle(location.state?.from)
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message : 'Google sign-in could not be started.',
      )
      setSubmitting(false)
    }
  }

  return (
    <div className="ap-root">
      {/* animated background blobs */}
      <div className="ap-bg" aria-hidden="true">
        <span className="ap-blob ap-blob--1" />
        <span className="ap-blob ap-blob--2" />
        <span className="ap-blob ap-blob--3" />
        <div className="ap-grid" />
      </div>

      <div className="ap-wrap">
        {/* ── LEFT: form panel ───────────────────────────────── */}
        <main className="ap-card">
          <div className="ap-card__header">
            <button
              className="ap-theme-toggle"
              onClick={toggleTheme}
              type="button"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <span className="ap-pill">
              <Sparkles size={12} />
              {isReset
                ? 'Secure your account'
                : isRecovering
                  ? 'Account recovery'
                  : isSignup
                    ? 'Join Enjora'
                    : 'Welcome back'}
            </span>
            <h1 className="ap-card__title">
              {isReset
                ? 'Choose a new password'
                : isRecovering
                  ? 'Reset your password'
                  : isSignup
                    ? 'Create your account'
                    : 'Sign in to Enjora'}
            </h1>
            <p className="ap-card__sub">
              {isReset
                ? 'Use at least eight characters and keep your account protected.'
                : isRecovering
                  ? 'Enter your email and we’ll send a secure reset link if it matches an account.'
                  : isSignup
                    ? 'Find activities, meet people, live more.'
                    : 'Your next experience is waiting.'}
            </p>
          </div>

          <form className="ap-form" onSubmit={handleSubmit}>
            {isSignup && !isReset && !isRecovering && (
              <div className="ap-row-two">
                <div className="ap-field">
                  <label className="ap-field__label" htmlFor="fullName">Full name</label>
                  <div className="ap-field__wrap">
                    <User size={16} className="ap-field__icon" />
                    <input
                      className="ap-field__input"
                      id="fullName"
                      autoComplete="name"
                      maxLength={80}
                      name="fullName"
                      placeholder="Your name"
                      required
                    />
                  </div>
                </div>
                <div className="ap-field">
                  <label className="ap-field__label" htmlFor="username">Username</label>
                  <div className="ap-field__wrap">
                    <AtSign size={16} className="ap-field__icon" />
                    <input
                      className="ap-field__input"
                      id="username"
                      autoComplete="username"
                      maxLength={24}
                      minLength={3}
                      name="username"
                      pattern="[A-Za-z0-9_]+"
                      placeholder="pick-a-name"
                      required
                    />
                  </div>
                  <small className="ap-field__hint">Letters, numbers, underscores</small>
                </div>
              </div>
            )}

            {!isReset && (
              <div className="ap-field">
                <label className="ap-field__label" htmlFor="email">Email address</label>
                <div className="ap-field__wrap">
                  <Mail size={16} className="ap-field__icon" />
                  <input
                    className="ap-field__input"
                    id="email"
                    autoComplete="email"
                    name="email"
                    placeholder="you@example.com"
                    required
                    type="email"
                  />
                </div>
              </div>
            )}

            {!isRecovering && (
              <>
                <div className="ap-field">
                  <label className="ap-field__label" htmlFor="password">Password</label>
                  <div className="ap-field__wrap">
                    <Lock size={16} className="ap-field__icon" />
                    <input
                      className="ap-field__input ap-field__input--password"
                      id="password"
                      autoComplete={isSignup || isReset ? 'new-password' : 'current-password'}
                      minLength={8}
                      name="password"
                      placeholder="At least 8 characters"
                      required
                      type={showPassword ? 'text' : 'password'}
                    />
                    <button
                      className="ap-password-toggle"
                      type="button"
                      onClick={() => setShowPassword((visible) => !visible)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                    >
                      {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>
                {isReset && (
                  <div className="ap-field">
                    <label className="ap-field__label" htmlFor="passwordConfirmation">
                      Confirm new password
                    </label>
                    <div className="ap-field__wrap">
                      <Lock size={16} className="ap-field__icon" />
                      <input
                        className="ap-field__input ap-field__input--password"
                        id="passwordConfirmation"
                        autoComplete="new-password"
                        minLength={8}
                        name="passwordConfirmation"
                        placeholder="Enter your new password again"
                        required
                        type={showPassword ? 'text' : 'password'}
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            {isSignup && !isReset && !isRecovering && (
              <label className="ap-check">
                <input
                  checked={isAdult}
                  name="adultConfirmation"
                  onChange={(e) => setIsAdult(e.target.checked)}
                  required
                  type="checkbox"
                />
                <span>I confirm that I am 18 years of age or older.</span>
              </label>
            )}

            {!isSignup && !isReset && !isRecovering && (
              <button
                className="ap-link-button"
                type="button"
                onClick={() => {
                  setFeedback('')
                  setIsRecovering(true)
                }}
              >
                Forgot password?
              </button>
            )}

            <button
              className="ap-submit"
              disabled={submitting || loading}
              type="submit"
            >
              {submitting ? (
                <span className="ap-submit__spinner" />
              ) : (
                <>
                  {isReset
                    ? 'Update password'
                    : isRecovering
                      ? 'Send reset link'
                      : isSignup
                        ? 'Create account'
                        : 'Sign in'}
                  {!isRecovering && <ArrowRight size={17} />}
                </>
              )}
            </button>

            {feedback && (
              <p
                className={`ap-feedback${feedbackType === 'success' ? ' ap-feedback--success' : ''}`}
                role={feedbackType === 'success' ? 'status' : 'alert'}
              >
                {feedback}
              </p>
            )}
          </form>

          {!isReset && !isRecovering && (
            <div className="ap-divider"><span>or continue with</span></div>
          )}

          {!isReset && !isRecovering && (
            <button
              className="ap-google"
              disabled={submitting || loading}
              onClick={handleGoogleSignIn}
              type="button"
            >
              <svg className="ap-google__icon" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              Continue with Google
            </button>
          )}

          <p className="ap-switch">
            {isRecovering || isReset ? (
              <Link to="/login">Back to sign in</Link>
            ) : (
              <>
                {isSignup ? 'Already have an account?' : 'New to Enjora?'}{' '}
                <Link to={isSignup ? '/login' : '/signup'}>
                  {isSignup ? 'Sign in' : 'Create account'}
                </Link>
              </>
            )}
          </p>
        </main>

        {/* ── RIGHT: decorative panel ─────────────────────── */}
        <aside className="ap-side" aria-hidden="true">
          <div className="ap-side__inner">
            <div className="ap-side__glow" />

            <div className="ap-tags">
              {['Football', 'Trekking', 'Coffee', 'Photography', 'Music', 'Dance', 'Art', 'Pickleball', 'Travel', 'Books'].map((tag, i) => (
                <span key={tag} className="ap-tag" style={{ animationDelay: `${i * 0.15}s` }}>{tag}</span>
              ))}
            </div>

            <div className="ap-side__copy">
              <div className="ap-side__icon">
                <Zap size={28} />
              </div>
              <h2>Find your people.<br />Live your interests.</h2>
              <p>
                Discover local plans, host something you love, and build real-world
                connections around shared interests.
              </p>
              <div className="ap-side__stats">
                <div className="ap-stat">
                  <strong>01</strong>
                  <span>Find a plan</span>
                </div>
                <div className="ap-stat">
                  <strong>02</strong>
                  <span>Meet in person</span>
                </div>
                <div className="ap-stat">
                  <strong>03</strong>
                  <span>Make it yours</span>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}

export default AuthPage
