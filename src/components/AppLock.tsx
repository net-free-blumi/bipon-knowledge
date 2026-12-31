/** הצעה והגדרה של כניסה עם טביעת אצבע (רק באפליקציה, ראו lib/lock.ts) */
import { useEffect } from 'react'
import { Fingerprint } from 'lucide-react'
import { lockAsked, markLockAsked, readLock, setLock, useLock } from '../lib/lock'
import { useStore } from '../state/store'
import { askConfirm, showAlert } from './Dialogs'

function useToggleLock() {
  const { toast } = useStore()
  return async (on: boolean) => {
    try {
      await setLock(on)
      toast(on ? 'מעכשיו נכנסים עם טביעת אצבע' : 'הכניסה עם טביעת אצבע כבויה')
    } catch (e) {
      const code = (e as Error).message
      if (code === 'no-phone-lock') await showAlert('קודם מגדירים טביעת אצבע בטלפון', 'פתחו את הגדרות הטלפון, היכנסו ל"אבטחה" והוסיפו טביעת אצבע. אחר כך חזרו לכאן ונסו שוב.')
      else if (code !== 'cancelled') toast('לא הצלחנו להפעיל. נסו שוב.', 'err')
    }
  }
}

/** פעם אחת אחרי הכניסה עם Google. אפשר לשנות אחר כך בתפריט המשתמש */
export function LockOffer() {
  const toggle = useToggleLock()
  useEffect(() => {
    void readLock().then(async (s) => {
      if (!s || s.on || !s.secure || lockAsked()) return
      markLockAsked()
      const yes = await askConfirm('להיכנס בפעם הבאה עם טביעת אצבע?', {
        message: 'במקום להישאר פתוחה, האפליקציה תבקש טביעת אצבע או את קוד הנעילה של הטלפון.\nאפשר לשנות את זה תמיד בתפריט המשתמש.',
        okText: 'כן, להפעיל', cancelText: 'לא עכשיו',
      })
      if (yes) await toggle(true)
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

export function LockMenuItem() {
  const lock = useLock()
  const toggle = useToggleLock()
  if (!lock) return null
  return (
    <button onClick={() => void toggle(!lock.on)} aria-pressed={lock.on} className="w-full flex items-center gap-2 px-3 py-2.5 hover:bg-black/5 dark:hover:bg-white/10">
      <Fingerprint size={17} />{lock.on ? 'כיבוי הכניסה עם טביעת אצבע' : 'הפעלת כניסה עם טביעת אצבע'}
    </button>
  )
}
