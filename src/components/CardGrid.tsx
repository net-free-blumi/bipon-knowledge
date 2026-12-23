/**
 * גריד כרטיסיות עם גרירה ושחרור (עכבר + מגע):
 *  – גרירה לצד כרטיסייה אחרת → שינוי סדר
 *  – גרירה למרכז כרטיסייה אחרת → העברה לתוכה (הופכת לתת-כרטיסייה)
 *  – גרירה לפס "העבר אל" שמופיע למעלה בזמן גרירה → העברה לרמה עליונה יותר
 *  – ידית שינוי גודל בפינת הכרטיסייה (מצב עריכה)
 */
import { useMemo, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import {
  DndContext, DragOverlay, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, pointerWithin,
  type DragEndEvent, type DragMoveEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { useNavigate } from 'react-router-dom'
import { ClipboardCopy, Copy, Eye, EyeOff, FolderInput, GripVertical, Lock, MoreVertical, Palette, Pencil, Pin, Star, Trash2 } from 'lucide-react'
import BlockView from './BlockView'
import { setClip } from '../lib/clip'
import { NodeIcon } from './ui'
import { BG_MAX, ICON_MAX, firstImage, resizeImage } from '../lib/image'
import type { KNode } from '../lib/types'
import { useStore } from '../state/store'
import { useAuth } from '../state/auth'
import { InlineText } from './Inline'
import { AlignButtons } from './Img'
import { childrenOf, pathTo } from '../lib/tree'
import { duplicateOps, moveOps, reorderOps, softDeleteOps, updateNodeOp } from '../lib/ops'
import { useCols, usePackedGrid, useWidth } from './hooks'
import { legible, textOn } from '../lib/contrast'
import { useCardColor } from './surface'
import { Glow, Orbit, accentOf, cardColorOf, morphTo, reveal, tilt } from './Fx'
import { revealElement } from '../lib/util'
import { askConfirm } from './Dialogs'

type Zone = 'before' | 'after' | 'into'

/** מיקום האצבע/העכבר הנוכחי בזמן גרירה */
function pointerOf(e: DragMoveEvent | DragEndEvent): { x: number; y: number } | null {
  const ev = e.activatorEvent as (PointerEvent & TouchEvent) | null
  if (!ev) return null
  const t = ev.touches?.[0] ?? ev.changedTouches?.[0]
  const x0 = t ? t.clientX : ev.clientX
  const y0 = t ? t.clientY : ev.clientY
  return { x: x0 + e.delta.x, y: y0 + e.delta.y }
}
const SHADOWS = { none: 'none', sm: '0 1px 2px rgb(15 23 42 / .06), 0 4px 12px rgb(15 23 42 / .05)', md: '0 6px 16px rgb(0 0 0 / .12)', lg: '0 14px 34px rgb(0 0 0 / .2)' }

export default function CardGrid({ parentId, onEdit, onMove, columns }: {
  parentId: string | null
  onEdit: (id: string, tab?: 'content' | 'details' | 'design') => void
  onMove: (id: string) => void
  columns?: number
}) {
  const { nodes, editMode, change, toast, theme } = useStore()
  const items = useMemo(() => childrenOf(nodes, parentId), [nodes, parentId])
  const cols = useCols(columns)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [target, setTarget] = useState<{ id: string; zone: Zone } | null>(null)
  // כרטיסייה שמציגה את התוכן שלה יכולה להיות ארוכה מאוד; השכנות שלה לא צריכות להימתח איתה
  const packed = items.some((n) => n.style.showContent && n.blocks.length > 0)
  const gridRef = usePackedGrid<HTMLDivElement>(packed, theme.gap)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  )
  const ancestors = useMemo(() => (parentId ? pathTo(nodes, parentId) : []), [nodes, parentId])

  const zoneOf = (e: DragMoveEvent | DragEndEvent): Zone | null => {
    const over = e.over
    if (!over || String(over.id).startsWith('crumb:')) return null
    const pt = pointerOf(e)
    if (!pt) return null
    const cx = pt.x
    const cy = pt.y
    const o = over.rect
    const rx = (cx - o.left) / o.width
    const ry = (cy - o.top) / o.height
    if (rx > 0.25 && rx < 0.75 && ry > 0.2 && ry < 0.8) return 'into'
    return rx > 0.5 ? 'before' : 'after' // RTL: צד ימין = לפני
  }

  const onStart = (e: DragStartEvent) => setActiveId(String(e.active.id))
  const onMoveEv = (e: DragMoveEvent) => {
    const z = zoneOf(e)
    const id = e.over ? String(e.over.id) : ''
    if (!id || id === e.active.id) return setTarget(id.startsWith('crumb:') ? { id, zone: 'into' } : null)
    setTarget(z ? { id, zone: z } : null)
  }
  const onEnd = async (e: DragEndEvent) => {
    const aid = String(e.active.id)
    const overId = e.over ? String(e.over.id) : ''
    const zone = zoneOf(e)
    setActiveId(null)
    setTarget(null)
    if (!overId || overId === aid) return
    const node = nodes.get(aid)!
    if (overId.startsWith('crumb:')) {
      const dest = overId.slice(6) || null
      const ops = moveOps(nodes, aid, dest)
      if (typeof ops === 'string') return toast(ops, 'err')
      await change(ops, `העברת "${node.title}"`, 'move')
      return
    }
    if (zone === 'into') {
      const ops = moveOps(nodes, aid, overId)
      if (typeof ops === 'string') return toast(ops, 'err')
      await change(ops, `העברת "${node.title}" אל "${nodes.get(overId)?.title}"`, 'move')
      return
    }
    const list = items.filter((n) => n.id !== aid)
    const idx = list.findIndex((n) => n.id === overId)
    list.splice(zone === 'after' ? idx + 1 : idx, 0, node)
    await change(reorderOps(list), 'שינוי סדר כרטיסיות', 'reorder')
  }

  const resize = async (n: KNode, colSpan: number, rowSpan: number) => {
    if (colSpan === (n.style.colSpan || 1) && rowSpan === (n.style.rowSpan || 1)) return
    await change([updateNodeOp(n, { ...n, style: { ...n.style, colSpan, rowSpan } })], `שינוי גודל "${n.title}"`, 'design')
  }

  const active = activeId ? nodes.get(activeId) : null

  return (
    <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={onStart} onDragMove={onMoveEv} onDragEnd={onEnd} onDragCancel={() => { setActiveId(null); setTarget(null) }}>
      {activeId && (
        <div className="fixed top-16 inset-x-2 sm:inset-x-auto sm:right-1/2 sm:translate-x-1/2 z-50 flex flex-wrap gap-2 p-2 rounded-xl on-card shadow-2xl border-2 border-dashed border-[var(--primary)]">
          <span className="text-sm opacity-80 self-center">העברה אל:</span>
          <CrumbDrop id="crumb:" label="🏠 דף הבית" active={target?.id === 'crumb:'} />
          {ancestors.slice(0, -1).map((a) => <CrumbDrop key={a.id} id={`crumb:${a.id}`} label={`${a.icon} ${a.title}`} active={target?.id === `crumb:${a.id}`} />)}
          <span className="text-xs opacity-75 self-center">או שחררו במרכז כרטיסייה כדי להכניס אותה לתוכה</span>
        </div>
      )}
      <div ref={gridRef} className={`grid ${packed ? 'pack-grid' : ''}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: theme.gap, gridAutoRows: `minmax(${theme.cardMinHeight}px, auto)`, gridAutoFlow: 'dense' }}>
        {items.map((n) => (
          <Card key={n.id} node={n} cols={cols} packed={packed} gridRef={gridRef} editMode={editMode} dragging={activeId === n.id}
            target={target?.id === n.id ? target.zone : null} onEdit={onEdit} onMove={onMove} onResize={resize} />
        ))}
      </div>
      <DragOverlay>{active && <CardFace node={active} overlay />}</DragOverlay>
    </DndContext>
  )
}

function CrumbDrop({ id, label, active }: { id: string; label: string; active: boolean }) {
  const { setNodeRef } = useDroppable({ id })
  return <div ref={setNodeRef} className={`px-3 py-2 rounded-lg text-sm font-medium border-2 ${active ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]' : 'border-black/10 dark:border-white/10'}`}>{label}</div>
}

function CardFace({ node, overlay, accent, onRename }: { node: KNode; overlay?: boolean; accent?: string; onRename?: (t: string) => void }) {
  const { nodes, theme, locks, prefs } = useStore()
  const st = node.style
  const kids = childrenOf(nodes, node.id).length
  const lock = locks[node.id]
  const lockActive = lock && lock.expiresAt > Date.now()
  const fav = prefs.favorites.includes(node.id)
  const card = useCardColor()
  // מעל תמונה יש הכהיה, לכן הטקסט נבדק מול רקע כהה
  const color = st.bgImage ? legible(st.color || '#ffffff', '#2b2b2b') : textOn(st.color, st.bg, card) ?? 'var(--card-fg)'
  const preview = node.blocks.find((b) => b.type === 'code' || b.type === 'copy')
  const info = [kids && (kids === 1 ? 'תת-כרטיסייה אחת' : `${kids} תתי-כרטיסיות`), node.blocks.length && (node.blocks.length === 1 ? 'פריט אחד' : `${node.blocks.length} פריטים`)].filter(Boolean).join(' · ')
  return (
    <div data-own-color={st.bg || st.bgImage || st.color ? '' : undefined} className="h-full w-full flex flex-col justify-between relative overflow-hidden"
      style={{
        background: st.bgImage
          ? `linear-gradient(to bottom, rgb(0 0 0 / 0) 0%, rgb(0 0 0 / .05) 30%, rgb(0 0 0 / .78) 58%, rgb(0 0 0 / .9) 100%), url("${st.bgImage}") center top / cover no-repeat`
          : st.bg || card,
        color,
        borderRadius: st.radius ?? theme.radius,
        border: node.private ? '3px dashed #f59e0b' : st.border ? `2px solid ${st.border}` : '1px solid var(--line)',
        boxShadow: SHADOWS[overlay ? 'lg' : st.shadow || theme.shadow],
        padding: st.padding ?? 16,
        textAlign: st.align,
        alignItems: st.align === 'center' ? 'center' : st.align === 'left' ? 'flex-end' : 'flex-start',
      }}>
      {node.private && (
        <div className="absolute top-0 inset-x-0 bg-amber-400 text-amber-950 text-[11px] font-bold text-center py-0.5">🔒 מנהלים בלבד – עובדים לא רואים</div>
      )}
      <div style={accent && !st.bg && !st.bgImage ? { background: `color-mix(in srgb, ${accent} 18%, transparent)` } : undefined} className={`card-icon text-3xl leading-none mb-3 relative w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${node.private ? 'mt-4' : ''} ${st.bgImage ? 'bg-black/55 backdrop-blur-sm shadow-lg ring-1 ring-white/20' : st.bg ? 'bg-[color-mix(in_srgb,currentColor_14%,transparent)]' : 'bg-[var(--primary)]/10 dark:bg-white/10'}`}><NodeIcon node={node} size={40} /></div>
      <div className="min-w-0 w-full" style={st.bgImage ? { textShadow: '0 1px 3px rgb(0 0 0 / .9)' } : undefined}>
        {onRename
          ? <div className="font-semibold leading-tight" style={{ fontSize: st.titleSize ?? 18 }} onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
              <InlineText value={node.title} placeholder="שם" onSave={(t) => { if (t.trim()) onRename(t.trim()) }} /></div>
          : <div className="font-semibold leading-tight break-words" style={{ fontSize: st.titleSize ?? 18 }}>{node.title}</div>}
        {preview && !st.showContent && (preview.type === 'code'
          ? <div className="mt-1.5 truncate"><bdi dir="ltr" className="font-mono text-sm rounded-md px-1.5 py-0.5 bg-[color-mix(in_srgb,currentColor_9%,transparent)]">{preview.content}</bdi></div>
          : <div dir="auto" className="text-sm opacity-80 truncate mt-1">{preview.content}</div>)}
        {st.showContent && node.blocks.length > 0 && (
          <div className={`mt-2 space-y-2 w-full text-start cursor-auto on-card rounded-xl ${st.bg || st.bgImage ? 'p-2' : ''}`} style={{ textShadow: 'none' }} onClick={(e) => e.stopPropagation()}>
            {node.blocks.map((b) => <BlockView key={b.id} block={b} />)}
          </div>
        )}
        <div className="text-xs mt-1 flex flex-wrap items-center gap-1.5" style={{ justifyContent: st.align === 'center' ? 'center' : st.align === 'left' ? 'flex-end' : undefined }}>
          {info && <span className="opacity-75">{info}</span>}
          {node.pinned && <Pin size={13} className="opacity-80" />}
          {fav && <Star size={13} className="fill-current opacity-80" />}
          {lockActive && <span className="flex items-center gap-1 bg-amber-400 text-amber-950 rounded-full px-1.5 py-0.5"><Lock size={11} />{lock.name.split(' ')[0]}</span>}
        </div>
      </div>
    </div>
  )
}

function Card({ node, cols, packed, gridRef, editMode, dragging, target, onEdit, onMove, onResize }: {
  node: KNode; cols: number; packed: boolean; gridRef: React.RefObject<HTMLDivElement | null>; editMode: boolean; dragging: boolean; target: Zone | null
  onEdit: (id: string, tab?: 'content' | 'details' | 'design') => void; onMove: (id: string) => void
  onResize: (n: KNode, c: number, r: number) => void
}) {
  const nav = useNavigate()
  const { nodes, change, prefs, setPrefs, theme, toast } = useStore()
  const { actor, isAdmin } = useAuth()
  const drag = useDraggable({ id: node.id, disabled: !editMode })
  const drop = useDroppable({ id: node.id, disabled: !editMode })
  const [menu, setMenu] = useState(false)
  const phone = useWidth() < 640
  const accent = node.style.border || node.style.bg || cardColorOf(node.id)
  const [imgDrop, setImgDrop] = useState(false)
  const [preview, setPreview] = useState<{ c: number; r: number } | null>(null)
  // בטלפון כרטיסייה שמציגה תוכן מקבלת את כל הרוחב, אחרת התוכן נדחס
  const full = phone && node.style.showContent && node.blocks.length > 0 && !preview
  const colSpan = full ? cols : Math.min(preview?.c ?? node.style.colSpan ?? 1, cols)
  const rowSpan = preview?.r ?? node.style.rowSpan ?? 1

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const grid = gridRef.current
    if (!grid) return
    const colW = grid.clientWidth / cols
    const rowH = theme.cardMinHeight + theme.gap
    const sx = e.clientX, sy = e.clientY
    const c0 = node.style.colSpan || 1, r0 = node.style.rowSpan || 1
    let cur = { c: c0, r: r0 }
    const mv = (ev: PointerEvent) => {
      cur = {
        c: Math.max(1, Math.min(cols, c0 + Math.round((sx - ev.clientX) / colW))), // RTL: גרירה שמאלה = רחב יותר
        r: Math.max(1, Math.min(6, r0 + Math.round((ev.clientY - sy) / rowH))),
      }
      setPreview(cur)
    }
    const up = () => {
      window.removeEventListener('pointermove', mv)
      window.removeEventListener('pointerup', up)
      setPreview(null)
      onResize(node, cur.c, cur.r)
    }
    window.addEventListener('pointermove', mv)
    window.addEventListener('pointerup', up)
  }

  const fav = prefs.favorites.includes(node.id)
  const act = async (fn: () => Promise<unknown> | void) => { setMenu(false); await fn() }

  // בפלאפון התפריט נפתח כחלון תחתון ברוחב המסך (ליד הכרטיסייה הוא נחתך מחוץ למסך)
  const menuItems = (
    <>
      <MenuItem icon={<Pencil size={16} />} label="עריכת תוכן" on={() => act(() => onEdit(node.id, 'content'))} />
      <MenuItem icon={<Palette size={16} />} label="עיצוב וגודל" on={() => act(() => onEdit(node.id, 'design'))} />
      <MenuItem icon={<Pencil size={16} />} label="שם, אייקון ותגיות" on={() => act(() => onEdit(node.id, 'details'))} />
      <div className="px-3 py-1.5"><AlignButtons label="יישור" value={node.style.align} onChange={(align) => act(async () => { await change([updateNodeOp(node, { ...node, style: { ...node.style, align } })], `יישור "${node.title}"`, 'design') })} /></div>
      <MenuItem icon={<FolderInput size={16} />} label="העברה לקטגוריה…" on={() => act(() => onMove(node.id))} />
      <MenuItem icon={node.style.showContent ? <EyeOff size={16} /> : <Eye size={16} />} label={node.style.showContent ? 'הסתרת התוכן מהכרטיס' : 'הצגת התוכן על הכרטיס'} on={() => act(() => change([updateNodeOp(node, { ...node, style: { ...node.style, showContent: !node.style.showContent } })], `${node.style.showContent ? 'הסתרת' : 'הצגת'} התוכן על הכרטיס "${node.title}"`, 'design'))} />
      <MenuItem icon={<ClipboardCopy size={16} />} label="העתקה (להדבקה בקטגוריה אחרת)" on={() => act(() => { setClip(node.id); toast(`"${node.title}" הועתק ✓ היכנסו לקטגוריה הרצויה ולחצו על "הדבקה" בפס שלמטה במסך`, 'info') })} />
      <MenuItem icon={<Copy size={16} />} label="שכפול" on={() => act(async () => {
        const ops = duplicateOps(nodes, node.id, actor!.email)
        const r = await change(ops, `שכפול "${node.title}"`, 'duplicate')
        if (r !== 'error' && isAdmin) revealElement(`c-${ops[0].id}`)
      })} />
      <MenuItem icon={<Pin size={16} />} label={node.pinned ? 'ביטול נעיצה' : 'נעיצה לכולם'} on={() => act(() => change([updateNodeOp(node, { ...node, pinned: !node.pinned })], `${node.pinned ? 'ביטול נעיצת' : 'נעיצת'} "${node.title}"`, 'pin'))} />
      <MenuItem icon={<Star size={16} />} label={fav ? 'הסרה ממועדפים' : 'הוספה למועדפים'} on={() => act(() => setPrefs({ favorites: fav ? prefs.favorites.filter((f) => f !== node.id) : [...prefs.favorites, node.id] }))} />
      <MenuItem danger icon={<Trash2 size={16} />} label="מחיקה" on={() => act(async () => {
        if (await askConfirm(`למחוק את "${node.title}"?`, { message: 'גם כל מה שבתוכה יימחק. אפשר לשחזר מסל המחזור.', okText: 'כן, למחוק', danger: true })) await change(softDeleteOps(nodes, node.id), `מחיקת "${node.title}"`, 'delete')
      })} />
    </>
  )

  return (
    <div id={`c-${node.id}`} ref={(el) => { drop.setNodeRef(el); drag.setNodeRef(el); reveal(el) }}
      className={`rise wait relative group min-w-0 ${packed ? 'flex' : ''} transition-[outline] ${dragging ? 'opacity-30' : ''} ${target === 'into' ? 'outline-4 outline-dashed outline-[var(--primary)] outline-offset-2 rounded-[var(--radius)]' : ''}`}
      style={{ gridColumn: `span ${colSpan}`, ...(packed ? { minHeight: rowSpan * theme.cardMinHeight + (rowSpan - 1) * theme.gap } : { gridRow: `span ${rowSpan}` }) } as CSSProperties}
      onDragOver={(e) => { if (editMode && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setImgDrop(true) } }}
      onDragLeave={() => setImgDrop(false)}
      onDrop={async (e) => {
        const f = editMode ? firstImage(e.dataTransfer) : undefined
        setImgDrop(false)
        if (!f) return
        e.preventDefault()
        // שחרור על החלק העליון (איפה שהאייקון) = אייקון; בשאר הכרטיס = רקע
        const r = e.currentTarget.getBoundingClientRect()
        const asIcon = e.clientY - r.top < 70
        try {
          const data = asIcon ? await resizeImage(f, ICON_MAX.side, ICON_MAX.bytes) : await resizeImage(f, BG_MAX.side, BG_MAX.bytes)
          await change([updateNodeOp(node, asIcon ? { ...node, iconImage: data } : { ...node, style: { ...node.style, bgImage: data } })], `${asIcon ? 'אייקון' : 'רקע'} מתמונה ל"${node.title}"`, 'design')
        } catch (err) { toast((err as Error).message, 'err') }
      }}>
      {imgDrop && <div className="absolute inset-0 z-20 rounded-[var(--radius)] border-4 border-dashed border-[var(--primary)] bg-[var(--primary)]/20 flex flex-col items-center justify-center text-sm font-bold text-white pointer-events-none" style={{ textShadow: '0 1px 3px #000' }}><span>⬆ למעלה = אייקון</span><span>באמצע/למטה = רקע</span></div>}
      {target === 'before' && <div className="absolute -right-2 top-0 bottom-0 w-1 rounded bg-[var(--primary)] z-10" />}
      {target === 'after' && <div className="absolute -left-2 top-0 bottom-0 w-1 rounded bg-[var(--primary)] z-10" />}
      <div role="link" tabIndex={0} className={`block w-full min-w-0 ${packed ? '' : 'h-full'} text-start relative rounded-[var(--radius)] cursor-pointer ${node.style.showContent || editMode ? '' : 'tilt'} focus-visible:outline-2 focus-visible:outline-[var(--primary)]`}
        {...(node.style.showContent || editMode ? {} : tilt)} style={{ borderRadius: node.style.radius, '--accent': accent } as CSSProperties}
        onClick={(e) => (editMode ? nav(`/n/${node.id}`) : morphTo(e.currentTarget, `/n/${node.id}`, nav))} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) nav(`/n/${node.id}`) }}>
        <Glow color={accent} radius={node.style.radius ?? theme.radius} />
        <CardFace node={node} accent={accent} onRename={editMode && isAdmin ? (t) => void change([updateNodeOp(node, { ...node, title: t })], `שינוי שם ל"${t}"`, 'edit') : undefined} />
        <Orbit color={accentOf(node.style, accent)} radius={node.style.radius ?? theme.radius} width={node.style.border ? 3 : 2.5} />
      </div>
      {editMode && (
        <>
          <div className="absolute top-1.5 left-1.5 flex gap-1">
            <button {...drag.listeners} {...drag.attributes} className="icon-btn !w-10 !h-10 bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-white cursor-grab touch-none shadow" aria-label="גרירה"><GripVertical size={19} /></button>
            <button className="icon-btn !w-10 !h-10 bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-white shadow" onClick={() => setMenu((m) => !m)} aria-label="פעולות"><MoreVertical size={19} /></button>
          </div>
          <div onPointerDown={startResize} title="גררו לשינוי גודל"
            className="absolute bottom-1 left-1 w-6 h-6 cursor-nesw-resize touch-none rounded-md bg-white/90 dark:bg-slate-900/90 shadow flex items-center justify-center text-slate-700 dark:text-white text-xs select-none">⤡</div>
          {preview && <div className="absolute inset-0 flex items-center justify-center text-lg font-bold bg-black/30 text-white rounded-[var(--radius)] pointer-events-none">{preview.c}×{preview.r}</div>}
        </>
      )}
      {menu && (phone ? createPortal(
        <>
          <div className="fixed inset-0 z-50 bg-black/40" onClick={() => setMenu(false)} />
          <div className="fixed inset-x-2 bottom-2 z-50 max-h-[85dvh] overflow-y-auto overscroll-contain dialog-in panel shadow-2xl p-2 safe-bottom border border-black/10 dark:border-white/10">
            <div className="px-3 py-2 font-semibold truncate">{node.title}</div>
            {menuItems}
          </div>
        </>, document.body,
      ) : (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setMenu(false)} />
          <div className="absolute top-11 left-1.5 z-50 w-52 drop-in panel shadow-2xl p-1 text-sm border border-black/10 dark:border-white/10">
            {menuItems}
          </div>
        </>
      ))}
    </div>
  )
}

function MenuItem({ icon, label, on, danger }: { icon: React.ReactNode; label: string; on: () => void; danger?: boolean }) {
  return (
    <button onClick={on} className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-right ${danger ? 'text-danger' : ''}`}>
      {icon}{label}
    </button>
  )
}
