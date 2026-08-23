import { useEffect, useState } from 'react'

import Navbar from './components/navbar'
import Hero from './components/hero'
import FeatureStory from './components/FeatureStory'
import DashboardShowcase from './components/DashboardShowcase'
import AudienceSection from './components/AudienceSection'
import CapabilitiesSection from './components/CapabilitiesSection'
import FinalCTA from './components/FinalCTA'
import Footer from './components/Footer'

import { checkApiHealth } from './api'

function App() {
  const [apiStatus, setApiStatus] = useState('Checking API...')

  useEffect(() => {
    checkApiHealth()
      .then((data) => {
        setApiStatus(data.status === 'ok' ? 'API Connected' : 'API Error')
      })
      .catch(() => {
        setApiStatus('API Offline')
      })
  }, [])

  return (
    <div className="min-h-screen bg-[#f5f7f0]">

      <Navbar />

      <Hero />

      <FeatureStory />

      <DashboardShowcase />

      <AudienceSection />

      <CapabilitiesSection />

      <FinalCTA />

      <Footer />

      {/* Temporary backend connection indicator */}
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

    </div>
  )
}

export default App