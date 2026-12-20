/** עמוד כרטיסייה (וגם דף הבית כש-id ריק): נתיב ניווט, תוכן, תתי-כרטיסיות, תגובות */
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, ClipboardCopy, Copy, FolderInput, Lock, Pencil, Plus, Star, Trash2 } from 'lucide-react'
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore'
import { useStore } from '../state/store'
import { useAuth } from '../state/auth'
import { childrenOf, isVisible, pathTo } from '../lib/tree'
import { db } from '../lib/firebase'
import CardGrid from '../components/CardGrid'
import BlockView from '../components/BlockView'
import NodeEditor, { SingleBlockEditor, SingleCodeEditor } from '../components/NodeEditor'
import MoveDialog from '../components/MoveDialog'
import Comments from '../components/Comments'
import ContentUpdates from '../components/ContentUpdates'
import { Loading } from './Gate'
import { Empty, NodeIcon, TagChip } from '../components/ui'
import { commitOps } from '../lib/data'
import { buildSeed } from '../lib/seed'
import { setPresenceWhere } from '../lib/realtime'
import type { AuditLog, Block } from '../lib/types'
import { timeAgo, uid } from '../lib/util'
import { copyToOps, duplicateOps, updateNodeOp } from '../lib/ops'
import { setBlockClip, setClip, useBlockClip, useClip } from '../lib/clip'
import { askConfirm, showAlert } from '../components/Dialogs'

/** פס מודגש שמסמן תוכן/מסך שרק מנהלים רואים */
export function AdminOnlyBanner({ text }: { text: string }) {
  return (
    <div className="mb-4 rounded-xl bg-amber-400 text-amber-950 px-4 py-2.5 font-semibold flex items-center gap-2">
      <span className="text-xl">🔒</span><span>מנהלים בלבד · <span className="font-normal">{text}</span></span>
    </div>
  )
}

export function Breadcrumbs({ id }: { id: string | null }) {
  const { nodes } = useStore()
  const path = id ? pathTo(nodes, id) : []
  return (
    <nav className="flex items-center gap-1 text-sm overflow-x-auto scrollbar-thin whitespace-nowrap py-1" aria-label="נתיב ניווט">
      <Link to="/" className="opacity-70 hover:opacity-100 px-1">🏠 בית</Link>
      {path.map((p, i) => (
        <span key={p.id} className="flex items-center gap-1">
          <ChevronLeft size={14} className="opacity-40" />
          {i === path.length - 1 ? <span className="font-semibold px-1">{p.icon} {p.title}</span>
            : <Link to={`/n/${p.id}`} className="opacity-70 hover:opacity-100 px-1">{p.icon} {p.title}</Link>}
        </span>
      ))}
    </nav>
  )
}

