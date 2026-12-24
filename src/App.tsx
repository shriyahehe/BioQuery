import { lazy, Suspense, useEffect, useState } from 'react'
import LoadingSkeleton from './components/LoadingSkeleton'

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
    <Suspense fallback={<LoadingSkeleton label="Loading BioQuery" rows={4} className="mx-auto min-h-screen max-w-[1280px] p-6" />}>
      {path === '/workspace' ? <WorkspacePage /> : <LandingPage />}
    </Suspense>
  )
}

export default App
