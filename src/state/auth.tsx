/**
 * התחברות Google + בדיקת הרשאה.
 * המשתמש נחשב מורשה רק אם קיים מסמך users/{email} בסטטוס active (או שהוא המנהל).
 * המסמך מנוטר בזמן אמת – הסרה/חסימה מנתקת את המשתמש מיד.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth'
import { doc, onSnapshot } from 'firebase/firestore'
import { auth, db, googleProvider } from '../lib/firebase'
import { ADMIN_EMAIL } from '../lib/config'
import type { AppUser } from '../lib/types'
import { emailKey } from '../lib/util'
import { touchSelf, upsertUser, type Actor } from '../lib/data'

type Status = 'loading' | 'signedOut' | 'checking' | 'allowed' | 'denied' | 'blocked'

interface AuthCtx {
  status: Status
  user: User | null
  appUser: AppUser | null
  actor: Actor | null
  isAdmin: boolean
  signIn: () => Promise<void>
  logout: () => Promise<void>
  error: string
}

const Ctx = createContext<AuthCtx>(null as never)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [appUser, setAppUser] = useState<AppUser | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState('')

  useEffect(() => onAuthStateChanged(auth, (u) => {
    setUser(u)
    setStatus(u ? 'checking' : 'signedOut')
  }), [])

  const isAdmin = !!user?.email && emailKey(user.email) === ADMIN_EMAIL && user.emailVerified

  useEffect(() => {
    if (!user?.email) return
    const email = emailKey(user.email)
    // המנהל הראשי – מוודאים שיש לו רשומה (נוצרת אוטומטית בכניסה הראשונה)
    if (isAdmin) void upsertUser(email, user.displayName || 'מנהל').catch(() => undefined)
    return onSnapshot(
      doc(db, 'users', email),
      (s) => {
        const d = s.data() as AppUser | undefined
        setAppUser(d ?? null)
        if (isAdmin) setStatus('allowed')
        else if (!d) setStatus('denied')
        else if (d.status === 'blocked') setStatus('blocked')
        else setStatus('allowed')
        if (d && d.status === 'active') void touchSelf(email, { name: user.displayName || '', photo: user.photoURL || '', uid: user.uid })
      },
      () => setStatus(isAdmin ? 'allowed' : 'denied'),
    )
  }, [user, isAdmin])

  const actor = useMemo<Actor | null>(() => user?.email
    ? { uid: user.uid, email: emailKey(user.email), name: user.displayName || user.email, photo: user.photoURL || '', isAdmin }
    : null, [user, isAdmin])

  const signIn = async () => {
    setError('')
    try {
      await signInWithPopup(auth, googleProvider)
    } catch (e) {
      const code = (e as { code?: string }).code
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await signInWithRedirect(auth, googleProvider)
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        console.error(e)
        const hints: Record<string, string> = {
          'auth/unauthorized-domain': 'הדומיין לא מאושר ב-Firebase (Authentication > Settings > Authorized domains).',
          'auth/operation-not-allowed': 'התחברות Google לא מופעלת ב-Firebase (Authentication > Sign-in method > Google > Enable).',
          'auth/configuration-not-found': 'התחברות Google לא הוגדרה ב-Firebase (Authentication > Get started > Google).',
          'auth/invalid-api-key': 'מפתח ה-API ב-Vercel שגוי.',
          'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'מפתח ה-API ב-Vercel שגוי.',
          'auth/network-request-failed': 'בעיית רשת. בדקו חיבור ונסו שוב.',
        }
        setError(`ההתחברות נכשלה. ${hints[code ?? ''] ?? ''} (קוד: ${code ?? 'לא ידוע'})`)
      }
    }
  }

  const logout = async () => {
    await signOut(auth)
    setAppUser(null)
  }

  return (
    <Ctx.Provider value={{ status, user, appUser, actor, isAdmin, signIn, logout, error }}>
      {children}
    </Ctx.Provider>
  )
}
