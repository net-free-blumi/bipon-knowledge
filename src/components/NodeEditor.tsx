/**
 * עורך כרטיסייה: פרטים, תוכן (בלוקים) ועיצוב.
 * בעת פתיחה לעריכה נלקחת נעילה בענן על הכרטיסייה הזו בלבד.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { DndContext, closestCenter, PointerSensor, TouchSensor, KeyboardSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, verticalListSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { Lock, Plus } from 'lucide-react'
import type { Block, BlockType, CodeItem, KNode } from '../lib/types'
import { useStore } from '../state/store'
import { useAuth } from '../state/auth'
import { acquireLock, setPresenceWhere } from '../lib/realtime'
import { makeNode } from '../lib/data'
import { createNodeOp, newTagOps, updateNodeOp, allTagsOf } from '../lib/ops'
import { nextOrder } from '../lib/tree'
import { uid, formatTime } from '../lib/util'
import { Modal, EmojiPicker, ColorField, Range, Field, NodeIcon } from './ui'
import { BG_MAX, ICON_MAX, firstImage, resizeImage } from '../lib/image'
import { TagInput } from './TagInput'
import { askConfirm } from './Dialogs'
import { useNavigate } from 'react-router-dom'
import { setBlockClip, useBlockClip } from '../lib/clip'
import BlockEditor, { defaultClick } from './BlockEditor'
import { BLOCK_ICONS, BLOCK_LABELS } from './BlockView'

type Tab = 'content' | 'details' | 'design'

export default function NodeEditor({ nodeId, parentId, onClose, initialTab = 'content' }: {
  nodeId?: string; parentId?: string | null; onClose: () => void; initialTab?: Tab
}) {
  const { nodes, tags, change, pending, toast } = useStore()
  const { actor, isAdmin } = useAuth()
  const nav = useNavigate()
  const original = nodeId ? nodes.get(nodeId) : undefined
  const isNew = !original
  const [draft, setDraft] = useState<KNode>(() =>
    original ? structuredClone(original) : makeNode({
      parentId: parentId ?? null, title: '', order: nextOrder(nodes, parentId ?? null),
      private: parentId ? !!nodes.get(parentId)?.private : false,
    }, actor!))
  const [tab, setTab] = useState<Tab>(isNew ? 'details' : initialTab)
  const [lockState, setLockState] = useState<'pending' | 'ok' | 'denied'>(isNew ? 'ok' : 'pending')
  const [holder, setHolder] = useState('')
  const [saving, setSaving] = useState(false)
  const releaseRef = useRef<(() => Promise<void>) | null>(null)

  useEffect(() => {
    if (isNew || !actor) return
    let alive = true
    void acquireLock(nodeId!, { uid: actor.uid, name: actor.name, email: actor.email }).then((r) => {
      if (!alive) { if (r.ok) void r.release(); return }
      if (r.ok) { releaseRef.current = r.release; setLockState('ok'); setPresenceWhere(actor.uid, location.pathname, nodeId!) }
      else { setLockState('denied'); setHolder(r.holder?.name || 'עובד אחר') }
    }).catch(() => { if (alive) { setLockState('denied'); setHolder('?') } })
    return () => {
      alive = false
      void releaseRef.current?.()
      setPresenceWhere(actor.uid, location.pathname, null)
    }
  }, [isNew, nodeId, actor])

  const pendingHere = useMemo(() => pending.filter((p) => p.ops.some((o) => o.id === nodeId)), [pending, nodeId])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const set = (p: Partial<KNode>) => setDraft((d) => ({ ...d, ...p }))
  const setStyle = (p: Partial<KNode['style']>) => setDraft((d) => ({ ...d, style: { ...d.style, ...p } }))
  const blockClip = useBlockClip()
  const freshCopy = (b: Block): Block => ({
    ...structuredClone(b), id: uid(),
    ...(b.items ? { items: b.items.map((x) => ({ ...x, id: uid() })) } : {}),
    ...(b.rows ? { rows: b.rows.map((x) => ({ ...x, id: uid() })) } : {}),
  })
  const pasteBlock = () => {
    if (!blockClip) return
    if (blockClip.private && !draft.private) { toast('אי אפשר להדביק פריט מהאזור של המנהלים בכרטיסייה שכל העובדים רואים', 'err'); return }
    setBlocks((bs) => [...bs, freshCopy(blockClip.block)])
    toast('הפריט הודבק למטה ✓ (לא לשכוח ללחוץ שמירה)')
  }
  const setBlocks = (fn: (b: Block[]) => Block[]) => setDraft((d) => ({ ...d, blocks: fn(d.blocks) }))
  const addBlock = (type: BlockType) => setBlocks((b) => [...b, {
    id: uid(), type, content: '', tags: [], onClick: defaultClick(type),
    ...(type === 'codes' || type === 'phones' ? { items: [{ id: uid(), title: '', code: '', note: '' }] } : {}),
  }])

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return
    setBlocks((b) => arrayMove(b, b.findIndex((x) => x.id === e.active.id), b.findIndex((x) => x.id === e.over!.id)))
  }

  const dirty = isNew || JSON.stringify(original) !== JSON.stringify(draft)

  const save = async () => {
    if (!draft.title.trim()) { toast('חובה לתת שם לכרטיסייה', 'err'); setTab('details'); return }
    if (!dirty) { onClose(); return }
    setSaving(true)
    const ops = [
      ...newTagOps(allTagsOf(draft), tags),
      isNew ? createNodeOp(draft) : updateNodeOp(original!, draft),
    ]
    const r = await change(ops, isNew ? `יצירת "${draft.title}"` : `עריכת "${draft.title}"`, isNew ? 'create' : 'edit')
    setSaving(false)
    if (r !== 'error') onClose()
  }

  const readOnly = lockState !== 'ok'

  return (
    <Modal open onClose={onClose} wide
      title={<span className="flex items-center gap-2">{draft.icon} {isNew ? 'כרטיסייה חדשה' : `עריכת ${original!.title}`}</span>}
      footer={<>
        {!isAdmin && !readOnly && <span className="text-xs opacity-70 self-center ml-auto">השינוי יישלח לאישור המנהל</span>}
        <button className="btn btn-soft" onClick={onClose}>ביטול</button>
        <button className="btn btn-primary" disabled={readOnly || saving} onClick={save}>
          {saving ? 'שומר…' : isAdmin ? 'שמירה' : 'שליחה לאישור'}
        </button>
      </>}>
      {lockState === 'pending' && <div className="mb-3 text-sm opacity-70">בודק נעילה…</div>}
      {lockState === 'denied' && (
        <div className="mb-3 p-3 rounded-xl bg-amber-100 text-amber-900 flex items-center gap-2">
          <Lock size={18} /> {holder} עורך את הכרטיסייה הזו כרגע. אפשר לצפות, ואפשר לערוך אחרי שישחרר.
        </div>
      )}
      {pendingHere.length > 0 && (
        <div className="mb-3 p-3 rounded-xl bg-sky-100 text-sky-900 text-sm">
          יש {pendingHere.length} הצעות ממתינות לאישור על הכרטיסייה הזו ({pendingHere.map((p) => `${p.authorName}, ${formatTime(p.createdAt)}`).join(' · ')}).
        </div>
      )}
      <div className="flex gap-1 mb-4 p-1 rounded-xl bg-black/5 dark:bg-white/5 w-fit">
        {(['content', 'details', 'design'] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`px-4 py-1.5 rounded-lg text-sm font-medium ${tab === t ? 'bg-[var(--card)] shadow' : 'opacity-70'}`}>
            {t === 'content' ? 'תוכן' : t === 'details' ? 'פרטים ותגיות' : 'עיצוב'}
          </button>
        ))}
      </div>

      <fieldset disabled={readOnly} className="min-w-0">
        {tab === 'details' && (
          <div className="space-y-4">
            <Field label="שם הכרטיסייה"><input className="input text-lg" autoFocus value={draft.title} onChange={(e) => set({ title: e.target.value })} /></Field>
            <div><div className="text-sm mb-1 opacity-80">אייקון</div><EmojiPicker value={draft.icon} onChange={(icon) => set({ icon, iconImage: undefined })} /></div>
            <ImagePick label="או תמונה כאייקון" value={draft.iconImage} max={ICON_MAX} preview={<NodeIcon node={draft} size={48} />} onChange={(iconImage) => set({ iconImage })} />
            <div><div className="text-sm mb-1 opacity-80">תגיות</div><TagInput value={draft.tags} onChange={(t) => set({ tags: t })} /></div>
            {isAdmin && isNew && !draft.parentId && (
              <label className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-400/30">
                <input type="checkbox" checked={!!draft.private} onChange={(e) => set({ private: e.target.checked })} className="w-5 h-5 mt-0.5 accent-[var(--primary)]" />
                <span><b>🔒 אזור נעול – מנהלים בלבד</b><br /><span className="text-sm opacity-80">עובדים לא יראו את הכרטיסייה הזו ואת כל מה שבתוכה (נאכף בשרת). מתאים לסיסמאות, פרטי בנק וקודי אזעקה.</span></span>
              </label>
            )}
            {draft.private && !(isNew && !draft.parentId) && <div className="text-sm p-2 rounded-lg bg-amber-50 dark:bg-amber-500/10">🔒 הכרטיסייה נמצאת באזור הנעול – רק מנהלים רואים אותה.</div>}
            <label className="flex items-center gap-2"><input type="checkbox" checked={draft.pinned} onChange={(e) => set({ pinned: e.target.checked })} className="w-5 h-5 accent-[var(--primary)]" /> 📌 נעיצה בדף הבית לכל העובדים</label>
          </div>
        )}

        {tab === 'content' && (
          <div className="space-y-3">
            {draft.blocks.length > 1 && <BulkColors blocks={draft.blocks} onApply={(fn) => setBlocks((bs) => bs.map(fn))} />}
            {draft.blocks.length === 0 && <div className="text-center opacity-60 py-6">עדיין אין תוכן. הוסיפו בלוק למטה 👇</div>}
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={draft.blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
                {draft.blocks.map((b, i) => (
                  <BlockEditor key={b.id} block={b} isPrivate={!!draft.private} first={i === 0} last={i === draft.blocks.length - 1}
                    onChange={(nb) => setBlocks((bs) => bs.map((x) => (x.id === b.id ? nb : x)))}
                    onDelete={() => setBlocks((bs) => bs.filter((x) => x.id !== b.id))}
                    onDuplicate={() => setBlocks((bs) => { const c = [...bs]; c.splice(i + 1, 0, freshCopy(b)); return c })}
                    onCopy={() => { setBlockClip({ block: structuredClone(b), private: !!draft.private, from: draft.title }); toast('הפריט הועתק ✓ אפשר להדביק אותו בעורך של כל כרטיסייה') }}
                    onMove={(dir) => setBlocks((bs) => arrayMove(bs, i, i + dir))} />
                ))}
              </SortableContext>
            </DndContext>
            {blockClip && (
              <div className="flex items-center gap-2">
                <button className="btn btn-primary flex-1 !justify-start text-sm" onClick={pasteBlock}>
                  📋 הדבקת הפריט שהעתקת: {blockClip.block.title || blockClip.block.content.replace(/<[^>]+>/g, ' ').trim().slice(0, 30) || BLOCK_LABELS[blockClip.block.type]}{blockClip.from ? ` (מ"${blockClip.from}")` : ''}
                </button>
                <button className="icon-btn" onClick={() => setBlockClip(null)} aria-label="ביטול ההעתקה" title="ביטול ההעתקה">✕</button>
              </div>
            )}
            <div className="pt-2">
              <div className="text-sm opacity-70 mb-2 flex items-center gap-1"><Plus size={14} /> הוספת בלוק</div>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(BLOCK_LABELS) as BlockType[]).map((t) => (
                  <button key={t} className="btn btn-soft !min-h-9 !py-1 text-sm" onClick={() => addBlock(t)}>{BLOCK_ICONS[t]} {BLOCK_LABELS[t]}</button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'design' && (
          <div className="grid sm:grid-cols-2 gap-5">
            <a href="/design" className="sm:col-span-2 rounded-xl bg-[var(--primary)]/10 px-3 py-2 text-sm font-medium" onClick={(e) => { e.preventDefault(); onClose(); nav('/design') }}>
              🎨 כאן מעצבים רק את הכרטיסייה הזו. לעיצוב של כל האתר (רקע כללי, צבעים, גודל כרטיסיות) ← לחצו כאן
            </a>
            <ColorField label="צבע רקע" value={draft.style.bg} onChange={(bg) => setStyle({ bg })} />
            <ImagePick label="תמונת רקע" value={draft.style.bgImage} max={BG_MAX} preview={draft.style.bgImage ? <img src={draft.style.bgImage} alt="" className="h-16 w-28 object-cover rounded-lg" /> : null} onChange={(bgImage) => setStyle({ bgImage })} />
            <ColorField label="צבע טקסט" value={draft.style.color} onChange={(color) => setStyle({ color })} />
            <ColorField label="צבע מסגרת" value={draft.style.border} onChange={(border) => setStyle({ border })} />
            <Field label="צל">
              <select className="input" value={draft.style.shadow || ''} onChange={(e) => setStyle({ shadow: (e.target.value || undefined) as never })}>
                <option value="">לפי ההגדרה הכללית</option><option value="none">ללא</option><option value="sm">עדין</option><option value="md">בינוני</option><option value="lg">חזק</option>
              </select>
            </Field>
            <label className="block"><div className="mb-1 opacity-80">סידור הפריטים בתוך הכרטיסייה</div>
              <select className="input" value={draft.style.blockLayout || 'grid'} onChange={(e) => setStyle({ blockLayout: e.target.value as 'grid' | 'list' })}>
                <option value="grid">ריבועים זה לצד זה</option>
                <option value="list">רשימה לרוחב מלא</option>
              </select>
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-black/10 dark:border-white/10 p-3 cursor-pointer">
              <input type="checkbox" className="w-5 h-5" checked={!!draft.style.showContent} onChange={(e) => setStyle({ showContent: e.target.checked })} />
              <span><b>להציג את התוכן על הכרטיס</b><br /><span className="text-sm opacity-70">הפרטים יופיעו ישר בדף, בלי להיכנס לכרטיסייה</span></span>
            </label>
            <Range label="רוחב (עמודות)" value={draft.style.colSpan || 1} min={1} max={6} onChange={(colSpan) => setStyle({ colSpan })} />
            <Range label="גובה (שורות)" value={draft.style.rowSpan || 1} min={1} max={4} onChange={(rowSpan) => setStyle({ rowSpan })} />
            <Range label="עיגול פינות" value={draft.style.radius ?? 16} min={0} max={40} unit="px" onChange={(radius) => setStyle({ radius })} />
            <Range label="ריווח פנימי" value={draft.style.padding ?? 16} min={4} max={48} unit="px" onChange={(padding) => setStyle({ padding })} />
            <Range label="גודל כותרת" value={draft.style.titleSize ?? 18} min={12} max={40} unit="px" onChange={(titleSize) => setStyle({ titleSize })} />
            <Field label="יישור">
              <select className="input" value={draft.style.align || ''} onChange={(e) => setStyle({ align: (e.target.value || undefined) as never })}>
                <option value="">ימין (ברירת מחדל)</option><option value="center">מרכז</option><option value="left">שמאל</option>
              </select>
            </Field>
            <Range label="עמודות לתתי-כרטיסיות (0 = אוטומטי)" value={draft.style.childColumns ?? 0} min={0} max={8} onChange={(childColumns) => setStyle({ childColumns })} />
            <div>
              <div className="text-sm mb-1 opacity-80">תצוגה מקדימה</div>
              <div className="p-4 flex flex-col gap-1 shadow" style={{
                background: draft.style.bg || 'var(--card)', color: draft.style.color, borderRadius: draft.style.radius ?? 16,
                border: draft.style.border ? `2px solid ${draft.style.border}` : undefined, textAlign: draft.style.align,
              }}>
                <span className="text-3xl">{draft.icon}</span>
                <span className="font-semibold" style={{ fontSize: draft.style.titleSize ?? 18 }}>{draft.title || 'שם הכרטיסייה'}</span>
              </div>
            </div>
            <button className="btn btn-soft sm:col-span-2" onClick={() => set({ style: {} })}>איפוס העיצוב</button>
          </div>
        )}
      </fieldset>
    </Modal>
  )
}

/** צביעה של כמה פריטים בבת אחת (כל הפריטים, או רק סוג מסוים – למשל כל הקישורים) */
function BulkColors({ blocks, onApply }: { blocks: Block[]; onApply: (fn: (b: Block) => Block) => void }) {
  const types = [...new Set(blocks.map((b) => b.type))]
  const [scope, setScope] = useState<string>(types.includes('link') ? 'link' : 'all')
  const [bg, setBg] = useState<string | undefined>()
  const [color, setColor] = useState<string | undefined>()
  const count = blocks.filter((b) => scope === 'all' || b.type === scope).length
  const apply = (p: { bg?: string; color?: string }) => onApply((b) => (scope === 'all' || b.type === scope ? { ...b, style: { ...(b.style || {}), ...p } } : b))
  const names: Record<string, string> = { link: 'קישורים', text: 'טקסטים', note: 'הערות', info: 'בלוקי מידע', code: 'קודים', copy: 'טקסט להעתקה', codes: 'רשימות קודים', heading: 'כותרות', image: 'תמונות', video: 'סרטונים', table: 'טבלאות', select: 'טקסט לבחירה' }
  return (
    <details className="text-sm rounded-xl border border-[var(--primary)]/40 px-3 py-2">
      <summary className="cursor-pointer font-medium select-none">🎨 צבע לכמה פריטים בבת אחת</summary>
      <div className="space-y-3 mt-3">
        <label className="block"><div className="mb-1 opacity-80">על מה להחיל</div>
          <select className="input" value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="all">כל הפריטים בכרטיסייה</option>
            {types.map((t) => <option key={t} value={t}>רק {names[t] ?? t}</option>)}
          </select>
        </label>
        <ColorField label="רקע" value={bg} onChange={(v) => { setBg(v); apply({ bg: v }) }} />
        <ColorField label="צבע טקסט" value={color} onChange={(v) => { setColor(v); apply({ color: v }) }} />
        <div className="text-xs opacity-60">משתנה מיד ב-{count} פריטים. לסיום לוחצים "שמירה".</div>
      </div>
    </details>
  )
}

