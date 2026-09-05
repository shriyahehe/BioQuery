import { useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Eye,
  EyeOff,
  X,
} from 'lucide-react'

import { signIn, signUp } from '../lib/auth'

type AuthMode = 'signin' | 'signup'

type AuthModalProps = {
  mode: AuthMode
  onClose: () => void
  onModeChange: (mode: AuthMode) => void
}

function AuthModal({
  mode,
  onClose,
  onModeChange,
}: AuthModalProps) {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  const isSignup = mode === 'signup'

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    setMessage('')
    setLoading(true)

    try {
      if (isSignup) {
        const data = await signUp({
          email,
          password,
          fullName,
        })

        if (!data.session) {
          setMessage(
            'Account created. Please confirm your email before continuing.',
          )
          return
        }

        setMessage('Account created successfully.')

        window.setTimeout(() => {
          window.location.href = '/workspace'
        }, 400)
      } else {
        await signIn({
          email,
          password,
        })

        setMessage('Welcome back to BioQuery.')

        window.setTimeout(() => {
          window.location.href = '/workspace'
        }, 400)
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Something went wrong. Please try again.',
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#102017]/45 px-5 py-8 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <div className="relative w-full max-w-[480px] overflow-hidden rounded-[30px] border border-[#d6e0d1] bg-[#fafbf7] shadow-[0_30px_100px_rgba(23,48,28,0.20)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full border border-[#d6e0d1] text-[#526358] transition hover:bg-[#eef3e9] hover:text-[#17301c]"
        >
          <X size={18} />
        </button>

        <div className="px-7 pb-8 pt-9 md:px-10 md:pt-10">
          <div className="mb-8 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#17301c] text-sm font-semibold text-[#f5f7f0]">
              B
            </span>

            <span className="text-[18px] font-semibold tracking-[-0.03em] text-[#17301c]">
              BioQuery
            </span>
          </div>

          <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.24em] text-[#68806e]">
            {isSignup
              ? 'Create your workspace'
              : 'Research workspace'}
          </p>

          <h2 className="max-w-[360px] font-serif text-[42px] leading-[0.94] tracking-[-0.045em] text-[#17301c]">
            {isSignup
              ? 'Start your discovery.'
              : 'Welcome back.'}
          </h2>

          <p className="mt-4 max-w-[390px] text-[14px] leading-6 text-[#617066]">
            {isSignup
              ? 'Create your BioQuery account and bring your research into one intelligent workspace.'
              : 'Sign in to continue exploring biological literature, genes, proteins, and datasets.'}
          </p>

          <form
            onSubmit={handleSubmit}
            className="mt-8 space-y-4"
          >
            {isSignup && (
              <div>
                <label
                  htmlFor="full-name"
                  className="mb-2 block text-[12px] font-medium text-[#526358]"
                >
                  Full name
                </label>

                <input
                  id="full-name"
                  type="text"
                  value={fullName}
                  onChange={(event) =>
                    setFullName(event.target.value)
                  }
                  placeholder="Your name"
                  required
                  className="w-full rounded-2xl border border-[#d6e0d1] bg-white px-4 py-3.5 text-[14px] text-[#17301c] outline-none transition placeholder:text-[#9aa79d] focus:border-[#6f9276] focus:ring-2 focus:ring-[#dfe9db]"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-[12px] font-medium text-[#526358]"
              >
                Email
              </label>

              <input
                id="email"
                type="email"
                value={email}
                onChange={(event) =>
                  setEmail(event.target.value)
                }
                placeholder="you@example.com"
                required
                className="w-full rounded-2xl border border-[#d6e0d1] bg-white px-4 py-3.5 text-[14px] text-[#17301c] outline-none transition placeholder:text-[#9aa79d] focus:border-[#6f9276] focus:ring-2 focus:ring-[#dfe9db]"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-[12px] font-medium text-[#526358]"
              >
                Password
              </label>

              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  placeholder="••••••••"
                  required
                  minLength={6}
                  className="w-full rounded-2xl border border-[#d6e0d1] bg-white px-4 py-3.5 pr-12 text-[14px] text-[#17301c] outline-none transition placeholder:text-[#9aa79d] focus:border-[#6f9276] focus:ring-2 focus:ring-[#dfe9db]"
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowPassword((value) => !value)
                  }
                  aria-label={
                    showPassword
                      ? 'Hide password'
                      : 'Show password'
                  }
                  className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[#718076] hover:bg-[#eef3e9] hover:text-[#17301c]"
                >
                  {showPassword ? (
                    <EyeOff size={17} />
                  ) : (
                    <Eye size={17} />
                  )}
                </button>
              </div>
            </div>

            {message && (
              <div className="rounded-2xl border border-[#d6e0d1] bg-[#eef4ea] px-4 py-3 text-[13px] leading-5 text-[#49634e]">
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="group flex w-full items-center justify-center gap-2 rounded-full bg-[#17301c] px-6 py-4 text-[14px] font-semibold text-[#f5f7f0] transition hover:bg-[#214a29] hover:shadow-[0_10px_25px_rgba(23,48,28,0.16)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span>
                {loading
                  ? 'Please wait...'
                  : isSignup
                    ? 'Create account'
                    : 'Sign in'}
              </span>

              {!loading && (
                <ArrowUpRight
                  size={16}
                  strokeWidth={2}
                  className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                />
              )}
            </button>
          </form>

          <div className="mt-7 flex items-center justify-between border-t border-[#dce4d8] pt-6">
            <button
              type="button"
              onClick={() =>
                onModeChange(
                  isSignup ? 'signin' : 'signup',
                )
              }
              className="text-[13px] font-medium text-[#526358] transition hover:text-[#17301c]"
            >
              {isSignup
                ? 'Already have an account? Sign in'
                : 'New to BioQuery? Create account'}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1.5 text-[12px] font-medium text-[#718076] transition hover:text-[#17301c]"
            >
              <ArrowLeft size={14} />
              Back
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default AuthModal