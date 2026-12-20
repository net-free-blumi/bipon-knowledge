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

/** לוח העתקה לפריט בודד (בלוק) – כדי להדביק אותו בעורך של כל כרטיסייה אחרת */
const BKEY = 'kb-clip-block'
export interface BlockClip { block: import('./types').Block; private: boolean; from: string }
let bcache: { raw: string | null; val: BlockClip | null } = { raw: null, val: null }
export function getBlockClip(): BlockClip | null {
  const raw = localStorage.getItem(BKEY)
  if (raw !== bcache.raw) {
    let val: BlockClip | null = null
    try { val = raw ? JSON.parse(raw) : null } catch { val = null }
    bcache = { raw, val }
  }
  return bcache.val
}
export function setBlockClip(c: BlockClip | null) {
  if (c) localStorage.setItem(BKEY, JSON.stringify(c))
  else localStorage.removeItem(BKEY)
  subs.forEach((f) => f())
}
export const useBlockClip = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, getBlockClip)
