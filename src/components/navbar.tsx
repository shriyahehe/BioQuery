import { useEffect, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import AuthModal from './AuthModal'
import { supabase } from '../lib/supabase'

const navLinks = [
  { label: 'Features', href: '#features' },
  { label: 'Workspace', href: '#workspace' },
  { label: 'Who is it for?', href: '#use-cases' },
  { label: 'Contact', href: '#contact' },
]

function Navbar() {
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signup')
  const [hasSession, setHasSession] = useState(false)

  useEffect(() => {
    let mounted = true

    // Restore the existing Supabase session when the landing page loads.
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (mounted) {
        setHasSession(Boolean(session))
      }
    })

    // Keep the navigation in sync after sign-in, sign-out, or token refresh.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setHasSession(Boolean(session))
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  function openAuth() {
    setAuthMode('signup')
    setAuthOpen(true)
  }

  function handlePrimaryAction() {
    if (hasSession) {
      window.location.href = '/workspace'
      return
    }

    openAuth()
  }

  return (
    <>
      <header className="relative z-50 px-5 pt-5 md:px-8">
        <nav className="mx-auto flex max-w-[1200px] items-center justify-between rounded-[28px] border border-[#d6e0d1] bg-[#fafbf7] px-5 py-3 shadow-[0_8px_30px_rgba(23,48,28,0.05)] md:px-7">
          <a href="#" className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#17301c] text-base font-semibold text-[#f5f7f0]">
              B
            </span>

            <span className="text-[20px] font-semibold tracking-[-0.03em] text-[#17301c]">
              BioQuery
            </span>
          </a>

          <div className="hidden items-center gap-9 md:flex">
            {navLinks.map((link) => (
              <a
                key={link.label}
                href={link.href}
                className="text-[14px] font-medium text-[#526358] transition-colors duration-200 hover:text-[#17301c]"
              >
                {link.label}
              </a>
            ))}
          </div>

          <button
            type="button"
            onClick={handlePrimaryAction}
            className="flex items-center gap-2 rounded-full bg-[#17301c] px-7 py-3.5 text-[14px] font-semibold text-[#f5f7f0] transition-all duration-200 hover:bg-[#214a29] hover:shadow-[0_8px_20px_rgba(23,48,28,0.15)]"
          >
            <span>{hasSession ? 'Open Workspace' : 'Get Started'}</span>

            <ArrowUpRight
              size={16}
              strokeWidth={2}
              className="text-[#f5f7f0]"
            />
          </button>
        </nav>
      </header>

      {authOpen && (
        <AuthModal
          mode={authMode}
          onClose={() => setAuthOpen(false)}
          onModeChange={setAuthMode}
        />
      )}
    </>
  )
}

export default Navbar
