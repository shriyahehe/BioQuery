import { useEffect, useState } from 'react'

import LandingPage from './pages/LandingPage'
import WorkspacePage from './pages/WorkspacePage'

import { checkApiHealth } from './api'

function App() {
  const [apiStatus, setApiStatus] =
    useState('Checking API...')

  const [path, setPath] = useState(
    window.location.pathname,
  )

  useEffect(() => {
    function handleNavigation() {
      setPath(window.location.pathname)
    }

    window.addEventListener(
      'popstate',
      handleNavigation,
    )

    return () => {
      window.removeEventListener(
        'popstate',
        handleNavigation,
      )
    }
  }, [])

  useEffect(() => {
    checkApiHealth()
      .then((data) => {
        setApiStatus(
          data.status === 'ok'
            ? 'API Connected'
            : 'API Error',
        )
      })
      .catch(() => {
        setApiStatus('API Offline')
      })
  }, [])

  const isWorkspace =
    path === '/workspace'

  if (isWorkspace) {
    return <WorkspacePage />
  }

  return (
    <>
      <LandingPage />

      {/* Temporary API status */}
      <div className="fixed bottom-5 right-5 z-50 border border-[#cbd8c8] bg-[#f8f9f5] px-4 py-2 shadow-[0_5px_20px_rgba(23,48,28,0.08)]">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${
              apiStatus === 'API Connected'
                ? 'bg-[#6f9a70]'
                : apiStatus === 'API Offline'
                  ? 'bg-[#b86d61]'
                  : 'bg-[#a5a995]'
            }`}
          />

          <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#5f705f]">
            {apiStatus}
          </span>
        </div>
      </div>
    </>
  )
}

export default App