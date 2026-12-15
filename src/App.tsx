import { lazy, Suspense, useEffect, useState } from 'react'

const LandingPage = lazy(() => import('./pages/LandingPage'))
const WorkspacePage = lazy(() => import('./pages/WorkspacePage'))

function App() {
  const [path, setPath] = useState(window.location.pathname)

  useEffect(() => {
    function handleNavigation() {
      setPath(window.location.pathname)
    }

    window.addEventListener('popstate', handleNavigation)
    return () => window.removeEventListener('popstate', handleNavigation)
  }, [])

  return (
    <Suspense fallback={<div className="p-6">Loading BioQuery...</div>}>
      {path === '/workspace' ? <WorkspacePage /> : <LandingPage />}
    </Suspense>
  )
}

export default App
