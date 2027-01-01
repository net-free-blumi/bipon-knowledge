/**
 * מצב האפליקציה: מאזין בזמן אמת לכל הכרטיסיות, התגיות וההגדרות.
 * שינוי של כל עובד מופיע אצל כולם מיד, ללא רענון.
 */
import { themeFromDoc } from '../lib/applyTheme'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { ChangeOp, KNode, LockInfo, PresenceInfo, Proposal, Tag, ThemeSettings, UserPrefs } from '../lib/types'
import { applyChange, defaultPrefs, defaultTheme, savePrefs } from '../lib/data'
import { SearchEngine } from '../lib/search'
import { rootOf as rootOfTree, type NodeMap } from '../lib/tree'
import { startPresence, watchConnected, watchLocks, watchPresence, watchServerOffset } from '../lib/realtime'
import { demoNodes, demoTags, isDemo } from '../lib/demo'
import { useAuth } from './auth'

export interface Toast { id: number; text: string; kind: 'ok' | 'err' | 'info' }
export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

interface Store {
  ready: boolean
  nodes: NodeMap
  tags: Map<string, Tag>
  theme: ThemeSettings
  prefs: UserPrefs
  /** האם להציג אנימציות (בחירה אישית, ואם אין – לפי המכשיר) */
  motion: boolean
  setPrefs: (p: Partial<UserPrefs>) => void
  editMode: boolean
  setEditMode: (v: boolean) => void
  dark: boolean
  locks: Record<string, LockInfo>
  pending: Proposal[] // למנהל: כל הממתינות. לעובד: ההצעות שלו
  myUpdates: Proposal[] // לעובד: הצעות שנבדקו ולא נצפו
  search: SearchEngine
  searchVersion: number
  toast: (text: string, kind?: Toast['kind']) => void
  /** שליחת שינוי (חי למנהל / הצעה לעובד) עם חיווי שמירה */
  change: (ops: ChangeOp[], summary: string, kind: string) => Promise<'live' | 'proposed' | 'error'>
  rootOf: (id: string) => string | null
}

const Ctx = createContext<Store>(null as never)
export const useStore = () => useContext(Ctx)

/** מה שמשתנה כל הזמן (נוכחות, חיבור, חיווי שמירה, הודעות). נפרד מהשאר, כדי שעדכון כזה לא יצייר מחדש את כל הדף */
interface Live {
  presence: Record<string, PresenceInfo>
  connected: boolean
  /** יש שינויים מקומיים שעוד לא אושרו בשרת */
  pendingSync: boolean
  saveState: SaveState
  toasts: Toast[]
}
const LiveCtx = createContext<Live>(null as never)
export const useLive = () => useContext(LiveCtx)

