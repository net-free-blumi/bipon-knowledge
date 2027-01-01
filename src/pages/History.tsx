/** היסטוריית שינויים: סינון לפי עובד, תאריך, קטגוריה וסוג פעולה + שחזור גרסה קודמת */
import { isDemo } from '../lib/demo'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { collection, getDocs, limit, orderBy, query, startAfter, type QueryDocumentSnapshot } from 'firebase/firestore'
import { History as HistoryIcon, RotateCcw } from 'lucide-react'
import { Empty, PageTitle } from '../components/ui'
import { db } from '../lib/firebase'
import { useStore } from '../state/store'
import { useAuth } from '../state/auth'
import type { AuditLog, KNode } from '../lib/types'
import { OpDiff } from '../components/Diff'
import { childrenOf } from '../lib/tree'
import { updateNodeOp, createNodeOp } from '../lib/ops'
import { formatTime } from '../lib/util'
import { askConfirm } from '../components/Dialogs'

const PAGE = 100
const ACTIONS: Record<string, string> = { create: 'יצירה', update: 'עריכה', delete: 'מחיקה', restore: 'שחזור' }

export default function History() {
  const { nameOf } = useAuth()
  const whoOf = (l: AuditLog) => (l.proposedBy ? (l.proposedByEmail ? nameOf(l.proposedByEmail) : l.proposedBy) : (l.actorEmail ? nameOf(l.actorEmail) : l.actorName))
  const { nodes, change } = useStore()
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [cursor, setCursor] = useState<QueryDocumentSnapshot | null>(null)
  const [more, setMore] = useState(true)
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [f, setF] = useState({ user: '', from: '', to: '', root: '', action: '', text: '' })

  const load = async (reset = false) => {
    if (isDemo) { setMore(false); return }
    setLoading(true)
    const base = query(collection(db, 'auditLogs'), orderBy('at', 'desc'), limit(PAGE))
    const q = !reset && cursor ? query(collection(db, 'auditLogs'), orderBy('at', 'desc'), startAfter(cursor), limit(PAGE)) : base
    const s = await getDocs(q).catch(() => null)
    setLoading(false)
    if (!s) return
    const items = s.docs.map((d) => ({ ...(d.data() as AuditLog), id: d.id }))
    setLogs((l) => (reset ? items : [...l, ...items]))
    setCursor(s.docs[s.docs.length - 1] ?? null)
    setMore(s.docs.length === PAGE)
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(true) }, [])

  const users = useMemo(() => [...new Set(logs.map((l) => whoOf(l as AuditLog)))], [logs])
  const roots = useMemo(() => childrenOf(nodes, null), [nodes])
  const filtered = logs.filter((l) => {
    const who = whoOf(l as AuditLog)
    if (f.user && who !== f.user) return false
    if (f.from && l.at < new Date(f.from).getTime()) return false
    if (f.to && l.at > new Date(f.to).getTime() + 86400000) return false
    if (f.root && l.rootId !== f.root) return false
    if (f.action && l.action !== f.action) return false
    if (f.text && !`${l.itemTitle} ${(l as AuditLog & { summary?: string }).summary ?? ''}`.includes(f.text)) return false
    return true
  })

  const restore = async (l: AuditLog) => {
    if (l.col !== 'nodes' || !l.before) return
    const snapshot = l.before as unknown as KNode
    const cur = nodes.get(l.itemId)
    if (!(await askConfirm(`לשחזר את "${snapshot.title}"?`, { message: 'הכרטיסייה תחזור למצב שלפני השינוי הזה.', okText: 'כן, לשחזר' }))) return
    const op = cur ? updateNodeOp(cur, { ...snapshot, id: cur.id, rev: cur.rev }) : createNodeOp(snapshot)
    op.action = 'restore'
    await change([op], `שחזור גרסה של "${snapshot.title}"`, 'restore')
  }

  return (
    <div className="space-y-4 max-w-6xl mx-auto">
      <PageTitle icon={<HistoryIcon size={22} />} sub="מי שינה מה ומתי. לחיצה על שורה פותחת פרטים ושחזור">היסטוריית שינויים</PageTitle>
      <div className="panel p-3 shadow-sm grid grid-cols-2 lg:grid-cols-6 gap-2 text-sm items-end">
        <input className="input" placeholder="חיפוש…" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} />
        <select className="input" aria-label="עובד" value={f.user} onChange={(e) => setF({ ...f, user: e.target.value })}><option value="">כל העובדים</option>{users.map((u) => <option key={u}>{u}</option>)}</select>
        <select className="input" aria-label="קטגוריה" value={f.root} onChange={(e) => setF({ ...f, root: e.target.value })}><option value="">כל הקטגוריות</option>{roots.map((r) => <option key={r.id} value={r.id}>{r.icon} {r.title}</option>)}</select>
        <select className="input" aria-label="סוג פעולה" value={f.action} onChange={(e) => setF({ ...f, action: e.target.value })}><option value="">כל הפעולות</option>{Object.entries(ACTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <label className="block"><span className="text-xs opacity-80">מתאריך</span><input type="date" className="input" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
        <label className="block"><span className="text-xs opacity-80">עד תאריך</span><input type="date" className="input" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
      </div>
      <div className="panel shadow-sm divide-y divide-black/5 dark:divide-white/5">
        {filtered.map((l) => (
          <div key={l.id}>
            <button className="w-full text-right px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm hover:bg-black/5 dark:hover:bg-white/5" onClick={() => setOpen(open === l.id ? null : l.id)}>
              <span className="opacity-75 shrink-0 max-sm:order-1 max-sm:ms-auto max-sm:text-xs sm:w-32">{formatTime(l.at)}</span>
              <span className="font-medium shrink-0">{ACTIONS[l.action] ?? l.action}</span>
              <span className="basis-full sm:basis-0 sm:flex-1 min-w-0 break-words sm:truncate max-sm:order-2">{(l as AuditLog & { summary?: string }).summary || l.itemTitle}</span>
              <span className="opacity-80 text-xs max-sm:order-3 min-w-0 break-words">{l.proposedBy ? `${whoOf(l as AuditLog)} (אושר ע״י ${nameOf(l.actorEmail) || l.actorName})` : whoOf(l as AuditLog)}</span>
            </button>
            {open === l.id && (
              <div className="px-4 pb-4 space-y-2">
                <div className="text-xs opacity-75 break-words" dir="ltr">{l.proposedByEmail || l.actorEmail} · id: {l.itemId}</div>
                <OpDiff op={{ col: l.col, id: l.itemId, action: l.action as never, before: l.before, after: l.after }} />
                <div className="flex flex-wrap gap-2">
                  {l.col === 'nodes' && nodes.get(l.itemId) && !nodes.get(l.itemId)!.deleted && <Link className="btn btn-soft" to={`/n/${l.itemId}`}>מעבר לכרטיסייה</Link>}
                  {l.col === 'nodes' && l.before && <button className="btn btn-soft" onClick={() => restore(l)}><RotateCcw size={16} />שחזור למצב הקודם</button>}
                </div>
              </div>
            )}
          </div>
        ))}
        {!filtered.length && !loading && <Empty icon="🕘" text="לא נמצאו שינויים" />}
      </div>
      {more && <button className="btn btn-soft on-page w-full" disabled={loading} onClick={() => load()}>{loading ? 'טוען…' : 'טעינת עוד'}</button>}
    </div>
  )
}
