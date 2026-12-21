import { useEffect, useState } from 'react'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import AuthModal from './AuthModal'
import ThemeToggle from './ThemeToggle'
import { supabase } from '../lib/supabase'

const navLinks = [
  { label: 'How it works', href: '#workflow' },
  { label: 'Contact', href: '#contact' },
]

function Navbar() {
  const requestedSignIn = new URLSearchParams(window.location.search).get('auth') === 'signin'
  const [authOpen, setAuthOpen] = useState(requestedSignIn)
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>(requestedSignIn ? 'signin' : 'signup')
  const [hasSession, setHasSession] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    let mounted = true
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (mounted) setHasSession(Boolean(session))
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setHasSession(Boolean(session))
    })
    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  function handlePrimaryAction() {
    if (hasSession) {
      window.location.href = '/workspace'
      return
    }
    setAuthMode('signup')
    setAuthOpen(true)
    setMenuOpen(false)
  }

  return (
    <>
      <header className="bq-nav-wrap sticky top-0 z-50 px-4 pt-3 sm:px-6">
        <nav className="bq-nav relative mx-auto flex max-w-[1200px] items-center justify-between gap-4 rounded-[24px] border px-4 py-3 shadow-sm sm:px-6">
          <a href="/" aria-label="BioQuery home" className="flex shrink-0 items-center gap-2.5">
            <img src="/bioquery-logo.webp" alt="" className="h-10 w-7 object-contain" />
            <span className="text-[19px] font-semibold tracking-[-0.03em]">BioQuery</span>
          </a>

          <div className="hidden items-center gap-8 md:flex">
            {navLinks.map((link) => (
              <a key={link.href} href={link.href} className="bq-nav-link">{link.label}</a>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button type="button" onClick={handlePrimaryAction} className="bq-nav-cta inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-[13px] font-semibold">
              {hasSession ? 'Open workspace' : 'Get started'}
              <ArrowUpRight size={15} aria-hidden="true" />
            </button>
            <button type="button" className="bq-menu-toggle inline-flex h-11 w-11 items-center justify-center rounded-full md:hidden"
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={menuOpen}
              aria-controls="bq-mobile-navigation" onClick={() => setMenuOpen((open) => !open)}>
              {menuOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>

          {menuOpen && (
            <div id="bq-mobile-navigation" className="bq-mobile-menu absolute left-0 right-0 top-[calc(100%+8px)] rounded-2xl border p-3 shadow-lg md:hidden">
              {navLinks.map((link) => (
                <a key={link.href} href={link.href} onClick={() => setMenuOpen(false)} className="bq-mobile-link flex min-h-12 items-center rounded-xl px-4 text-sm font-medium">
                  {link.label}
                </a>
              ))}
            </div>
          )}
        </nav>
      </header>

      {authOpen && <AuthModal mode={authMode} onClose={() => setAuthOpen(false)} onModeChange={setAuthMode} />}
    </>
  )
}

export default Navbar