export function StoreProvider({ children }: { children: ReactNode }) {
  const { actor, isAdmin } = useAuth()
  const [nodes, setNodes] = useState<NodeMap>(() => new Map(isDemo ? demoNodes.map((n) => [n.id, n]) : []))
  const [ready, setReady] = useState(isDemo)
  const [tags, setTags] = useState<Map<string, Tag>>(() => new Map(isDemo ? demoTags.map((t) => [t.id, t]) : []))
  const [theme, setTheme] = useState<ThemeSettings>(defaultTheme)
  const [prefs, setPrefsState] = useState<UserPrefs>(defaultPrefs)
  const [editMode, setEditMode] = useState(false)
  const [locks, setLocks] = useState<Record<string, LockInfo>>({})
  const [presence, setPresence] = useState<Record<string, PresenceInfo>>({})
  const [connected, setConnected] = useState(true)
  const [pendingSync, setPendingSync] = useState(false)
  const [pending, setPending] = useState<Proposal[]>([])
  const [myUpdates, setMyUpdates] = useState<Proposal[]>([])
  const [toasts, setToasts] = useState<Toast[]>([])
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [searchVersion, setSearchVersion] = useState(0)
  const searchRef = useRef(new SearchEngine())
  const toastId = useRef(0)

  const toast = useCallback((text: string, kind: Toast['kind'] = 'ok') => {
    const id = ++toastId.current
    setToasts((t) => [...t, { id, text, kind }])
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2600)
  }, [])

  // כרטיסיות
  useEffect(() => isDemo ? undefined : onSnapshot(collection(db, 'nodes'), { includeMetadataChanges: true }, (s) => {
    setPendingSync(s.metadata.hasPendingWrites)
    const changes = s.docChanges()
    if (changes.length) setNodes((prev) => {
      const m = new Map(prev)
      for (const ch of changes) {
        if (ch.type === 'removed') m.delete(ch.doc.id)
        else m.set(ch.doc.id, { ...(ch.doc.data() as KNode), id: ch.doc.id })
      }
      return m
    })
    setReady(true)
  }, (e) => { console.error(e); setReady(true) }), [])

  // אזור נעול – רק למנהלים (לעובדים השרת חוסם, ולכן לא מאזינים בכלל)
  useEffect(() => {
    if (!isAdmin) return
    return onSnapshot(collection(db, 'privateNodes'), (s) => {
      const changes = s.docChanges()
      if (changes.length) setNodes((prev) => {
        const m = new Map(prev)
        for (const ch of changes) {
          if (ch.type === 'removed') m.delete(ch.doc.id)
          else m.set(ch.doc.id, { ...(ch.doc.data() as KNode), id: ch.doc.id, private: true })
        }
        return m
      })
    }, (e) => console.warn('privateNodes', e.code))
  }, [isAdmin])

  useEffect(() => isDemo ? undefined : onSnapshot(collection(db, 'tags'), (s) => {
    setTags(new Map(s.docs.map((d) => [d.id, { ...(d.data() as Tag), id: d.id }])))
  }), [])

  useEffect(() => isDemo ? undefined : onSnapshot(doc(db, 'settings', 'theme'), (s) => {
    const d = themeFromDoc(s.data())
    if (!d.synonyms) delete d.synonyms
    setTheme({ ...defaultTheme, ...d })
  }), [])

  useEffect(() => {
    if (!actor || isDemo) return
    return onSnapshot(doc(db, 'userPrefs', actor.uid), (s) => setPrefsState({ ...defaultPrefs, ...(s.data() as Partial<UserPrefs>) }))
  }, [actor])

  // הצעות שינוי
  useEffect(() => {
    if (!actor || isDemo) return
    const q = isAdmin
      ? query(collection(db, 'proposals'), where('status', '==', 'pending'))
      : query(collection(db, 'proposals'), where('authorUid', '==', actor.uid))
    return onSnapshot(q, (s) => {
      const all = s.docs.map((d) => ({ ...(d.data() as Proposal), id: d.id })).sort((a, b) => b.createdAt - a.createdAt)
      setPending(all.filter((p) => p.status === 'pending'))
      setMyUpdates(isAdmin ? [] : all.filter((p) => (p.status === 'approved' || p.status === 'rejected') && !p.authorSeen))
    }, (e) => console.error(e))
  }, [actor, isAdmin])

  // זמן אמת: נעילות, נוכחות, חיבור
  useEffect(() => {
    if (!actor || isDemo) return
    const offs = [
      watchServerOffset(),
      watchLocks(setLocks),
      watchPresence(setPresence),
      watchConnected(setConnected),
      startPresence({ uid: actor.uid, name: actor.name, email: actor.email, photo: actor.photo }),
    ]
    return () => offs.forEach((f) => f())
  }, [actor])

  // בניית אינדקס חיפוש. בזמן פנוי, כדי שלא תתקע את האנימציות של פתיחת הדף
  useEffect(() => {
    const build = () => {
      searchRef.current.rebuild(nodes, theme.synonyms)
      setSearchVersion((v) => v + 1)
    }
    let idle = 0
    const t = window.setTimeout(() => { if (window.requestIdleCallback) idle = window.requestIdleCallback(build, { timeout: 1500 }); else build() }, 300)
    return () => { window.clearTimeout(t); if (idle) window.cancelIdleCallback(idle) }
  }, [nodes, theme.synonyms])

  const setPrefs = useCallback((p: Partial<UserPrefs>) => {
    setPrefsState((cur) => ({ ...cur, ...p }))
    if (actor) void savePrefs(actor.uid, p).catch(() => toast('שמירת ההעדפה נכשלה', 'err'))
  }, [actor, toast])

  const rootOf = useCallback((id: string) => rootOfTree(nodes, id), [nodes])

  const change = useCallback(async (ops: ChangeOp[], summary: string, kind: string) => {
    if (!actor) return 'error' as const
    setSaveState('saving')
    // השמירה נשלחת ישירות לשרת (REST) – מחכים לתשובה אמיתית: נשמר או שגיאה ברורה
    const r = await applyChange(ops, actor, summary, kind, rootOf).then(
      (res) => {
        setSaveState('saved')
        window.setTimeout(() => setSaveState('idle'), 2000)
        return res
      },
      (e) => {
        console.error(e)
        setSaveState('error')
        const code = (e as { code?: string }).code
        toast(code === 'resource_exhausted' ? 'המכסה היומית החינמית של השרת נגמרה – השמירה תחזור לעבוד מחר ב-10:00 בבוקר' : code === 'too-large' ? 'יש יותר מדי תמונות בשליחה אחת. שלחו חלק מהתמונות, ואחרי האישור הוסיפו את השאר' : code === 'permission-denied' ? 'השמירה נחסמה – אין הרשאה' : `השמירה נכשלה – בדקו חיבור ונסו שוב (${code ?? 'שגיאה'})`, 'err')
        return 'error' as const
      },
    )
    if (r === 'error') return r
    toast(r === 'live' ? 'נשמר ✓' : 'ההצעה נשלחה לאישור המנהל ✓', r === 'live' ? 'ok' : 'info')
    return r
  }, [actor, rootOf, toast])

  const systemDark = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
  const dark = prefs.dark ?? systemDark
  const motion = prefs.motion ?? !window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const value = useMemo<Store>(() => ({
    ready, nodes, tags, theme, prefs, setPrefs, editMode, setEditMode, dark, motion, locks,
    pending, myUpdates, search: searchRef.current, searchVersion, toast, change, rootOf,
  }), [ready, nodes, tags, theme, prefs, setPrefs, editMode, dark, motion, locks, pending, myUpdates, searchVersion, toast, change, rootOf])
  const live = useMemo<Live>(() => ({ presence, connected, pendingSync, saveState, toasts }), [presence, connected, pendingSync, saveState, toasts])

  return <Ctx.Provider value={value}><LiveCtx.Provider value={live}>{children}</LiveCtx.Provider></Ctx.Provider>
}
