import { useEffect, useState, type FormEvent } from 'react'
import { t } from './text'

type Action = 'signUp' | 'signIn' | 'verify' | 'signOut'

export function Account({ close, dirty, onSignedIn }: {
  close: () => void
  dirty: boolean
  onSignedIn?: () => void
}) {
  const [action, setAction] = useState<Action>('signIn')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')

  async function session() {
    const { auth } = await import('./auth')
    const { data, error } = await auth.getSession()
    if (error) throw error
    setEmail(data?.user.email ?? '')
    setAction(data ? 'signOut' : 'signIn')
    return !!data
  }

  useEffect(() => {
    session()
      .catch(() => setError(t.accountFailed))
      .finally(() => setBusy(false))
  }, [])

  async function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    if (busy) return
    const form = ev.currentTarget
    const fields = new FormData(form)
    const password = String(fields.get('password') ?? '')
    setBusy(true)
    setError('')
    try {
      const { auth } = await import('./auth')
      const result =
        action === 'signUp'
          ? await auth.signUp.email({ name: String(fields.get('name')).trim(), email, password })
          : action === 'signIn'
            ? await auth.signIn.email({ email, password })
            : action === 'verify'
              ? await auth.emailOtp.verifyEmail({ email, otp: String(fields.get('code')).trim() })
              : await auth.signOut()
      if (result.error) {
        if (result.error.code === 'EMAIL_NOT_VERIFIED') {
          const sent = await auth.emailOtp.sendVerificationOtp({ email, type: 'email-verification' })
          if (!sent.error) {
            setAction('verify')
            return
          }
        }
        throw result.error
      }
      form.reset()
      if (action === 'signUp' && result.data && 'token' in result.data && !result.data.token) {
        setAction('verify')
        return
      }
      const signedIn = await session()
      if (signedIn && action !== 'signOut') onSignedIn?.()
      if (signedIn === (action === 'signOut') && action !== 'verify') setError(t.accountFailed)
    } catch {
      setError(
        action === 'signUp'
          ? t.signUpFailed
          : action === 'signIn'
            ? t.signInFailed
            : action === 'verify'
              ? t.codeFailed
              : t.signOutFailed,
      )
    } finally {
      setBusy(false)
    }
  }

  const credentials = action === 'signIn' || action === 'signUp'
  async function google() {
    setBusy(true)
    setError('')
    try {
      const { auth } = await import('./auth')
      const result = await auth.signIn.social({
        provider: 'google',
        callbackURL: window.location.origin,
      })
      if (result.error) throw result.error
    } catch {
      setError(t.accountFailed)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} aria-busy={busy}>
      <h2 id="heading">{t.account}</h2>
      {credentials && (import.meta.env.DEV || import.meta.env.VITE_GOOGLE_SIGN_IN === 'true') && (
        <button type="button" disabled={busy || dirty} onClick={google}>
          {t.google}
        </button>
      )}
      {credentials ? (
        <>
          {action === 'signUp' && (
            <label>
              {t.accountName}
              <input name="name" autoComplete="name" required pattern=".*\S.*" disabled={busy} />
            </label>
          )}
          <label>
            {t.email}
            <input
              type="email"
              name="email"
              value={email}
              onChange={(ev) => setEmail(ev.target.value)}
              autoComplete="username"
              required
              disabled={busy}
            />
          </label>
          <label>
            {t.password}
            <input
              type="password"
              name="password"
              autoComplete={action === 'signUp' ? 'new-password' : 'current-password'}
              minLength={8}
              required
              disabled={busy}
            />
          </label>
        </>
      ) : (
        <span>{email}</span>
      )}
      {action === 'verify' && (
        <label>
          {t.accountCode}
          <input name="code" autoComplete="one-time-code" inputMode="numeric" required disabled={busy} />
        </label>
      )}
      <small>{t.localPuzzles}</small>
      {busy && <span role="status">{t.accountWait}</span>}
      {error && <span role="alert">{error}</span>}
      {action !== 'signOut' && (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setError('')
            setAction(action === 'signIn' ? 'signUp' : 'signIn')
          }}
        >
          {action === 'signIn' ? t.signUp : t.signIn}
        </button>
      )}
      <footer>
        <button type="button" onClick={close}>
          {t.close}
        </button>
        <button className="primary" disabled={busy}>
          {t[action]}
        </button>
      </footer>
    </form>
  )
}
