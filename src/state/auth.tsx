/**
 * התחברות Google + בדיקת הרשאה.
 * המשתמש נחשב מורשה רק אם קיים מסמך users/{email} בסטטוס active (או שהוא המנהל).
 * המסמך מנוטר בזמן אמת – הסרה/חסימה מנתקת את המשתמש מיד.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getRedirectResult, GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth'
import { doc, onSnapshot } from '../lib/fs'
import { auth, db, googleProvider } from '../lib/firebase'
import { isAdminEmail } from '../lib/config'
import { callNative, isNative } from '../lib/native'
import { forgetLockAsked, onLockSignOut } from '../lib/lock'
import { demoActor, isDemo, setDemo } from '../lib/demo'
import type { AppUser } from '../lib/types'
import { emailKey } from '../lib/util'
import { setUserName, touchSelf, upsertUser, type Actor } from '../lib/data'

type Status = 'loading' | 'signedOut' | 'checking' | 'allowed' | 'denied' | 'blocked'

interface AuthCtx {
  status: Status
  user: User | null
  appUser: AppUser | null
  actor: Actor | null
  isAdmin: boolean
  isMainAdmin: boolean
  isViewer: boolean
  /** שם התצוגה של משתמש לפי המייל (מה שהמנהל קבע), אחרת המייל */
  nameOf: (email?: string | null) => string
  signIn: (mode?: 'redirect') => Promise<void>
  logout: () => Promise<void>
  error: string
}

const Ctx = createContext<AuthCtx>(null as never)
export const useAuth = () => useContext(Ctx)

const REDIRECT_KEY = 'kb-redirect-at'
const POPUP_KEY = 'kb-use-popup'
const USE_REDIRECT_KEY = 'kb-use-redirect'
const OK_KEY = 'kb-approved-email'

const demoAuth: AuthCtx = {
  status: 'allowed', user: null, appUser: null, actor: demoActor, isAdmin: true, isMainAdmin: true, isViewer: false,
  nameOf: (email) => email ?? '', signIn: async () => undefined, logout: async () => setDemo(false), error: '',
}

export function AuthProvider({ children }: { children: ReactNode }) {
  return isDemo ? <DemoAuth>{children}</DemoAuth> : <RealAuth>{children}</RealAuth>
}

