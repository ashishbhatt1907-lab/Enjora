import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'

function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-brand">
          <Link className="brand" to="/" aria-label="Enjora home">
            <span className="brand-mark" aria-hidden="true">
              e
            </span>
            <span>enjora</span>
          </Link>
          <p>Less scrolling. More enjoying.</p>
        </div>
        <nav className="footer-navigation" aria-label="Footer navigation">
          <a href="/#ideas">Find your thing</a>
          <a href="/#how-it-works">How it works</a>
          <Link to="/login">
            Log in <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </nav>
      </div>
    </footer>
  )
}

export default SiteFooter
