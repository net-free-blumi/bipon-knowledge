import { useEffect, useState } from 'react'
/** מסכי כניסה: התחברות, ממתין לאישור, חסום, חסר הגדרות */
import { useAuth } from '../state/auth'
import { Aurora, Credit, Loader } from '../components/Fx'
import { isNative } from '../lib/native'
import { setDemo } from '../lib/demo'
import { APP_NAME, ADMIN_EMAIL } from '../lib/config'

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="isolate min-h-dvh flex items-center justify-center p-4 pb-14 bg-gradient-to-br from-slate-900 via-indigo-900 to-indigo-700">
      <Aurora />
      <Credit />
      <div className="pop-in bg-white text-slate-900 rounded-3xl shadow-2xl p-8 w-full max-w-sm text-center space-y-5">
        <img src="/icons/icon-192.png" alt="" width={96} height={96} className="mx-auto w-24 h-24" />
        <h1 className="text-2xl font-bold">{APP_NAME} ביפון</h1>
        {children}
      </div>
    </div>
  )
}

const GoogleIcon = () => (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
)

export function Login() {
  const { signIn, error } = useAuth()
  return (
    <Shell>
      <p className="text-slate-600">מערכת הידע הפנימית של המעבדה. הכניסה לעובדים מורשים בלבד.</p>
      <button onClick={() => void signIn()} className="w-full flex items-center justify-center gap-3 border border-slate-300 rounded-xl py-3 font-medium hover:bg-slate-50">
        <GoogleIcon /> כניסה עם Google
      </button>
      {error && <p className="text-danger text-sm">{error}</p>}
      {!isNative && <button onClick={() => void signIn('redirect')} className="text-sm text-slate-500 underline hover:text-slate-700">לא מצליחים להיכנס? כניסה בדרך אחרת</button>}
      {isNative && <button onClick={() => setDemo(true)} dir="ltr" className="text-xs text-slate-500 underline">App review: open demo</button>}
    </Shell>
  )
}

export function Denied({ blocked }: { blocked?: boolean }) {
  const { user, logout } = useAuth()
  return (
    <Shell>
      <p className="text-slate-700">{blocked ? 'הגישה שלך נחסמה.' : 'החשבון הזה עדיין לא אושר לכניסה.'}</p>
      <p className="text-sm text-slate-500" dir="ltr">{user?.email}</p>
      <p className="text-sm text-slate-500">{blocked ? 'לפרטים פנו למנהל.' : 'בקשו מהמנהל להוסיף את הכתובת הזו לרשימת העובדים, ואז רעננו את הדף.'}</p>
      <button onClick={() => void logout()} className="btn btn-soft w-full">התנתקות והחלפת חשבון</button>
    </Shell>
  )
}

export function NotConfigured() {
  return (
    <Shell>
      <p className="text-slate-700">האתר עדיין לא מחובר ל-Firebase.</p>
      <p className="text-sm text-slate-500">יש להגדיר את משתני הסביבה VITE_FIREBASE_* (ראו docs/SETUP.md). מנהל: <span dir="ltr">{ADMIN_EMAIL}</span></p>
    </Shell>
  )
}

export function Loading({ full = true }: { full?: boolean }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => { const t = window.setTimeout(() => setSlow(true), 6000); return () => window.clearTimeout(t) }, [])
  return (
    <div className={`${full ? 'min-h-dvh' : 'py-16'} flex flex-col items-center justify-center gap-4 p-6 text-center`}>
      <Loader />
      {slow && (
        <div className="text-sm space-y-2 max-w-xs">
          <p className="opacity-80">החיבור לשרת איטי כרגע.</p>
          <div className="flex gap-2 justify-center">
            <button className="btn btn-primary" onClick={() => location.reload()}>רענון</button>
            <a className="btn btn-soft" href="/diag">בדיקת חיבור</a>
          </div>
        </div>
      )}
    </div>
  )
}
