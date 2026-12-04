import Navbar from '../components/navbar'
import Hero from '../components/hero'
import CapabilitiesSection from '../components/CapabilitiesSection'
import Footer from '../components/Footer'

function LandingPage() {
  return (
    <div className="bq-landing min-h-screen">
      <Navbar />
      <main>
        <Hero />
        <CapabilitiesSection />
      </main>
      <Footer />
    </div>
  )
}

export default LandingPage
