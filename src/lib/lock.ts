/**
 * כניסה עם טביעת אצבע באפליקציית האנדרואיד. הנעילה עצמה ומסך הנעילה נמצאים באפליקציה (AppLock.java);
 * כאן רק מציעים, מפעילים ומכבים. בדפדפן, ובגרסאות אפליקציה ישנות שלא מכירות את זה, המצב נשאר null ולא מוצג כלום.
 */
import { useSyncExternalStore } from 'react'
import { callNative, isNative } from './native'

interface LockState {
  on: boolean
  /** מוגדרת בטלפון נעילת מסך, ולכן אפשר להפעיל */
  secure: boolean
  /** במסך הנעילה ביקשו להיכנס עם Google במקום */
  signOut: boolean
}

let state: LockState | null = null
const subs = new Set<() => void>()
const set = (s: LockState) => { state = s; subs.forEach((f) => f()); return s }

export const useLock = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => state)

export const readLock = () => (isNative ? callNative<LockState>('lockState').then(set).catch(() => null) : Promise.resolve(null))

/** הפעלה פותחת את חלון טביעת האצבע של הטלפון. זורק 'no-phone-lock' או 'cancelled' */
export const setLock = (on: boolean) => callNative<LockState>('setLock', { on }).then(set)

const ASKED_KEY = 'kb-lock-asked'
/** מציעים פעם אחת אחרי כל כניסה עם Google */
export const lockAsked = () => localStorage.getItem(ASKED_KEY) === '1'
export const markLockAsked = () => localStorage.setItem(ASKED_KEY, '1')
export const forgetLockAsked = () => localStorage.removeItem(ASKED_KEY)

const SIGN_OUT_EVENT = 'bipon-sign-out'
/** בקשת התנתקות ממסך הנעילה, גם אם הגיעה לפני שהאתר סיים לעלות */
export function onLockSignOut(run: () => void) {
  if (!isNative) return () => undefined
  window.addEventListener(SIGN_OUT_EVENT, run)
  void readLock().then((s) => { if (s?.signOut) run() })
  return () => window.removeEventListener(SIGN_OUT_EVENT, run)
}
