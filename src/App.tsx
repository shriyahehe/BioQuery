import { useEffect, useState } from 'react'

import LandingPage from './pages/LandingPage'
import WorkspacePage from './pages/WorkspacePage'

function App() {
  const [path, setPath] = useState(window.location.pathname)

  useEffect(() => {
    function handleNavigation() {
      setPath(window.location.pathname)
    }

    window.addEventListener('popstate', handleNavigation)
    return () => window.removeEventListener('popstate', handleNavigation)
  }, [])

  return path === '/workspace' ? <WorkspacePage /> : <LandingPage />
}

export default App