/** בחירת תמונה: לחיצה (גם בטלפון) או גרירה של קובץ. התמונה מוקטנת ונשמרת בתוך הכרטיסייה */
export function ImagePick({ label, value, max, preview, onChange }: { label: string; value?: string; max: { side: number; bytes: number }; preview: React.ReactNode; onChange: (v: string | undefined) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [err, setErr] = useState('')
  const take = async (f?: File) => {
    setErr('')
    if (!f) return
    try { onChange(await resizeImage(f, max.side, max.bytes)) } catch (e) { setErr((e as Error).message) }
  }
  return (
    <div>
      <div className="text-sm mb-1 opacity-80">{label}</div>
      <div className={`flex items-center gap-3 rounded-xl border-2 border-dashed p-3 ${over ? 'border-[var(--primary)] bg-[var(--primary)]/10' : 'border-black/15 dark:border-white/15'}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void take(firstImage(e.dataTransfer)) }}>
        {value && preview}
        <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => { void take(e.target.files?.[0]); e.target.value = '' }} />
        <button type="button" className="btn btn-soft" onClick={() => ref.current?.click()}>🖼️ {value ? 'החלפה' : 'בחירת תמונה'}</button>
        {value && <button type="button" className="btn btn-soft text-red-600" onClick={() => onChange(undefined)}>הסרה</button>}
        <span className="text-xs opacity-60 hidden sm:inline">או לגרור לכאן תמונה</span>
      </div>
      {err && <div className="text-xs text-red-600 mt-1">{err}</div>}
    </div>
  )
}

/** עריכה של פריט אחד בלבד מתוך כרטיסייה (בלי לפתוח את כל העורך) */
export function SingleBlockEditor({ node, blockId, onClose }: { node: KNode; blockId: string; onClose: () => void }) {
  const { tags, change, toast } = useStore()
  const { isAdmin } = useAuth()
  const orig = node.blocks.find((b) => b.id === blockId)
  const [block, setBlock] = useState<Block | undefined>(() => (orig ? structuredClone(orig) : undefined))
  const [saving, setSaving] = useState(false)
  const sensors = useSensors(useSensor(PointerSensor))
  if (!orig || !block) return null
  const idx = node.blocks.findIndex((b) => b.id === blockId)
  const commit = async (blocks: Block[], summary: string) => {
    setSaving(true)
    const draft = { ...node, blocks }
    const r = await change([...newTagOps(allTagsOf(draft), tags), updateNodeOp(node, draft)], summary, 'edit')
    setSaving(false)
    if (r !== 'error') onClose()
  }
  const save = () => {
    if (JSON.stringify(block) === JSON.stringify(orig)) { onClose(); return }
    void commit(node.blocks.map((b) => (b.id === blockId ? block : b)), `עריכת פריט ב"${node.title}"`)
  }
  const copyLike = (b: Block): Block => ({
    ...structuredClone(b), id: uid(),
    ...(b.items ? { items: b.items.map((x) => ({ ...x, id: uid() })) } : {}),
    ...(b.rows ? { rows: b.rows.map((x) => ({ ...x, id: uid() })) } : {}),
  })
  return (
    <Modal open onClose={onClose} title={<span>✏️ עריכת פריט – {node.title}</span>}
      footer={<>
        {!isAdmin && <span className="text-xs opacity-70 self-center ml-auto">השינוי יישלח לאישור המנהל</span>}
        <button className="btn btn-soft" onClick={onClose}>ביטול</button>
        <button className="btn btn-primary" disabled={saving} onClick={save}>{saving ? 'שומר…' : isAdmin ? 'שמירה' : 'שליחה לאישור'}</button>
      </>}>
      <DndContext sensors={sensors}>
        <SortableContext items={[block.id]} strategy={verticalListSortingStrategy}>
          <BlockEditor block={block} isPrivate={!!node.private} first={idx === 0} last={idx === node.blocks.length - 1}
            onChange={setBlock}
            onDelete={() => {
              void askConfirm('למחוק את הפריט הזה?', { okText: 'כן, למחוק', danger: true })
                .then((ok) => { if (ok) void commit(node.blocks.filter((b) => b.id !== blockId), `מחיקת פריט מ"${node.title}"`) })
            }}
            onDuplicate={() => { const c = [...node.blocks]; c.splice(idx + 1, 0, copyLike(block)); void commit(c.map((b) => (b.id === blockId ? block : b)), `שכפול פריט ב"${node.title}"`) }}
            onCopy={() => { setBlockClip({ block: structuredClone(block), private: !!node.private, from: node.title }); toast('הפריט הועתק ✓ אפשר להדביק אותו בעורך של כל כרטיסייה') }}
            onMove={(dir) => { void commit(arrayMove(node.blocks.map((b) => (b.id === blockId ? block : b)), idx, idx + dir), `הזזת פריט ב"${node.title}"`) }} />
        </SortableContext>
      </DndContext>
    </Modal>
  )
}

/** עריכה של קוד אחד מתוך רשימת קודים (או הוספת קוד חדש כש-itemId הוא null) */
export function SingleCodeEditor({ node, blockId, itemId, onClose }: { node: KNode; blockId: string; itemId: string | null; onClose: () => void }) {
  const { change } = useStore()
  const { isAdmin } = useAuth()
  const block = node.blocks.find((b) => b.id === blockId)
  const orig = itemId ? block?.items?.find((i) => i.id === itemId) : undefined
  const [it, setIt] = useState<CodeItem>(() => orig ? { ...orig } : { id: uid(), title: '', code: '', note: '' })
  const [saving, setSaving] = useState(false)
  if (!block || (itemId && !orig)) return null
  const commit = async (items: CodeItem[], summary: string) => {
    setSaving(true)
    const r = await change([updateNodeOp(node, { ...node, blocks: node.blocks.map((b) => (b.id === blockId ? { ...b, items } : b)) })], summary, 'edit')
    setSaving(false)
    if (r !== 'error') onClose()
  }
  const items = block.items ?? []
  const save = () => {
    if (!it.code.trim() && !it.title.trim()) { onClose(); return }
    if (orig && JSON.stringify(orig) === JSON.stringify(it)) { onClose(); return }
    void commit(orig ? items.map((x) => (x.id === it.id ? it : x)) : [...items, it], `${orig ? 'עריכת' : 'הוספת'} קוד ב"${node.title}"`)
  }
  return (
    <Modal open onClose={onClose} title={<span>{orig ? '✏️ עריכת קוד' : '+ קוד חדש'} – {block.content || node.title}</span>}
      footer={<>
        {orig && <button className="btn btn-danger ml-auto" disabled={saving} onClick={() => {
          void askConfirm('למחוק את הקוד הזה?', { okText: 'כן, למחוק', danger: true })
            .then((ok) => { if (ok) void commit(items.filter((x) => x.id !== it.id), `מחיקת קוד מ"${node.title}"`) })
        }}>מחיקה</button>}
        {!isAdmin && <span className="text-xs opacity-70 self-center">השינוי יישלח לאישור המנהל</span>}
        <button className="btn btn-soft" onClick={onClose}>ביטול</button>
        <button className="btn btn-primary" disabled={saving} onClick={save}>{saving ? 'שומר…' : isAdmin ? 'שמירה' : 'שליחה לאישור'}</button>
      </>}>
      <div className="space-y-3">
        <input className="input" dir="auto" placeholder="כותרת, למשל: בדיקת IMEI" value={it.title} onChange={(e) => setIt({ ...it, title: e.target.value })} autoFocus />
        <input className="input font-mono text-left" dir="ltr" placeholder="*#06#" value={it.code} onChange={(e) => setIt({ ...it, code: e.target.value })} />
        <textarea className="input min-h-20" dir="auto" placeholder="הסבר (לא חובה)" value={it.note} onChange={(e) => setIt({ ...it, note: e.target.value })} />
      </div>
    </Modal>
  )
}
