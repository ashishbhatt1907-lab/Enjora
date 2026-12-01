import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Bell, Menu, Moon, Settings, Sun, X } from 'lucide-react'
import { useAuth } from '../auth/AuthContext.jsx'
import { useTheme } from '../contexts/ThemeContext.jsx'
import '../ds.css'

const NAV_LINKS = [
  { to: '/discover', label: 'Discover' },
  { to: '/create', label: 'Create a plan' },
  { to: '/my-activities', label: 'My activities' },
  { to: '/joined-activities', label: 'Joined' },
  { to: '/profile', label: 'Profile' },
]
const ACCOUNT_LINKS = [
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/settings', label: 'Settings', icon: Settings },
]
const MOBILE_LINKS = [...NAV_LINKS, ...ACCOUNT_LINKS]

function EnjoraSiteHeader() {
  const [open, setOpen] = useState(false)
  const [signOutError, setSignOutError] = useState('')
  const { user, signOut } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const { pathname } = useLocation()

  async function handleSignOut() {
    try {
      setSignOutError('')
      await signOut()
    } catch (e) {
      setSignOutError(e?.message ?? 'Sign out failed')
    }
  }

  function closeMenu() {
    setOpen(false)
  }

  return (
    <header className="eds-nav">
      <div className="eds-nav__inner">
        <Link className="eds-nav__brand" to="/" onClick={closeMenu}>
          <span className="eds-nav__mark" aria-hidden="true">e</span>
          enjora
        </Link>

        <nav className="eds-nav__links" aria-label="Main navigation">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.to}
              className={`eds-nav__link${pathname.startsWith(link.to) ? ' eds-nav__link--active' : ''}`}
              to={link.to}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="eds-nav__actions">
          {ACCOUNT_LINKS.map(({ to, label, icon: Icon }) => (
            <Link
              aria-label={label}
              className={`eds-nav__utility${pathname.startsWith(to) ? ' eds-nav__utility--active' : ''}`}
              key={to}
              title={label}
              to={to}
            >
              <Icon size={16} aria-hidden="true" />
            </Link>
          ))}
          <button
            className="eds-nav__theme"
            onClick={toggleTheme}
            type="button"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          {user && (
            <button
              className="eds-nav__logout"
              onClick={handleSignOut}
              type="button"
            >
              Log out
            </button>
          )}
        </div>

        <button
          className="eds-nav__mobile-toggle"
          onClick={() => setOpen((o) => !o)}
          type="button"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {open && (
        <div className="eds-nav__mobile-menu" role="navigation" aria-label="Mobile navigation">
          {MOBILE_LINKS.map((link) => (
            <Link
              key={link.to}
              className={`eds-nav__mobile-link${pathname.startsWith(link.to) ? ' eds-nav__mobile-link--active' : ''}`}
              to={link.to}
              onClick={closeMenu}
            >
              {link.label}
            </Link>
          ))}
          {user && (
            <button
              className="eds-nav__mobile-logout"
              onClick={() => { closeMenu(); handleSignOut() }}
              type="button"
            >
              Log out
            </button>
          )}
        </div>
      )}

      {signOutError && (
        <p
          style={{
            position: 'absolute',
            top: '100%',
            right: 24,
            margin: 0,
            padding: '8px 12px',
            background: '#1a0000',
            border: '1px solid rgba(220,50,50,0.3)',
            color: '#f88',
            fontSize: 11,
            fontFamily: '"Geist", system-ui, sans-serif',
            zIndex: 101,
          }}
        >
          {signOutError}
        </p>
      )}
    </header>
  )
}

export default EnjoraSiteHeader