export default function NodePage() {
  const { id } = useParams()
  const nodeId = id ?? null
  const [params] = useSearchParams()
  const hl = params.get('b')
  const nav = useNavigate()
  const { nodes, ready, editMode, prefs, setPrefs, locks, pending, change, toast } = useStore()
  const clipId = useClip()
  const clipNode = clipId ? nodes.get(clipId) : undefined
  const { isAdmin, isViewer, actor, nameOf } = useAuth()
  const node = nodeId ? nodes.get(nodeId) : null
  const [editor, setEditor] = useState<{ id?: string; parentId?: string | null; tab?: 'content' | 'details' | 'design' } | null>(null)
  const [moving, setMoving] = useState<string | null>(null)
  const [blockEdit, setBlockEdit] = useState<string | null>(null)
  const [codeEdit, setCodeEdit] = useState<{ blockId: string; itemId: string | null } | null>(null)
  /** כפתור עריכה קטן על כל ריבוע במצב עריכה */
  // פעולות על פריט בודד ישירות מהריבוע: עריכה, שכפול, העתקה, הזזה, מחיקה
  const blocksChange = async (blocks: Block[], summary: string) => {
    if (!node) return
    await change([updateNodeOp(node, { ...node, blocks })], summary, 'edit')
  }
  const freshCopy = (b: Block): Block => ({
    ...structuredClone(b), id: uid(),
    ...(b.items ? { items: b.items.map((x) => ({ ...x, id: uid() })) } : {}),
    ...(b.rows ? { rows: b.rows.map((x) => ({ ...x, id: uid() })) } : {}),
  })
  const codeAction = (b: Block) => (kind: 'edit' | 'add' | 'dup' | 'del', itemId?: string) => {
    if (!node) return
    const items = b.items ?? []
    const setItems = (next: typeof items, summary: string) => blocksChange(node.blocks.map((x) => (x.id === b.id ? { ...x, items: next } : x)), summary)
    if (kind === 'edit') setCodeEdit({ blockId: b.id, itemId: itemId! })
    else if (kind === 'add') setCodeEdit({ blockId: b.id, itemId: null })
    else if (kind === 'dup') { const i = items.findIndex((x) => x.id === itemId); const c = [...items]; c.splice(i + 1, 0, { ...items[i], id: uid() }); void setItems(c, `שכפול קוד ב"${node.title}"`) }
    else void askConfirm('למחוק את הקוד הזה?', { okText: 'כן, למחוק', danger: true }).then((ok) => { if (ok) void setItems(items.filter((x) => x.id !== itemId), `מחיקת קוד מ"${node.title}"`) })
  }
  const tileEdit = (id: string) => {
    if (!editMode || !node) return null
    const bs = node.blocks
    const i = bs.findIndex((b) => b.id === id)
    const b = bs[i]
    const btn = 'flex items-center justify-center h-9 min-w-9 px-2 rounded-lg hover:bg-white/25 active:scale-95 transition'
    const move = (dir: -1 | 1) => { const c = [...bs]; const [x] = c.splice(i, 1); c.splice(i + dir, 0, x); void blocksChange(c, `הזזת פריט ב"${node.title}"`) }
    return (
      <div className="absolute -top-1 right-3 z-10 flex items-center gap-0.5 rounded-xl bg-[var(--primary)] text-white text-sm shadow-lg p-1" onClick={(e) => e.stopPropagation()}>
        <button type="button" className={`${btn} gap-1 font-medium`} onClick={() => setBlockEdit(id)} title="עריכת הפריט הזה"><Pencil size={18} />עריכה</button>
        <button type="button" className={btn} title="שכפול (עותק ממש אחריו)" onClick={() => { const c = [...bs]; c.splice(i + 1, 0, freshCopy(b)); void blocksChange(c, `שכפול פריט ב"${node.title}"`) }}><Copy size={18} /></button>
        <button type="button" className={btn} title="העתקה – כדי להדביק בכרטיסייה אחרת" onClick={() => { setBlockClip({ block: structuredClone(b), private: !!node.private, from: node.title }); toast('הפריט הועתק ✓ היכנסו לכרטיסייה הרצויה ולחצו על "הדבקה" בפס שלמטה במסך') }}><ClipboardCopy size={18} /></button>
        <button type="button" className={btn} title="הזזה אחורה" disabled={i === 0} style={{ opacity: i === 0 ? .4 : 1 }} onClick={() => move(-1)}><ChevronRight size={18} /></button>
        <button type="button" className={btn} title="הזזה קדימה" disabled={i === bs.length - 1} style={{ opacity: i === bs.length - 1 ? .4 : 1 }} onClick={() => move(1)}><ChevronLeft size={18} /></button>
        <button type="button" className={`${btn} hover:!bg-red-500`} title="מחיקה" onClick={() => void askConfirm('למחוק את הפריט הזה?', { okText: 'כן, למחוק', danger: true }).then((ok) => { if (ok) void blocksChange(bs.filter((x) => x.id !== id), `מחיקת פריט מ"${node.title}"`) })}><Trash2 size={18} /></button>
      </div>
    )
  }
  const blockClip = useBlockClip()
  const blockLabel = blockClip ? (blockClip.block.title || blockClip.block.content.replace(/<[^>]+>/g, ' ').trim().slice(0, 25) || 'פריט') : ''
  const pasteCard = async () => {
    if (!clipNode || !actor) return
    const ops = copyToOps(nodes, clipNode.id, nodeId, actor.email)
    if (typeof ops === 'string') { toast(ops, 'err'); return }
    const r = await change(ops, `הדבקת עותק של "${clipNode.title}"`, 'duplicate')
    if (r !== 'error') { setClip(null); toast(isAdmin ? 'הודבק ✓' : 'נשלח לאישור המנהל ✓') }
  }
  const pasteBlock = async () => {
    if (!blockClip || !node) return
    if (blockClip.private && !node.private) { toast('אי אפשר להדביק פריט מהאזור של המנהלים בכרטיסייה שכל העובדים רואים', 'err'); return }
    const r = await change([updateNodeOp(node, { ...node, blocks: [...node.blocks, freshCopy(blockClip.block)] })], `הדבקת פריט ב"${node.title}"`, 'edit')
    if (r !== 'error') { setBlockClip(null); toast(isAdmin ? 'הפריט הודבק ✓' : 'נשלח לאישור המנהל ✓') }
  }
  // Ctrl+V מדביק (כשלא כותבים בשדה טקסט)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'v' && e.code !== 'KeyV') return
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, [contenteditable="true"], [role="dialog"]') || isViewer) return
      if (clipNode) { e.preventDefault(); void pasteCard() } else if (blockClip && node) { e.preventDefault(); void pasteBlock() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const [seeding, setSeeding] = useState(false)

  useEffect(() => { if (actor) setPresenceWhere(actor.uid, location.pathname) }, [actor, nodeId])
  useEffect(() => {
    if (!hl) return
    const t = window.setTimeout(() => document.getElementById(`b-${hl}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200)
    return () => window.clearTimeout(t)
  }, [hl, node])

  const kids = useMemo(() => childrenOf(nodes, nodeId), [nodes, nodeId])
  const pinned = useMemo(() => (nodeId ? [] : [...nodes.values()].filter((n) => n.pinned && isVisible(nodes, n))), [nodes, nodeId])
  const lock = nodeId ? locks[nodeId] : undefined
  const lockedByOther = lock && lock.uid !== actor?.uid && lock.expiresAt > Date.now()
  const pendingHere = pending.filter((p) => p.ops.some((o) => o.id === nodeId || (o.after as { parentId?: string } | null)?.parentId === nodeId))

  if (!ready) return <Loading full={false} />
  if (nodeId && (!node || !isVisible(nodes, node))) {
    return <Empty icon="🔍" text="הכרטיסייה לא נמצאה או שנמחקה"><Link to="/" className="btn btn-primary">לדף הבית</Link></Empty>
  }

  const fav = node ? prefs.favorites.includes(node.id) : false
  const childCols = node?.style.childColumns

  const seed = async () => {
    if (!actor) return
    setSeeding(true)
    await commitOps(buildSeed(actor), actor, { summary: 'יצירת תוכן ראשוני' }).catch((e) => showAlert('משהו השתבש', String(e)))
    setSeeding(false)
  }

  return (
    <div className="space-y-5">
      <Breadcrumbs id={nodeId} />

      {!nodeId && <ContentUpdates />}

      {node && (
        <section className={`panel p-4 sm:p-6 shadow-sm ${node.private ? 'ring-4 ring-amber-400' : ''}`}>
          {node.private && <AdminOnlyBanner text="הכרטיסייה הזו נמצאת באזור הנעול. רק מנהלים רואים אותה ואת כל מה שבתוכה." />}
          <div className="flex flex-wrap items-start gap-3">
            <div className="text-4xl sm:text-5xl leading-none"><NodeIcon node={node} size={52} /></div>
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl sm:text-3xl font-bold break-words">{node.title}</h1>
              {node.tags.length > 0 && <div className="flex flex-wrap gap-1.5 mt-2">{node.tags.map((t) => <TagChip key={t} tag={t} onClick={() => nav(`/tags/${encodeURIComponent(t)}`)} />)}</div>}
              <div className="text-xs opacity-50 mt-2">עודכן {timeAgo(node.updatedAt)} ע״י {nameOf(node.updatedBy)}</div>
            </div>
            <div className="flex flex-wrap gap-1">
              <button className={`icon-btn ${fav ? 'text-amber-500' : ''}`} title={fav ? 'הסרה ממועדפים' : 'הוספה למועדפים'}
                onClick={() => setPrefs({ favorites: fav ? prefs.favorites.filter((f) => f !== node.id) : [...prefs.favorites, node.id] })}>
                <Star size={20} className={fav ? 'fill-current' : ''} />
              </button>
              {editMode && <>
                <button className="btn btn-primary" onClick={() => setEditor({ id: node.id, tab: 'content' })} disabled={!!lockedByOther}><Pencil size={17} />עריכת כל הכרטיסייה</button>
                <button className="btn btn-soft" title="יוצר עותק מדויק ממש מתחת, ופותח אותו לעריכה" onClick={async () => {
                  const ops = duplicateOps(nodes, node.id, actor!.email)
                  const r = await change(ops, `שכפול "${node.title}"`, 'duplicate')
                  if (r !== 'error' && isAdmin) { nav(`/n/${ops[0].id}`); setEditor({ id: ops[0].id, tab: 'content' }) }
                }}><Copy size={17} />שכפול</button>
                <button className="icon-btn" title="העברה" onClick={() => setMoving(node.id)}><FolderInput size={20} /></button>
              </>}
            </div>
          </div>
          {lockedByOther && <div className="mt-3 text-sm p-2 rounded-lg bg-amber-100 text-amber-900 flex items-center gap-2"><Lock size={16} />{lock!.name} עורך את הכרטיסייה הזו עכשיו</div>}
          {pendingHere.length > 0 && <div className="mt-3 text-sm p-2 rounded-lg bg-sky-100 text-sky-900">⏳ יש {pendingHere.length} שינויים ממתינים לאישור המנהל בכרטיסייה הזו. <Link to="/review" className="underline">לצפייה</Link></div>}
          {node.blocks.length > 0 && (node.style.blockLayout === 'list'
            ? <div className={`mt-5 ${editMode ? "space-y-5" : "space-y-3"}`}>{node.blocks.map((b) => <div key={b.id} className={`relative ${editMode ? 'pt-5' : ''}`}>{tileEdit(b.id)}<BlockView block={b} highlight={hl === b.id} onItemAction={editMode && b.type === 'codes' ? codeAction(b) : undefined} /></div>)}</div>
            : <div className={`mt-5 grid ${editMode ? "gap-x-3 gap-y-5" : "gap-3"}`} style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))' }}>
                {node.blocks.map((b) => (
                  <div key={b.id} className={`relative min-w-0 ${editMode ? 'pt-5' : ''} ${b.type === 'heading' ? '' : 'min-h-44'}`} style={b.type === 'heading' || b.type === 'codes' || b.type === 'table' || b.type === 'video' ? { gridColumn: '1 / -1' } : undefined}>
                    {tileEdit(b.id)}
                    <BlockView block={b} highlight={hl === b.id} onItemAction={editMode && b.type === 'codes' ? codeAction(b) : undefined} />
                  </div>
                ))}
              </div>)}
          {node.blocks.length > 0 && editMode && (
            <button className="mt-3 w-full border-2 border-dashed border-black/15 dark:border-white/15 rounded-xl py-3 opacity-70 hover:opacity-100" onClick={() => setEditor({ id: node.id, tab: 'content' })}>+ הוספת פריט</button>
          )}
          {node.blocks.length === 0 && editMode && (
            <button className="mt-4 w-full border-2 border-dashed border-black/15 dark:border-white/15 rounded-xl py-6 opacity-70 hover:opacity-100" onClick={() => setEditor({ id: node.id, tab: 'content' })}>+ הוספת תוכן לכרטיסייה</button>
          )}
        </section>
      )}

      {!nodeId && pinned.length > 0 && (
        <section>
          <h2 className="font-semibold mb-2 opacity-80">📌 נעוצים</h2>
          <div className="flex gap-2 overflow-x-auto scrollbar-thin pb-1">
            {pinned.map((p) => (
              <Link key={p.id} to={`/n/${p.id}`} className="panel shrink-0 px-4 py-2.5 shadow-sm flex items-center gap-2 hover:ring-2 ring-[var(--primary)]/40">
                <span className="text-xl">{p.icon}</span><span className="font-medium whitespace-nowrap">{p.title}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        {(kids.length > 0 || editMode) && node && <h2 className="font-semibold mb-2 opacity-80">תתי-כרטיסיות</h2>}
        {kids.length > 0 && <CardGrid parentId={nodeId} columns={childCols} onEdit={(i, tab) => setEditor({ id: i, tab })} onMove={setMoving} />}
        {editMode && (
          <button className="mt-3 w-full sm:w-auto btn btn-soft border-2 border-dashed border-black/15 dark:border-white/15" onClick={() => setEditor({ parentId: nodeId })}>
            <Plus size={18} />{nodeId ? 'הוספת תת-כרטיסייה' : 'הוספת קטגוריה ראשית'}
          </button>
        )}
        {!nodeId && kids.length === 0 && (
          <Empty icon="🗂️" text={isAdmin ? 'המאגר ריק. אפשר ליצור את התוכן ההתחלתי מהאפיון בלחיצה אחת.' : 'המאגר עדיין ריק.'}>
            {isAdmin && <button className="btn btn-primary" disabled={seeding} onClick={seed}>{seeding ? 'יוצר…' : '✨ יצירת תוכן ראשוני'}</button>}
          </Empty>
        )}
      </section>

      {!nodeId && isAdmin && <RecentUpdates />}
      {node && !node.private && <Comments nodeId={node.id} />}

      {!isViewer && (clipNode || (blockClip && node)) && (
        <div className="fixed bottom-20 inset-x-0 z-40 flex justify-center px-3 pointer-events-none">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl bg-slate-900 text-white shadow-2xl ring-1 ring-white/15 p-2 max-w-full">
            {clipNode ? (
              <button className="btn btn-primary !min-h-11" onClick={() => void pasteCard()}>📋 הדבקת "{clipNode.title}" כאן</button>
            ) : (
              <button className="btn btn-primary !min-h-11" onClick={() => void pasteBlock()}>📋 הדבקת הפריט "{blockLabel}" לכרטיסייה הזו</button>
            )}
            <span className="text-xs opacity-70 hidden sm:inline">אפשר גם Ctrl+V</span>
            <button className="btn btn-soft !bg-white/10 !min-h-11" onClick={() => { setClip(null); setBlockClip(null) }} title="ביטול ההעתקה">✕ ביטול</button>
          </div>
        </div>
      )}
      {codeEdit && node && <SingleCodeEditor node={node} blockId={codeEdit.blockId} itemId={codeEdit.itemId} onClose={() => setCodeEdit(null)} />}
      {blockEdit && node && <SingleBlockEditor node={node} blockId={blockEdit} onClose={() => setBlockEdit(null)} />}
      {editor && <NodeEditor nodeId={editor.id} parentId={editor.parentId} initialTab={editor.tab} onClose={() => setEditor(null)} />}
      {moving && <MoveDialog nodeId={moving} onClose={() => setMoving(null)} />}
    </div>
  )
}

function RecentUpdates() {
  const [logs, setLogs] = useState<AuditLog[]>([])
  const { nodes } = useStore()
  const { nameOf } = useAuth()
  useEffect(() => onSnapshot(query(collection(db, 'auditLogs'), orderBy('at', 'desc'), limit(60)), (s) => {
    // מקבצים פעולות שנעשו יחד (למשל שכפול/העברה של עץ שלם) לשורה אחת
    const seen = new Set<string>()
    const out: AuditLog[] = []
    for (const d of s.docs) {
      const l = { ...(d.data() as AuditLog), id: d.id }
      const key = (l as AuditLog & { batchId?: string }).batchId || l.id
      if (seen.has(key)) continue
      seen.add(key)
      out.push(l)
    }
    setLogs(out.slice(0, 10))
  }, () => undefined), [])
  if (!logs.length) return null
  return (
    <section>
      <h2 className="font-semibold mb-2 opacity-80">🕒 עדכונים אחרונים</h2>
      <div className="panel shadow-sm divide-y divide-black/5 dark:divide-white/5">
        {logs.map((l) => {
          const exists = l.col === 'nodes' && nodes.get(l.itemId) && !nodes.get(l.itemId)!.deleted
          const inner = (
            <div className="flex items-center gap-2 px-4 py-2.5 text-sm">
              <span className="opacity-60 shrink-0 w-20">{timeAgo(l.at)}</span>
              <span className="truncate flex-1">{(l as AuditLog & { summary?: string }).summary || l.itemTitle}</span>
              <span className="opacity-60 text-xs shrink-0 hidden sm:inline">{l.proposedByEmail ? nameOf(l.proposedByEmail) : l.proposedBy || nameOf(l.actorEmail) || l.actorName}</span>
            </div>
          )
          return exists ? <Link key={l.id} to={`/n/${l.itemId}`} className="block hover:bg-black/5 dark:hover:bg-white/5">{inner}</Link> : <div key={l.id}>{inner}</div>
        })}
      </div>
    </section>
  )
}
