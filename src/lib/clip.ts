/** "לוח העתקה" פנימי לכרטיסיות: שומר איזו כרטיסייה הועתקה, כדי להדביק אותה בקטגוריה אחרת */
import { useSyncExternalStore } from 'react'

const KEY = 'kb-clip'
const subs = new Set<() => void>()
export const getClip = () => localStorage.getItem(KEY)
export function setClip(id: string | null) {
  if (id) localStorage.setItem(KEY, id)
  else localStorage.removeItem(KEY)
  subs.forEach((f) => f())
}
export const useClip = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, getClip)
