import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Menu, Moon, Sun, X } from 'lucide-react'
import { useAuth } from '../auth/AuthContext.jsx'
import { useTheme } from '../contexts/ThemeContext.jsx'

function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [signOutError, setSignOutError] = useState('')
  const { user, signOut } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const showAppNavigation = Boolean(user)

  function closeMenu() {
    setMenuOpen(false)
  }

  return (
    <header className="site-header">
      <div className="header-inner">
        <Link className="brand" to="/" aria-label="Enjora home" onClick={closeMenu}>
          <span className="brand-mark" aria-hidden="true">
            e
          </span>
          <span>enjora</span>
        </Link>

        <button
          className="menu-toggle"
          type="button"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          aria-controls="primary-navigation"
          onClick={() => setMenuOpen((isOpen) => !isOpen)}
        >
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>

        <nav
          className={`primary-navigation${menuOpen ? ' is-open' : ''}`}
          id="primary-navigation"
          aria-label="Main navigation"
        >
          {showAppNavigation ? (
            <>
              <Link to="/discover" onClick={closeMenu}>
                Discover
              </Link>
              <Link to="/create" onClick={closeMenu}>
                Create a plan
              </Link>
              <Link to="/my-activities" onClick={closeMenu}>
                My activities
              </Link>
              <Link to="/profile" onClick={closeMenu}>
                Profile
              </Link>
            </>
          ) : (
            <>
              <a href="/#ideas" onClick={closeMenu}>
                Find your thing
              </a>
              <a href="/#how-it-works" onClick={closeMenu}>
                How it works
              </a>
            </>
          )}
          <div className="header-actions">
            <button
              className="theme-toggle-button"
              onClick={toggleTheme}
              type="button"
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            >
              {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
            </button>
            {showAppNavigation ? (
              <button
                className="logout-button"
                onClick={async () => {
                  setSignOutError('')
                  try {
                    await signOut()
                    closeMenu()
                  } catch (error) {
                    setSignOutError(
                      error instanceof Error ? error.message : 'Could not log out.',
                    )
                  }
                }}
                type="button"
              >
                Log out
              </button>
            ) : (
              <>
                <Link className="login-link" to="/login" onClick={closeMenu}>
                  Log in
                </Link>
                <Link
                  className="button button-dark button-small"
                  to="/signup"
                  onClick={closeMenu}
                >
                  Get started
                </Link>
              </>
            )}
          </div>
          {signOutError && (
            <p className="header-error" role="alert">
              {signOutError}
            </p>
          )}
        </nav>
      </div>
    </header>
  )
}

export default SiteHeader
