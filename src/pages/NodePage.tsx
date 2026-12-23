/** עמוד כרטיסייה (וגם דף הבית כש-id ריק): נתיב ניווט, תוכן, תתי-כרטיסיות, תגובות */
import { startTransition, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, rectSortingStrategy, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { createPortal } from 'react-dom'
import { InlineText } from '../components/Inline'
import { BLOCK_ICONS, BLOCK_LABELS, hasCopyBtn } from '../components/BlockView'
import TileMore, { type TileAction } from '../components/TileMore'
import { CountUp, Glow, Orbit, Rotating, Words, accentOf, morphTo, reveal, typeColor } from '../components/Fx'
import { openSearchPanel } from '../components/TopBar'
import NodePicker from '../components/NodePicker'
import { RICH_TYPES, WIDE_TYPES, alignBlock, copyBlock, newBlock } from '../lib/blocks'
import { AlignButtons, imagesIn, useImageDrop, useUpload } from '../components/Img'
import type { BlockPatch } from '../components/Guide'
import { Link, useNavigate, useNavigationType, useParams, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, ClipboardCopy, Copy, Ellipsis, FolderInput, GripVertical, Lock, Palette, Pencil, Plus, Search, Settings2, Star, Trash2 } from 'lucide-react'
import { useStore } from '../state/store'
import { useAuth } from '../state/auth'
import { childrenOf, isVisible, pathTo } from '../lib/tree'
import CardGrid from '../components/CardGrid'
import { usePackedGrid, useWidth } from '../components/hooks'
import BlockView from '../components/BlockView'
import NodeEditor, { SingleBlockEditor, SingleCodeEditor } from '../components/NodeEditor'
import MoveDialog from '../components/MoveDialog'
import Comments from '../components/Comments'
import ContentUpdates from '../components/ContentUpdates'
import { Loading } from './Gate'
import { ColorField, Empty, NodeIcon, Range, TagChip } from '../components/ui'
import { commitOps } from '../lib/data'
import { buildSeed } from '../lib/seed'
import { setPresenceWhere } from '../lib/realtime'
import type { Block, BlockType, KNode } from '../lib/types'
import { copyText, revealElement, timeAgo, uid } from '../lib/util'
import { copyToOps, duplicateOps, updateNodeOp } from '../lib/ops'
import { setBlockClip, setClip, useBlockClip, useClip } from '../lib/clip'
import { askConfirm, showAlert } from '../components/Dialogs'
import { useBackdrop } from '../components/surface'
import { textOn } from '../lib/contrast'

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
    <nav className="on-page flex items-center gap-1 text-sm overflow-x-auto scrollbar-thin whitespace-nowrap py-1" aria-label="נתיב ניווט">
      <Link to="/" className="opacity-80 hover:opacity-100 hover:underline px-1 py-2">🏠 בית</Link>
      {path.map((p, i) => (
        <span key={p.id} className="flex items-center gap-1">
          <ChevronLeft size={14} className="opacity-75" />
          {i === path.length - 1 ? <span className="font-semibold px-1">{p.icon} {p.title}</span>
            : <Link to={`/n/${p.id}`} className="opacity-80 hover:opacity-100 hover:underline px-1 py-2">{p.icon} {p.title}</Link>}
        </span>
      ))}
    </nav>
  )
}

/** ראש דף הבית: ברכה, כמה מידע יש, ובטלפון גם שדה חיפוש גדול (בתפריט העליון יש שם רק אייקון) */
function HomeHero() {
  const { nodes } = useStore()
  const { actor } = useAuth()
  const total = useMemo(() => [...nodes.values()].filter((n) => isVisible(nodes, n)), [nodes])
  const items = total.reduce((s, n) => s + n.blocks.length, 0)
  const h = new Date().getHours()
  const hello = h >= 5 && h < 12 ? 'בוקר טוב' : h >= 12 && h < 18 ? 'צהריים טובים' : 'ערב טוב'
  return (
    <section className="hero rise panel shadow-sm p-4 sm:px-6 flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="page-title break-words"><Words text={`${hello}${actor?.name ? `, ${actor.name.split(' ')[0]}` : ''}`} /> <span aria-hidden className="wave">👋</span></h1>
        <p className="text-sm opacity-80 mt-1">{total.length ? <><CountUp value={total.length} /> כרטיסיות ו-<CountUp value={items} /> פריטי מידע במאגר</> : 'כאן יופיע כל המידע של העסק'}</p>
      </div>
      <button type="button" onClick={openSearchPanel} className="relative input sm:hidden !min-h-12 flex items-center gap-3 text-start hover:border-[var(--primary-text)] transition-colors">
        <Search size={20} className="shrink-0 text-primary" /><span className="truncate opacity-80">מה מחפשים? <Rotating words={['קוד…', 'דגם…', 'טלפון…', 'מדריך…', 'מחיר…']} /></span>
        <Orbit color="var(--primary)" radius=".75rem" width={2.5} />
      </button>
    </section>
  )
}

