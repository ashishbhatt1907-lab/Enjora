import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { SublevelStudioLandingPage } from '../shaders/landing-pages/LandingPages.tsx'
import PublicActivities from '../components/PublicActivities.jsx'
import '../shaders/threeui.css'

function HomePage() {
  const navigate = useNavigate()
  const [landingFrame, setLandingFrame] = useState(null)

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
