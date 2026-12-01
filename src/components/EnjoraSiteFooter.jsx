import { Link } from 'react-router-dom'

const FOOTER_LINKS = [
  { to: '/discover', label: 'Discover' },
  { to: '/create', label: 'Create' },
  { to: '/my-activities', label: 'My activities' },
  { to: '/joined-activities', label: 'Joined' },
  { to: '/profile', label: 'Profile' },
  { to: '/notifications', label: 'Notifications' },
  { to: '/settings', label: 'Settings' },
]

function EnjoraSiteFooter() {
  return (
    <footer className="eds-footer">
      <div className="eds-footer__inner">
        <Link className="eds-footer__brand" to="/">
          <span className="eds-footer__mark" aria-hidden="true">
            e
          </span>
          enjora
        </Link>

        <nav className="eds-footer__links" aria-label="Footer navigation">
          {FOOTER_LINKS.map(({ to, label }) => (
            <Link key={to} to={to}>
              {label}
            </Link>
          ))}
        </nav>

        <p className="eds-footer__copyright">
          © {new Date().getFullYear()} Enjora
        </p>
      </div>
    </footer>
  )
}

export default EnjoraSiteFooter