function DemoAuth({ children }: { children: ReactNode }) {
  const [names, setNames] = useState<Record<string, string>>({})
  useEffect(() => onSnapshot(doc(db, 'settings', 'people'), (s) => setNames((s.data()?.names as Record<string, string>) ?? {})), [])
  const value = useMemo<AuthCtx>(() => ({ ...demoAuth, nameOf: (email) => (email && names[email]) || email || '' }), [names])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

function RealAuth({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [appUser, setAppUser] = useState<AppUser | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState('')
  const touchedRef = useRef<string | null>(null)

  useEffect(() => onAuthStateChanged(auth, (u) => {
    setUser(u)
    if (!u?.email) { setStatus('signedOut'); return }
    // פתיחה מהירה: מנהל, או עובד שכבר אושר במכשיר הזה – נכנסים מיד בלי לחכות לשרת.
    // (האבטחה האמיתית נאכפת בשרת בכל מקרה; אם ההרשאה בוטלה – המסך יתעדכן כשהשרת יענה)
    const fast = isAdminEmail(u.email) && u.emailVerified
    const known = localStorage.getItem(OK_KEY) === emailKey(u.email)
    setStatus(fast || known ? 'allowed' : 'checking')
  }), [])

  const isMainAdmin = !!user?.email && isAdminEmail(user.email) && user.emailVerified
  // מנהל נוסף שהוגדר במסך המשתמשים (נאכף גם בחוקי האבטחה)
  const isAdmin = isMainAdmin || (appUser?.role === 'admin' && appUser.status === 'active')
  const isViewer = !isAdmin && appUser?.role === 'viewer'
  // שמות תצוגה שהמנהל קבע (settings/people) – מוצגים בכל מקום במקום המייל
  const [people, setPeople] = useState<Record<string, string>>({})
  useEffect(() => {
    if (status !== 'allowed') return
    return onSnapshot(doc(db, 'settings', 'people'), (s) => { setPeople(((s.data()?.names) as Record<string, string>) ?? {}); setPeopleLoaded(true) }, () => undefined)
  }, [status])
  // מנהל שעוד לא קיבל שם – שומרים פעם אחת את השם מחשבון הגוגל שלו (לא בתוך ה-snapshot, ורק פעם אחת)
  const namedRef = useRef(false)
  const [peopleLoaded, setPeopleLoaded] = useState(false)
  useEffect(() => {
    if (!peopleLoaded || !isAdmin || !user?.email || !user.displayName || namedRef.current) return
    namedRef.current = true
    if (!people[emailKey(user.email)]) void setUserName(user.email, user.displayName).catch(() => undefined)
  }, [peopleLoaded, isAdmin, user, people])

  useEffect(() => {
    if (!user?.email) return
    const email = emailKey(user.email)
    // המנהל הראשי – מוודאים שיש לו רשומה (נוצרת אוטומטית בכניסה הראשונה)
    if (isMainAdmin) void upsertUser(email, user.displayName || 'מנהל').catch(() => undefined)
    return onSnapshot(
      doc(db, 'users', email),
      (s) => {
        const d = s.data() as AppUser | undefined
        setAppUser(d ?? null)
        // תשובה מהמטמון המקומי שאומרת "אין רשומה" – לא מסיקים ממנה כלום, מחכים לשרת
        if (!d && !isMainAdmin && s.metadata.fromCache) return
        if (isMainAdmin) setStatus('allowed')
        else if (!d) { localStorage.removeItem(OK_KEY); setStatus('denied') }
        else if (d.status === 'blocked') { localStorage.removeItem(OK_KEY); setStatus('blocked') }
        else { localStorage.setItem(OK_KEY, email); setStatus('allowed') }
        // פעם אחת בלבד לכל כניסה! (בעבר זה רץ בכל שינוי במסמך – והעדכון עצמו גרם לשינוי נוסף → לולאה אינסופית שכילתה את מכסת הכתיבה)
        if (d && d.status === 'active' && touchedRef.current !== email) {
          touchedRef.current = email
          void touchSelf(email, { photo: user.photoURL || '', uid: user.uid })
        }
      },
      () => { if (isMainAdmin) setStatus('allowed'); else { localStorage.removeItem(OK_KEY); setStatus('denied') } },
    )
  }, [user, isMainAdmin])

  const actor = useMemo<Actor | null>(() => user?.email
    ? { uid: user.uid, email: emailKey(user.email), name: people[emailKey(user.email)] || user.displayName || user.email, photo: user.photoURL || '', isAdmin }
    : null, [user, isAdmin, people])
  const nameOf = useMemo(() => (email?: string | null) => {
    if (!email) return ''
    const k = emailKey(email)
    if (people[k]) return people[k]
    if (user?.email && emailKey(user.email) === k && user.displayName) return user.displayName
    return k
  }, [people, user])

  // אחרי חזרה מגוגל (התחברות בהפניה) – אם הייתה תקלה, מציגים אותה במקום להיתקע בשקט
  useEffect(() => {
    if (isNative) return // באפליקציה אין הפניות לדפדפן
    getRedirectResult(auth).then((r) => {
      // חזרנו מגוגל אבל לא התקבל משתמש – ההפניה "נבלעה" (קורה בחלק מהדפדפנים/טלפונים).
      // בפעם הבאה מנסים בחלון קופץ במקום הפניה, ומסבירים מה לעשות.
      const at = Number(localStorage.getItem(REDIRECT_KEY) || 0)
      localStorage.removeItem(REDIRECT_KEY)
      if (!r && at && Date.now() - at < 5 * 60_000) {
        setTimeout(() => {
          if (auth.currentUser) return
          localStorage.setItem(POPUP_KEY, '1')
          localStorage.removeItem(USE_REDIRECT_KEY)
          const wrongHost = location.host !== 'bipon-1.vercel.app' && !location.host.startsWith('127.') && !location.host.startsWith('localhost')
          setError(wrongHost
            ? 'ההתחברות לא הושלמה. פתחו את האתר בכתובת bipon-1.vercel.app ונסו שוב.'
            : 'ההתחברות לא הושלמה. לחצו שוב על "כניסה עם Google" – הפעם זה ייפתח בחלון. אם גם זה לא עובד: פתחו את האתר ישירות בדפדפן Chrome (לא מתוך וואטסאפ או אפליקציה אחרת).')
        }, 1500)
      }
    }).catch((e) => {
      localStorage.removeItem(REDIRECT_KEY)
      const code = (e as { code?: string }).code
      console.error(e)
      setError(`ההתחברות נכשלה. נסו שוב. (קוד: ${code ?? 'לא ידוע'})`)
    })
  }, [])

  const signIn = async (mode?: 'redirect') => {
    setError('')
    if (isNative) {
      // באפליקציה: חלון בחירת החשבון של Google במכשיר עצמו, בלי דפדפן
      try {
        const { idToken } = await callNative<{ idToken: string }>('signIn')
        await signInWithCredential(auth, GoogleAuthProvider.credential(idToken))
      } catch (e) {
        const code = (e as { code?: string }).code || (e as Error).message
        if (code === 'cancelled') return
        console.error(e)
        setError(/28444|developer console|reauth/i.test(code) ? 'הכניסה באפליקציה עוד לא הופעלה ב-Firebase. פנו למנהל.'
          : /NoCredential|no credential/i.test(code) ? 'לא נמצא חשבון Google במכשיר. הוסיפו חשבון בהגדרות הטלפון ונסו שוב.'
            : `ההתחברות נכשלה. בדקו את החיבור לאינטרנט ונסו שוב. (${code})`)
      }
      return
    }
    try {
      // בטלפון: התחברות בהפניה (כל הדף עובר לגוגל וחוזר) – אמין יותר מחלון קופץ
      if (mode === 'redirect' || localStorage.getItem(USE_REDIRECT_KEY) || (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) && !localStorage.getItem(POPUP_KEY))) {
        localStorage.setItem(REDIRECT_KEY, String(Date.now()))
        await signInWithRedirect(auth, googleProvider)
        return
      }
      await signInWithPopup(auth, googleProvider)
    } catch (e) {
      const code = (e as { code?: string }).code
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment' || code === 'auth/internal-error' || code === 'auth/web-storage-unsupported') {
        // בטלפונים החלון הקופץ נכשל לפעמים – עוברים להתחברות בהפניה (כל הדף עובר לגוגל וחוזר)
        localStorage.removeItem(POPUP_KEY)
        localStorage.setItem(REDIRECT_KEY, String(Date.now()))
        await signInWithRedirect(auth, googleProvider)
      } else if (code === 'auth/popup-closed-by-user') {
        // החלון נסגר בלי שהכניסה הושלמה (קורה כשסינון/תוסף/הגדרות דפדפן חוסמים את התקשורת עם החלון)
        // במכשיר הזה החלון לא עובד – מעכשיו נכנסים כאן תמיד בדרך השנייה
        localStorage.setItem(USE_REDIRECT_KEY, '1')
        setError('חלון הכניסה נסגר לפני שהכניסה הושלמה. לחצו שוב על "כניסה עם Google" – הפעם זה יעבוד בדרך אחרת.')
      } else if (code !== 'auth/cancelled-popup-request') {
        console.error(e)
        const hints: Record<string, string> = {
          'auth/unauthorized-domain': 'הדומיין לא מאושר ב-Firebase (Authentication > Settings > Authorized domains).',
          'auth/operation-not-allowed': 'התחברות Google לא מופעלת ב-Firebase (Authentication > Sign-in method > Google > Enable).',
          'auth/configuration-not-found': 'התחברות Google לא הוגדרה ב-Firebase (Authentication > Get started > Google).',
          'auth/invalid-api-key': 'מפתח ה-API ב-Vercel שגוי.',
          'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'מפתח ה-API ב-Vercel שגוי.',
          'auth/network-request-failed': 'בעיית רשת. בדקו חיבור ונסו שוב.',
          'auth/internal-error': 'תקלה זמנית. נסו שוב, או פתחו את האתר ב-Chrome רגיל (לא מתוך אפליקציה אחרת).',
        }
        setError(`ההתחברות נכשלה. ${hints[code ?? ''] ?? ''} (קוד: ${code ?? 'לא ידוע'})`)
      }
    }
  }

  const logout = async () => {
    await signOut(auth)
    forgetLockAsked()
    if (isNative) await callNative('signOut').catch(() => undefined)
    setAppUser(null)
  }
  const logoutRef = useRef(logout)
  useEffect(() => onLockSignOut(() => void logoutRef.current()), [])

  return (
    <Ctx.Provider value={{ status, user, appUser, actor, isAdmin, isMainAdmin, isViewer, nameOf, signIn, logout, error }}>
      {children}
    </Ctx.Provider>
  )
}