export default function NodePage() {
  const { id } = useParams()
  const nodeId = id ?? null
  const [params] = useSearchParams()
  const hl = params.get('b')
  const nav = useNavigate()
  const { nodes, ready, editMode, prefs, setPrefs, locks, pending, change, toast, theme } = useStore()
  const clipId = useClip()
  const clipNode = clipId ? nodes.get(clipId) : undefined
  const { isAdmin, isViewer, actor, nameOf } = useAuth()
  const storeNode = nodeId ? nodes.get(nodeId) : null
  // עריכה חיה: מציגים מיד את מה שנשמר (לפני שהשרת מחזיר), וכותבים לפי הסדר – כדי ששני שינויים מהירים לא ידרסו אחד את השני
  const [opt, setOpt] = useState<KNode | null>(null)
  const node = storeNode && opt && opt.id === storeNode.id && opt.rev > storeNode.rev ? opt : storeNode
  const liveRef = useRef<KNode | null>(null)
  liveRef.current = node ?? null
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const mutateNode = (fn: (n: KNode) => KNode, summary: string) => {
    queue.current = queue.current.then(async () => {
      const cur = liveRef.current
      if (!cur) return
      const next = fn(cur)
      if (isAdmin) { const o = { ...next, rev: cur.rev + 1 }; liveRef.current = o; setOpt(o) }
      const r = await change([updateNodeOp(cur, next)], summary, 'edit')
      if (r === 'error') setOpt(null)
    })
    return queue.current
  }
  const live = editMode && isAdmin
  const patchBlock = (id: string) => (p: BlockPatch) => mutateNode((n) => ({ ...n, blocks: n.blocks.map((x) => (x.id === id ? { ...x, ...(typeof p === 'function' ? p(x) : p) } : x)) }), `עריכת פריט ב"${storeNode?.title ?? ''}"`)
  const [addOpen, setAddOpen] = useState(false)
  const [styling, setStyling] = useState<string | null>(null)
  const [more, setMore] = useState<string | null>(null)
  const [movingBlock, setMovingBlock] = useState<string | null>(null)
  const [bulkStyle, setBulkStyle] = useState(false)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }))
  const [editor, setEditor] = useState<{ id?: string; parentId?: string | null; tab?: 'content' | 'details' | 'design' } | null>(null)
  const [moving, setMoving] = useState<string | null>(null)
  const [blockEdit, setBlockEdit] = useState<string | null>(null)
  const [codeEdit, setCodeEdit] = useState<{ blockId: string; itemId: string | null } | null>(null)
  /** כפתור עריכה קטן על כל ריבוע במצב עריכה */
  // פעולות על פריט בודד ישירות מהריבוע: עריכה, שכפול, העתקה, הזזה, מחיקה
  const blocksChange = (fn: (bs: Block[]) => Block[], summary: string) => mutateNode((n) => ({ ...n, blocks: fn(n.blocks) }), summary)
  /** תמונות שנגררו או הודבקו: על פריט תמונה/טקסט – לתוכו, אחרת – פריטי תמונה חדשים */
  const { upload } = useUpload()
  const addImages = async (files: File[], onto?: Block) => {
    const refs = await upload(files)
    if (!refs.length) return
    if (onto && RICH_TYPES.includes(onto.type)) {
      void patchBlock(onto.id)((b) => ({ content: b.content + refs.map((src) => `<img src="${src}">`).join('') }))
    } else if (onto?.type === 'image' && refs.length === 1) void patchBlock(onto.id)({ url: refs[0] })
    else void blocksChange((bs) => {
      const at = onto ? bs.findIndex((x) => x.id === onto.id) + 1 : 0
      const c = [...bs]
      c.splice(at || bs.length, 0, ...refs.map((url) => newBlock('image', { url })))
      return c
    }, `הוספת תמונה ל"${node?.title ?? ''}"`)
  }
  const pageDrop = useImageDrop((files) => void addImages(files), live && !!node)
  const codeAction = (b: Block) => (kind: 'edit' | 'add' | 'dup' | 'del', itemId?: string) => {
    if (!node) return
    const items = b.items ?? []
    const setItems = (next: typeof items, summary: string) => blocksChange((bs) => bs.map((x) => (x.id === b.id ? { ...x, items: next } : x)), summary)
    if (kind === 'edit') setCodeEdit({ blockId: b.id, itemId: itemId! })
    else if (kind === 'add') setCodeEdit({ blockId: b.id, itemId: null })
    else if (kind === 'dup') { const i = items.findIndex((x) => x.id === itemId); const c = [...items]; const copy = { ...items[i], id: uid() }; c.splice(i + 1, 0, copy); void setItems(c, `שכפול קוד ב"${node.title}"`); if (isAdmin) revealElement(`i-${copy.id}`) }
    else void askConfirm('למחוק את הקוד הזה?', { okText: 'כן, למחוק', danger: true }).then((ok) => { if (ok) void setItems(items.filter((x) => x.id !== itemId), `מחיקת קוד מ"${node.title}"`) })
  }
  const tileAction = (id: string, a: TileAction) => {
    if (!node) return
    if (a === 'moveTo') setMovingBlock(id)
    else if (a === 'link') void copyText(`${location.origin}/n/${node.id}?b=${id}`).then((ok) => toast(ok ? 'הקישור לריבוע הועתק ✓' : 'ההעתקה נכשלה', ok ? 'ok' : 'err'))
    else void blocksChange((bs) => arrayMove(bs, bs.findIndex((x) => x.id === id), a === 'first' ? 0 : bs.length - 1), `הזזת פריט ב"${node.title}"`)
  }
  /** העברת פריט לכרטיסייה אחרת: מחיקה מכאן והוספה שם באותה שמירה */
  const moveBlockTo = (id: string, targetId: string | null) => {
    const to = targetId ? nodes.get(targetId) : undefined
    if (!to) return
    if (node?.private && !to.private) { toast('אי אפשר להעביר פריט מהאזור של המנהלים לכרטיסייה שכל העובדים רואים', 'err'); return }
    setMovingBlock(null)
    queue.current = queue.current.then(async () => {
      const cur = liveRef.current
      const b = cur?.blocks.find((x) => x.id === id)
      if (!cur || !b) return
      const next = { ...cur, blocks: cur.blocks.filter((x) => x.id !== id) }
      if (isAdmin) { const o = { ...next, rev: cur.rev + 1 }; liveRef.current = o; setOpt(o) }
      const r = await change([updateNodeOp(cur, next), updateNodeOp(to, { ...to, blocks: [...to.blocks, b] })], `העברת פריט מ"${cur.title}" אל "${to.title}"`, 'move')
      if (r === 'error') setOpt(null)
    })
  }
  const tileEdit = (id: string, handle?: Record<string, unknown>) => {
    if (!editMode || !node) return null
    const bs = node.blocks
    const i = bs.findIndex((b) => b.id === id)
    const b = bs[i]
    const btn = 'flex flex-col items-center justify-center gap-0.5 h-12 min-w-11 px-1.5 rounded-lg hover:bg-black/20 active:scale-95 transition text-[10.5px] leading-none'
    const move = (dir: -1 | 1) => void blocksChange((bs) => { const j = bs.findIndex((x) => x.id === id); return arrayMove(bs, j, Math.max(0, Math.min(bs.length - 1, j + dir))) }, `הזזת פריט ב"${node.title}"`)
    return (
      <div className={`relative mb-2 flex ${styling === id ? 'z-40' : 'z-10'}`}>
        {/* יורד שורה כשאין מקום, כדי שכל הכפתורים ייראו גם בריבוע צר */}
        <div className="flex flex-wrap items-center gap-0.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] shadow-lg px-1" onClick={(e) => e.stopPropagation()}>
          {handle && <button type="button" className={`${btn} cursor-grab touch-none`} title="גררו כדי להזיז למקום אחר" {...handle}><GripVertical size={17} />גרירה</button>}
          {live && <button type="button" className={btn} title="צבע, רקע, מסגרת" onClick={() => setStyling(styling === id ? null : id)}><Palette size={17} />עיצוב</button>}
          <button type="button" className={btn} onClick={() => setBlockEdit(id)} title={live ? 'סוג הפריט, תגיות ועוד הגדרות' : 'עריכת הפריט הזה'}>{live ? <><Settings2 size={17} />הגדרות</> : <><Pencil size={17} />עריכה</>}</button>
          <span className="border-x border-white/25 px-1"><AlignButtons light value={b.style?.align} onChange={(a) => void patchBlock(id)((x) => alignBlock(x, a))} /></span>
          {!['link', 'image', 'video', 'codes', 'phones', 'guide'].includes(b.type) && (
            <button type="button" className={`${btn} ${hasCopyBtn(b) ? 'bg-[var(--on-primary)] text-[var(--primary)]' : ''}`} title={hasCopyBtn(b) ? 'יש כפתור "העתקה" בפריט – לחצו כדי להסתיר' : 'הוספת כפתור "העתקה" לפריט'}
              onClick={() => void patchBlock(id)({ showCopy: !hasCopyBtn(b) })}><ClipboardCopy size={17} />{hasCopyBtn(b) ? 'כפתור העתקה ✓' : 'כפתור העתקה'}</button>
          )}
          <button type="button" className={btn} title="שכפול – עותק ממש אחריו" onClick={() => {
            const copyId = uid()
            // מעתיקים מהמצב העדכני (bs) כדי לא לאבד טקסט שהרגע נכתב
            void blocksChange((bs) => { const j = bs.findIndex((x) => x.id === id); return j < 0 ? bs : [...bs.slice(0, j + 1), { ...copyBlock(bs[j]), id: copyId }, ...bs.slice(j + 1)] }, `שכפול פריט ב"${node.title}"`)
            if (isAdmin) revealElement(`b-${copyId}`)
          }}><Copy size={17} />שכפול</button>
          <button type="button" className={btn} title="העתקה – כדי להדביק בכרטיסייה אחרת" onClick={() => { setBlockClip({ block: structuredClone(b), private: !!node.private, from: node.title }); toast('הפריט הועתק ✓ היכנסו לכרטיסייה הרצויה ולחצו על "הדבקה" בפס שלמטה במסך') }}><ClipboardCopy size={17} />העתקה</button>
          <button type="button" className={btn} title="הזזה אחורה" disabled={i === 0} style={{ opacity: i === 0 ? .4 : 1 }} onClick={() => move(-1)}><ChevronRight size={17} />הזזה</button>
          <button type="button" className={btn} title="הזזה קדימה" disabled={i === bs.length - 1} style={{ opacity: i === bs.length - 1 ? .4 : 1 }} onClick={() => move(1)}><ChevronLeft size={17} />הזזה</button>
          <button type="button" className={`${btn} hover:!bg-red-500`} title="מחיקה" onClick={() => void askConfirm('למחוק את הפריט הזה?', { okText: 'כן, למחוק', danger: true }).then((ok) => { if (ok) void blocksChange((bs) => bs.filter((x) => x.id !== id), `מחיקת פריט מ"${node.title}"`) })}><Trash2 size={17} />מחיקה</button>
          <button type="button" className={`${btn} ring-1 ring-current ring-inset`} title="רוחב, גודל, צל, העברה לכרטיסייה אחרת ועוד" onClick={() => setMore(id)}><Ellipsis size={17} />עוד</button>
        </div>
        {more === id && <TileMore block={b} grid={node.style.blockLayout !== 'list'} onClose={() => setMore(null)}
          onStyle={(p) => void patchBlock(id)((x) => ({ style: { ...x.style, ...p } }))}
          onCollapse={(v) => void patchBlock(id)({ collapsed: v || undefined })}
          onAction={(a) => { setMore(null); tileAction(id, a) }}
          onInsert={(t, where) => { setMore(null); void blocksChange((bs) => { const c = [...bs]; c.splice(bs.findIndex((x) => x.id === id) + (where === 'after' ? 1 : 0), 0, newBlock(t)); return c }, `הוספת פריט ל"${node.title}"`) }} />}
        {styling === id && <TileStyle block={b} onClose={() => setStyling(null)} onSave={(style) => { setStyling(null); void patchBlock(id)((x) => (style.align !== x.style?.align ? { ...alignBlock(x, style.align), style } : { style })) }} />}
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
    const copyB = copyBlock(blockClip.block)
    await blocksChange((bs) => [...bs, copyB], `הדבקת פריט ב"${node.title}"`)
    setBlockClip(null); toast(isAdmin ? 'הפריט הודבק ✓' : 'נשלח לאישור המנהל ✓')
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
  // הדבקת תמונה (צילום מסך) כשלא כותבים בשום שדה
  useEffect(() => {
    if (!live || !node) return
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target instanceof HTMLElement ? e.target : null
      if (e.defaultPrevented || t?.closest('input, textarea, [contenteditable="true"], [role="dialog"]')) return
      const files = imagesIn(e.clipboardData)
      if (files.length) { e.preventDefault(); void addImages(files) }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  })
  const [seeding, setSeeding] = useState(false)

  useEffect(() => { if (actor) setPresenceWhere(actor.uid, location.pathname) }, [actor, nodeId])
  useEffect(() => {
    if (!hl) return
    const t = window.setTimeout(() => document.getElementById(`b-${hl}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200)
    return () => window.clearTimeout(t)
  }, [hl, node])

  // כרטיסייה עמוסה: קודם מה שנראה במסך, והשאר מיד אחרי שהמעבר נגמר, כדי שהפתיחה לא תיתקע
  const [shownTiles, setShownTiles] = useState<{ id: string | null; n: number }>({ id: null, n: 0 })
  const navType = useNavigationType()
  const tiles = shownTiles.id === nodeId ? shownTiles.n : 6
  const partial = navType === 'PUSH' && !hl && !editMode && tiles < (node?.blocks.length ?? 0)
  useEffect(() => {
    if (!partial) return
    const t = window.setTimeout(() => startTransition(() => setShownTiles({ id: nodeId, n: tiles + 6 })), tiles > 6 ? 60 : 550)
    return () => window.clearTimeout(t)
  }, [partial, nodeId, tiles])

  const kids = useMemo(() => childrenOf(nodes, nodeId), [nodes, nodeId])
  const pinned = useMemo(() => (nodeId ? [] : [...nodes.values()].filter((n) => n.pinned && isVisible(nodes, n))), [nodes, nodeId])
  const lock = nodeId ? locks[nodeId] : undefined
  const tilesRef = usePackedGrid<HTMLDivElement>(node?.style.blockLayout !== 'list', editMode ? 20 : 12)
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
      {nodeId ? <Breadcrumbs id={nodeId} /> : <HomeHero />}

      {!nodeId && <ContentUpdates />}
      {!nodeId && editMode && isAdmin && (
        <Link to="/design#bg" className="panel shadow-sm flex items-center gap-3 px-4 py-3 font-medium hover:ring-2 ring-[var(--primary)]">
          <span className="text-2xl">🖼️</span><span className="flex-1">תמונת רקע לאתר וכל העיצוב (צבעים, גודל, הכהיה…)</span><ChevronLeft size={20} />
        </Link>
      )}

      {node && (
        <section key={node.id} id="page-hero" {...pageDrop.handlers} className={`rise panel p-3 sm:p-6 shadow-sm ${pageDrop.over ? 'ring-4 ring-[var(--primary)]' : node.private ? 'ring-4 ring-amber-400' : ''}`}>
          {node.private && <AdminOnlyBanner text="הכרטיסייה הזו נמצאת באזור הנעול. רק מנהלים רואים אותה ואת כל מה שבתוכה." />}
          <div className="flex flex-wrap items-start gap-3">
            <div className="text-4xl sm:text-5xl leading-none"><NodeIcon node={node} size={52} /></div>
            <div className="flex-1 min-w-0" style={{ textAlign: node.style.align }}>
              {live
                ? <h1 className="text-2xl sm:text-3xl font-bold"><InlineText value={node.title} placeholder="שם הכרטיסייה" onSave={(t) => { if (t.trim()) void mutateNode((n) => ({ ...n, title: t.trim() }), `שינוי שם ל"${t.trim()}"`) }} /></h1>
                : <h1 className="text-2xl sm:text-3xl font-bold break-words"><Words text={node.title} /></h1>}
              {node.tags.length > 0 && <div className="flex flex-wrap gap-1.5 mt-2" style={{ justifyContent: node.style.align === 'center' ? 'center' : node.style.align === 'left' ? 'flex-end' : undefined }}>{node.tags.map((t) => <TagChip key={t} tag={t} onClick={() => nav(`/tags/${encodeURIComponent(t)}`)} />)}</div>}
              <div className="text-xs opacity-75 mt-2">עודכן {timeAgo(node.updatedAt)} ע״י {nameOf(node.updatedBy)}</div>
            </div>
            <div className="flex flex-wrap gap-1">
              <button className={`icon-btn ${fav ? 'text-amber-600 dark:text-amber-400' : ''}`} title={fav ? 'הסרה ממועדפים' : 'הוספה למועדפים'}
                onClick={() => setPrefs({ favorites: fav ? prefs.favorites.filter((f) => f !== node.id) : [...prefs.favorites, node.id] })}>
                <Star size={20} className={fav ? 'fill-current' : ''} />
              </button>
              {live && <AlignButtons label="כותרת" value={node.style.align} onChange={(align) => void mutateNode((n) => ({ ...n, style: { ...n.style, align } }), `יישור הכותרת של "${node.title}"`)} />}
              {editMode && <>
                <button className="btn btn-primary" onClick={() => setEditor({ id: node.id, tab: 'content' })} disabled={!!lockedByOther}><Pencil size={17} />הגדרות הכרטיסייה<span className="max-sm:hidden"> (שם, אייקון, עיצוב)</span></button>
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
          {live && node.blocks.length > 1 && (
            <div className="relative mt-4">
              <button className="btn btn-soft" onClick={() => setBulkStyle((v) => !v)}><Palette size={17} />עיצוב לכל הריבועים בבת אחת</button>
              {bulkStyle && <TileStyle className="absolute top-12 right-0" title="🎨 העיצוב יחול על כל הריבועים בדף הזה" onClose={() => setBulkStyle(false)}
                onSave={(st) => { setBulkStyle(false); void blocksChange((bs) => bs.map((b) => ({ ...b, ...(st.align ? alignBlock(b, st.align) : {}), style: Object.keys(st).length ? { ...b.style, ...st } : {} })), `עיצוב כל הפריטים ב"${node.title}"`) }} />}
            </div>
          )}
          {node.blocks.length > 0 && (
            <DndContext sensors={sensors} collisionDetection={closestCenter}
              onDragEnd={(e: DragEndEvent) => { if (e.over && e.active.id !== e.over.id) void blocksChange((bs) => arrayMove(bs, bs.findIndex((x) => x.id === e.active.id), bs.findIndex((x) => x.id === e.over!.id)), `סידור פריטים ב"${node.title}"`) }}>
              <SortableContext items={node.blocks.map((b) => b.id)} strategy={node.style.blockLayout === 'list' ? verticalListSortingStrategy : rectSortingStrategy}>
                <div ref={tilesRef} className={node.style.blockLayout === 'list' ? `mt-5 ${editMode ? 'space-y-5' : 'space-y-3'}` : 'mt-5 grid pack-grid gap-x-3'}
                  style={node.style.blockLayout === 'list' ? undefined : { gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))' }}>
                  {(partial ? node.blocks.slice(0, tiles) : node.blocks).map((b) => (
                    <SortableTile key={b.id} id={b.id} disabled={!editMode}
                      className={`rise wait relative min-w-0 flex flex-col ${node.style.blockLayout !== 'list' && b.style?.span === 2 ? 'md:col-span-2' : ''}`}
                      style={{ ...(node.style.blockLayout !== 'list' && (b.style?.span ?? (WIDE_TYPES.includes(b.type) ? 'full' : 1)) === 'full' ? { gridColumn: '1 / -1' } : {}) } as CSSProperties}
                      onImages={live && b.type !== 'guide' ? (files) => void addImages(files, b) : undefined}>
                      {(handle) => <>
                        {tileEdit(b.id, handle)}
                        <div className="relative grid flex-1 min-w-0">
                        <Glow color={accentOf(b.style, typeColor(b, theme.primary))} radius={b.style?.radius ?? '.75rem'} />
                        <BlockView block={b} highlight={hl === b.id} onPatch={live ? patchBlock(b.id) : undefined}
                          onItemAction={editMode && (b.type === 'codes' || b.type === 'phones') ? codeAction(b) : undefined} />
                        <Orbit color={accentOf(b.style, typeColor(b, theme.primary))} radius={b.style?.radius ?? '.75rem'} width={b.style?.border ? Math.max(2, b.style.borderWidth ?? 2) : 2} />
                        </div>
                      </>}
                    </SortableTile>
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
          {node.blocks.length > 0 && editMode && (live ? (
            addOpen ? (
              <div className="mt-3 rounded-xl border-2 border-dashed border-black/15 dark:border-white/15 p-3">
                <div className="text-sm opacity-80 mb-2">איזה פריט להוסיף?</div>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(BLOCK_LABELS) as BlockType[]).map((t) => (
                    <button key={t} className="btn btn-soft !min-h-10 text-sm" onClick={() => {
                      setAddOpen(false)
                      void blocksChange((bs) => [...bs, newBlock(t)], `הוספת פריט ל"${node.title}"`)
                    }}>{BLOCK_ICONS[t]} {BLOCK_LABELS[t]}</button>
                  ))}
                  <button className="btn btn-soft !min-h-10 text-sm" onClick={() => setAddOpen(false)}>✕</button>
                </div>
              </div>
            ) : <button className="mt-3 w-full border-2 border-dashed border-black/15 dark:border-white/15 rounded-xl py-3 opacity-80 hover:opacity-100" onClick={() => setAddOpen(true)}>+ הוספת פריט</button>
          ) : (
            <button className="mt-3 w-full border-2 border-dashed border-black/15 dark:border-white/15 rounded-xl py-3 opacity-80 hover:opacity-100" onClick={() => setEditor({ id: node.id, tab: 'content' })}>+ הוספת פריט</button>
          ))}
          {node.blocks.length === 0 && editMode && live && !addOpen && (
            <button className="mt-4 w-full border-2 border-dashed border-black/15 dark:border-white/15 rounded-xl py-6 opacity-80 hover:opacity-100" onClick={() => setAddOpen(true)}>+ הוספת תוכן לכרטיסייה</button>
          )}
          {node.blocks.length === 0 && editMode && live && addOpen && (
            <div className="mt-3 flex flex-wrap gap-2">
              {(Object.keys(BLOCK_LABELS) as BlockType[]).map((t) => (
                <button key={t} className="btn btn-soft !min-h-10 text-sm" onClick={() => { setAddOpen(false); void blocksChange((bs) => [...bs, newBlock(t)], `הוספת פריט ל"${node.title}"`) }}>{BLOCK_ICONS[t]} {BLOCK_LABELS[t]}</button>
              ))}
            </div>
          )}
          {node.blocks.length === 0 && editMode && !live && (
            <button className="mt-4 w-full border-2 border-dashed border-black/15 dark:border-white/15 rounded-xl py-6 opacity-80 hover:opacity-100" onClick={() => setEditor({ id: node.id, tab: 'content' })}>+ הוספת תוכן לכרטיסייה</button>
          )}
        </section>
      )}

      {!nodeId && pinned.length > 0 && (
        <section>
          <h2 className="on-page font-semibold mb-2">📌 נעוצים</h2>
          <div className="flex gap-2 overflow-x-auto scrollbar-thin pb-1">
            {pinned.map((p) => (
              <Link key={p.id} to={`/n/${p.id}`} onClick={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); morphTo(e.currentTarget, `/n/${p.id}`, nav) }} className="panel shrink-0 px-4 py-2.5 shadow-sm flex items-center gap-2 hover:ring-2 ring-[var(--primary)]/40">
                <span className="text-xl">{p.icon}</span><span className="font-medium whitespace-nowrap">{p.title}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        {(kids.length > 0 || editMode) && node && <h2 className="on-page font-semibold text-lg mb-2">תתי-כרטיסיות</h2>}
        {kids.length > 0 && <CardGrid parentId={nodeId} columns={childCols} onEdit={(i, tab) => setEditor({ id: i, tab })} onMove={setMoving} />}
        {editMode && (
          <button className="mt-3 w-full sm:w-auto btn btn-soft on-page border-2 border-dashed border-black/15 dark:border-white/15" onClick={() => setEditor({ parentId: nodeId })}>
            <Plus size={18} />{nodeId ? 'הוספת תת-כרטיסייה' : 'הוספת קטגוריה ראשית'}
          </button>
        )}
        {!nodeId && kids.length === 0 && (
          <Empty icon="🗂️" text={isAdmin ? 'המאגר ריק. אפשר ליצור את התוכן ההתחלתי מהאפיון בלחיצה אחת.' : 'המאגר עדיין ריק.'}>
            {isAdmin && <button className="btn btn-primary" disabled={seeding} onClick={seed}>{seeding ? 'יוצר…' : '✨ יצירת תוכן ראשוני'}</button>}
          </Empty>
        )}
      </section>

      {node && !node.private && <Comments nodeId={node.id} />}

      {!isViewer && (clipNode || (blockClip && node)) && (
        <div className="fixed bottom-20 inset-x-0 z-40 flex justify-center px-3 pointer-events-none">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl bg-slate-900 text-white shadow-2xl ring-1 ring-white/15 p-2 max-w-full">
            {clipNode ? (
              <button className="btn btn-primary !min-h-11" onClick={() => void pasteCard()}>📋 הדבקת "{clipNode.title}" כאן</button>
            ) : (
              <button className="btn btn-primary !min-h-11" onClick={() => void pasteBlock()}>📋 הדבקת הפריט "{blockLabel}" לכרטיסייה הזו</button>
            )}
            <span className="text-xs opacity-80 hidden sm:inline">אפשר גם Ctrl+V</span>
            <button className="btn btn-soft !bg-white/10 !min-h-11" onClick={() => { setClip(null); setBlockClip(null) }} title="ביטול ההעתקה">✕ ביטול</button>
          </div>
        </div>
      )}
      {codeEdit && node && <SingleCodeEditor node={node} blockId={codeEdit.blockId} itemId={codeEdit.itemId} onClose={() => setCodeEdit(null)} />}
      {blockEdit && node && <SingleBlockEditor node={node} blockId={blockEdit} onClose={() => setBlockEdit(null)} />}
      {editor && <NodeEditor nodeId={editor.id} parentId={editor.parentId} initialTab={editor.tab} onClose={() => setEditor(null)} />}
      {movingBlock && node && <NodePicker title="לאיזו כרטיסייה להעביר?" currentId={node.id} onClose={() => setMovingBlock(null)}
        onPick={(id) => { if (id === node.id) setMovingBlock(null); else moveBlockTo(movingBlock, id) }} />}
      {moving && <MoveDialog nodeId={moving} onClose={() => setMoving(null)} />}
    </div>
  )
}

/** ריבוע שאפשר לגרור (רק במצב עריכה) – הגרירה מתחילה מכפתור הגרירה בפס */
function SortableTile({ id, disabled, className, style, onImages, children }: { id: string; disabled: boolean; className: string; style?: CSSProperties; onImages?: (files: File[]) => void; children: (handle?: Record<string, unknown>) => ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled })
  const { over, handlers } = useImageDrop((files) => onImages?.(files), !!onImages)
  return (
    <div ref={(el) => { setNodeRef(el); reveal(el) }} {...handlers} className={`${className} ${over ? 'ring-4 ring-[var(--primary)] rounded-xl' : ''}`} style={{ ...style, transform: CSS.Translate.toString(transform), transition, zIndex: isDragging ? 30 : undefined, opacity: isDragging ? .85 : undefined }}>
      {children(disabled ? undefined : { ...attributes, ...listeners })}
    </div>
  )
}

/** עיצובים מוכנים: רקע, טקסט, מסגרת */
const PALETTES = [
  ['#ffffff', '#111827', '#cbd5e1'], ['#eef2ff', '#312e81', '#818cf8'], ['#ecfdf5', '#064e3b', '#34d399'], ['#fffbeb', '#78350f', '#fbbf24'],
  ['#fef2f2', '#7f1d1d', '#f87171'], ['#1e293b', '#f8fafc', '#475569'], ['#4338ca', '#ffffff', '#312e81'], ['#047857', '#ffffff', '#064e3b'],
] as const

/** עיצוב ריבוע: רקע, צבע טקסט, מסגרת, עובי ועיגול פינות – נשמר בלחיצה על "שמירה" */
function TileStyle(p: TileStyleProps) {
  // בפלאפון החלון נפתח מלמטה ברוחב המסך, אחרת הוא נחתך
  return useWidth() < 640 ? createPortal(
    <>
      <div className="fixed inset-0 z-50 bg-black/40 fade-in" onClick={p.onClose} />
      <TileStyleForm {...p} className="fixed inset-x-2 bottom-2 !w-auto max-h-[85dvh] overflow-y-auto overscroll-contain dialog-in !z-50" />
    </>, document.body,
  ) : <TileStyleForm {...p} />
}

interface TileStyleProps { block?: Block; onSave: (st: NonNullable<Block['style']>) => void; onClose: () => void; className?: string; title?: string }

function TileStyleForm({ block, onSave, onClose, className, title }: TileStyleProps) {
  const [st, setSt] = useState<NonNullable<Block['style']>>({ ...(block?.style || {}) })
  const card = useBackdrop()
  const shown = textOn(st.color, st.bg, block?.type === 'code' && !st.bg ? '#0f172a' : card)
  const set = (p: Partial<NonNullable<Block['style']>>) => setSt((x) => ({ ...x, ...p }))
  return (
    <div className={`${className ?? 'absolute top-full mt-1 right-0'} z-30 w-[min(340px,calc(100vw-2rem))] panel shadow-2xl ring-1 ring-black/10 dark:ring-white/10 p-4 space-y-3`} onClick={(e) => e.stopPropagation()}>
      {title && <div className="font-semibold">{title}</div>}
      <div className="rounded-lg p-3 text-sm font-medium" style={{ background: st.bg || undefined, color: shown, border: st.border ? `${st.borderWidth ?? 2}px solid ${st.border}` : '1px dashed rgb(128 128 128 / .4)', borderRadius: st.radius ?? 12 }}>תצוגה מקדימה</div>
      {st.color && shown !== st.color && <div className="text-xs" role="status">הצבע שבחרתם לא נקרא טוב על הרקע הזה, לכן הוא יוצג בגוון קריא יותר.</div>}
      <AlignButtons label="יישור" value={st.align} onChange={(align) => set({ align })} />
      <div className="flex flex-wrap gap-2" role="group" aria-label="עיצובים מוכנים">
        {PALETTES.map(([bg, color, border]) => (
          <button key={bg} type="button" aria-label={`עיצוב מוכן ${bg}`} title="עיצוב מוכן" onClick={() => set({ bg, color, border })}
            className="h-9 w-9 rounded-lg font-bold hover:scale-110 transition" style={{ background: bg, color, border: `2px solid ${border}` }}>א</button>
        ))}
      </div>
      <ColorField label="רקע" value={st.bg} onChange={(bg) => set({ bg: bg || undefined })} />
      <ColorField label="צבע טקסט" value={st.color} onChange={(color) => set({ color: color || undefined })} />
      <ColorField label="מסגרת" value={st.border} onChange={(border) => set({ border: border || undefined })} />
      {st.border && <Range label="עובי מסגרת" value={st.borderWidth ?? 2} min={1} max={8} unit="px" onChange={(borderWidth) => set({ borderWidth })} />}
      <Range label="עיגול פינות" value={st.radius ?? 12} min={0} max={32} unit="px" onChange={(radius) => set({ radius })} />
      <div className="flex gap-2 justify-end pt-1">
        <button className="btn btn-soft" onClick={() => onSave({})} title="חזרה לעיצוב הרגיל">איפוס</button>
        <button className="btn btn-soft" onClick={onClose}>ביטול</button>
        <button className="btn btn-primary" onClick={() => onSave(st)}>שמירה</button>
      </div>
    </div>
  )
}
