import Navbar from '../components/navbar'
import Hero from '../components/hero'
import FeatureStory from '../components/FeatureStory'
import DashboardShowcase from '../components/DashboardShowcase'
import AudienceSection from '../components/AudienceSection'
import CapabilitiesSection from '../components/CapabilitiesSection'
import FinalCTA from '../components/FinalCTA'
import Footer from '../components/Footer'

function LandingPage() {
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
    </div>
  )
}

export default LandingPage