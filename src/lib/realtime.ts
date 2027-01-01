/**
 * Realtime Database: נוכחות חיה ונעילות עריכה.
 *
 * נעילה: locks/{nodeId} = { uid, name, email, expiresAt }
 *  – נלקחת בטרנזקציה (רק אם אין נעילה, או שהיא שלי, או שפג תוקפה).
 *  – מתחדשת כל 30 שניות כל עוד העורך פתוח (heartbeat).
 *  – onDisconnect מוחק אותה אוטומטית אם הדפדפן נסגר / החיבור נותק.
 *  – אם כל השאר נכשל, היא פגה אחרי 90 שניות.
 *  – הנעילה היא על כרטיסייה אחת בלבד (הכותרת, העיצוב והבלוקים שלה) – לא על תתי-הכרטיסיות,
 *    כך שעובדים אחרים יכולים לערוך במקביל כרטיסיות אחרות, כולל כרטיסיות-בנות.
 */
import {
  ref, runTransaction, onDisconnect, remove, set, update, onValue, serverTimestamp, type Unsubscribe,
} from 'firebase/database'
import { rtdb } from './firebase'
import { isDemo } from './demo'
import { LOCK_HEARTBEAT_MS, LOCK_TTL_MS } from './config'
import type { LockInfo } from './types'

let serverOffset = 0
export function watchServerOffset(): Unsubscribe {
  return onValue(ref(rtdb, '.info/serverTimeOffset'), (s) => {
    serverOffset = (s.val() as number) || 0
  })
}
export const serverNow = () => Date.now() + serverOffset

export interface LockOwner {
  uid: string
  name: string
  email: string
}

export type LockResult = { ok: true; release: () => Promise<void> } | { ok: false; holder: LockInfo }

export async function acquireLock(nodeId: string, me: LockOwner, force = false): Promise<LockResult> {
  if (isDemo) return { ok: true, release: async () => undefined }
  const lockRef = ref(rtdb, `locks/${nodeId}`)
  // מזהה ייחודי לכל לקיחת נעילה – כך שחרור ישן לעולם לא ימחק נעילה חדשה (גם באותו משתמש/טאב אחר)
  const token = Math.random().toString(36).slice(2) + Date.now().toString(36)
  let holder: LockInfo | null = null
  const res = await runTransaction(lockRef, (cur: (LockInfo & { token?: string }) | null) => {
    if (!force && cur && cur.uid !== me.uid && cur.expiresAt > serverNow()) {
      holder = cur
      return // ביטול – מישהו אחר עורך
    }
    return { uid: me.uid, name: me.name, email: me.email, token, expiresAt: serverNow() + LOCK_TTL_MS }
  })
  if (!res.committed) return { ok: false, holder: holder ?? (res.snapshot.val() as LockInfo) }
  await onDisconnect(lockRef).remove()
  const mine = (cur: { token?: string } | null) => !!cur && cur.token === token
  const timer = window.setInterval(() => {
    void runTransaction(lockRef, (cur: (LockInfo & { token?: string }) | null) => {
      if (!mine(cur)) return // הנעילה כבר לא שלי
      return { ...cur!, expiresAt: serverNow() + LOCK_TTL_MS }
    }).catch(() => undefined)
  }, LOCK_HEARTBEAT_MS)
  let released = false
  return {
    ok: true,
    release: async () => {
      if (released) return
      released = true
      window.clearInterval(timer)
      await runTransaction(lockRef, (cur: (LockInfo & { token?: string }) | null) => (mine(cur) ? null : undefined))
        .catch(() => undefined)
      await onDisconnect(lockRef).cancel().catch(() => undefined)
    },
  }
}

export function watchLocks(cb: (locks: Record<string, LockInfo>) => void): Unsubscribe {
  return onValue(ref(rtdb, 'locks'), (s) => cb((s.val() as Record<string, LockInfo>) || {}))
}

/** שחרור נעילה תקועה (מנהל) */
export async function forceReleaseLock(nodeId: string) {
  if (isDemo) return
  await remove(ref(rtdb, `locks/${nodeId}`))
}

/* ---------------- נוכחות ---------------- */

export function startPresence(me: LockOwner & { photo: string }): () => void {
  const meRef = ref(rtdb, `presence/${me.uid}`)
  const connRef = ref(rtdb, '.info/connected')
  const base = { uid: me.uid, name: me.name, email: me.email, photo: me.photo }
  const unsub = onValue(connRef, (s) => {
    if (s.val() !== true) return
    void onDisconnect(meRef)
      .set({ ...base, online: false, lastActive: serverTimestamp(), where: '', editing: null })
      .then(() => set(meRef, { ...base, online: true, lastActive: serverTimestamp(), where: location.pathname, editing: null }))
  })
  const ping = () => void update(meRef, { lastActive: serverTimestamp(), online: true, where: location.pathname }).catch(() => undefined)
  const timer = window.setInterval(ping, 60_000)
  const onVis = () => document.visibilityState === 'visible' && ping()
  document.addEventListener('visibilitychange', onVis)
  return () => {
    unsub()
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', onVis)
    void set(meRef, { ...base, online: false, lastActive: serverTimestamp(), where: '', editing: null }).catch(() => undefined)
  }
}

export function setPresenceWhere(uidStr: string, where: string, editing: string | null = null) {
  if (isDemo) return
  void update(ref(rtdb, `presence/${uidStr}`), { where, editing, lastActive: serverTimestamp() }).catch(() => undefined)
}

export function watchConnected(cb: (c: boolean) => void): Unsubscribe {
  return onValue(ref(rtdb, '.info/connected'), (s) => cb(s.val() === true))
}

export function watchPresence(cb: (p: Record<string, import('./types').PresenceInfo>) => void): Unsubscribe {
  return onValue(ref(rtdb, 'presence'), (s) => cb(s.val() || {}))
}
