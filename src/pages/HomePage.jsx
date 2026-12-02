import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import { SublevelStudioLandingPage } from '../shaders/landing-pages/LandingPages.tsx'
import PublicActivities from '../components/PublicActivities.jsx'
import '../shaders/threeui.css'

function HomePage() {
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const isAuthenticated = Boolean(user)
  const [landingFrame, setLandingFrame] = useState(null)

  useEffect(() => {
    if (!landingFrame) return

    landingFrame.contentWindow?.postMessage(
      {
        type: 'enjora:auth-state',
        loading: authLoading,
        authenticated: isAuthenticated,
      },
      window.location.origin,
    )
  }, [authLoading, isAuthenticated, landingFrame])

  return (
    <div>
      <div className="shader-frame">
        <SublevelStudioLandingPage
          onFrameLoad={setLandingFrame}
          onNavigate={(to) => navigate(to)}
        />
      </div>
      <PublicActivities frame={landingFrame} />
    </div>
  )
}

export default HomePage
