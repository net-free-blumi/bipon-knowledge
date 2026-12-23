import { lazy, Suspense } from 'react'
import { ChevronDown, ChevronUp, ClipboardCopy, Copy, GripVertical, Trash2 } from 'lucide-react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Block, BlockType, ClickAction, CodeItem, ExtraRow } from '../lib/types'
import { isSafeUrl, uid } from '../lib/util'
import { RICH_TYPES, alignBlock, changeType } from '../lib/blocks'
import { isImageRef } from '../lib/images'
import { AlignButtons, ImageAdd, Img } from './Img'
import Guide from './Guide'
import { BLOCK_ICONS, BLOCK_LABELS } from './BlockView'
import { TagInput } from './TagInput'
import { ColorField } from './ui'

const RichText = lazy(() => import('./RichText'))

export default function BlockEditor({ block, onChange, onDelete, onDuplicate, onCopy, onMove, first, last, isPrivate }: {
  isPrivate?: boolean
  onCopy: () => void
  block: Block
  onChange: (u: Block | ((b: Block) => Block)) => void
  onDelete: () => void
  onDuplicate: () => void
  onMove: (dir: -1 | 1) => void
  first: boolean
  last: boolean
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: block.id })
  const set = (p: Partial<Block>) => onChange({ ...block, ...p })
  const st = block.style || {}
  const isRich = RICH_TYPES.includes(block.type)

  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 20 : undefined }}
      className={`rounded-xl border border-black/10 dark:border-white/10 bg-black/[.015] dark:bg-white/[.03] ${isDragging ? 'shadow-xl' : ''}`}>
      <div className="flex flex-wrap items-center gap-1 p-2 border-b border-black/5 dark:border-white/5">
        <button className="icon-btn cursor-grab touch-none !w-8 !h-8" {...attributes} {...listeners} aria-label="גרירה"><GripVertical size={18} /></button>
        <select className="input !w-auto !min-h-9 !py-1" value={block.type}
          onChange={(e) => set(changeType(block, e.target.value as BlockType))}>
          {(Object.keys(BLOCK_LABELS) as BlockType[]).map((t) => <option key={t} value={t}>{BLOCK_ICONS[t]} {BLOCK_LABELS[t]}</option>)}
        </select>
        <select className="input !w-auto !min-h-9 !py-1" value={block.onClick} onChange={(e) => set({ onClick: e.target.value as ClickAction })} title="מה קורה בלחיצה">
          <option value="none">לחיצה: כלום</option>
          <option value="copy">לחיצה: העתקה</option>
          <option value="open">לחיצה: פתיחת קישור</option>
        </select>
        <AlignButtons value={st.align} onChange={(a) => onChange((b) => ({ ...b, ...alignBlock(b, a) }))} />
        <div className="flex-1" />
        <button className="icon-btn !w-8 !h-8" disabled={first} onClick={() => onMove(-1)} aria-label="למעלה"><ChevronUp size={18} /></button>
        <button className="icon-btn !w-8 !h-8" disabled={last} onClick={() => onMove(1)} aria-label="למטה"><ChevronDown size={18} /></button>
        <button className="btn btn-soft !min-h-8 !py-1 !px-2 text-xs gap-1" onClick={onDuplicate} title="יוצר עותק ממש מתחת"><Copy size={14} />שכפול</button>
        <button className="btn btn-soft !min-h-8 !py-1 !px-2 text-xs gap-1" onClick={onCopy} title="מעתיק את הפריט כדי להדביק אותו בכל כרטיסייה באתר"><ClipboardCopy size={14} />העתקה</button>
        <button className="icon-btn !w-8 !h-8 text-red-600" onClick={onDelete} aria-label="מחיקת בלוק"><Trash2 size={16} /></button>
      </div>
      <div className="p-3 space-y-3">
        {block.type !== 'codes' && block.type !== 'phones' && block.type !== 'heading' && (
          <input className="input font-semibold" dir="auto" value={block.title || ''} placeholder="כותרת לפריט (לא חובה), למשל: כתובת" onChange={(e) => set({ title: e.target.value || undefined })} />
        )}
        {block.type === 'codes' || block.type === 'phones' ? (
          <CodesEditor block={block} onChange={onChange} phone={block.type === 'phones'} />
        ) : block.type === 'guide' ? (
          <Guide block={block} eager onPatch={(p) => onChange((b) => ({ ...b, ...(typeof p === 'function' ? p(b) : p) }))} />
        ) : isRich ? (
          <div style={{ textAlign: st.align }}>
          <Suspense fallback={<div className="h-24 animate-pulse rounded-xl bg-black/5" />}>
            <RichText key={st.align ?? 'auto'} value={block.content} onChange={(content) => set({ content })} />
          </Suspense>
          </div>
        ) : block.type === 'code' ? (
          <textarea dir="ltr" className="input font-mono min-h-24 text-left" value={block.content} placeholder="הקוד כאן…" onChange={(e) => set({ content: e.target.value })} />
        ) : block.type === 'heading' ? (
          <input className="input text-lg font-bold" value={block.content} placeholder="כותרת" onChange={(e) => set({ content: e.target.value })} />
        ) : (
          <>
            {block.type === 'image' && (
              <>
                {isSafeUrl(block.url) && <div style={{ textAlign: st.align ?? 'center' }}><Img url={block.url!} className="inline-block max-w-full max-h-60 rounded-lg" /></div>}
                <ImageAdd multiple={false} label={block.url ? 'החלפת התמונה' : 'בחירת תמונה'} onAdd={([url]) => onChange((b) => ({ ...b, url }))} />
              </>
            )}
            {!isImageRef(block.url) && (block.type === 'link' || block.type === 'image' || block.type === 'video') && (
              <input dir="ltr" className="input text-left" value={block.url || ''} placeholder={block.type === 'video' ? 'קישור YouTube או קובץ וידאו https://…' : block.type === 'image' ? 'או קישור לתמונה https://…' : 'https://…'} onChange={(e) => set({ url: e.target.value })} />
            )}
            {block.type === 'link' && (
              <div className="grid sm:grid-cols-2 gap-2">
                <input dir="ltr" className="input text-left" autoComplete="off" value={block.username || ''} placeholder="שם משתמש (לא חובה)" onChange={(e) => set({ username: e.target.value || undefined })} />
                <input dir="ltr" className="input text-left" autoComplete="new-password" value={block.password || ''} placeholder="סיסמה (לא חובה)" onChange={(e) => set({ password: e.target.value || undefined })} />
                {block.password && !isPrivate && <div className="sm:col-span-2 text-xs rounded-lg bg-amber-100 text-amber-900 px-2 py-1.5">⚠️ הכרטיסייה הזו גלויה לכל העובדים, אז גם הסיסמה. סיסמה רגישה עדיף לשים באזור "מנהלים בלבד".</div>}
              </div>
            )}
            <textarea className="input min-h-20" dir="auto" value={block.content}
              placeholder={block.type === 'link' ? 'שם הקישור שיוצג, למשל: עדכון גרסה i9 (בסט גרופ)' : block.type === 'image' || block.type === 'video' ? 'כיתוב (לא חובה)' : 'הטקסט כאן…'}
              onChange={(e) => set({ content: e.target.value })} />
          </>
        )}
        {block.type !== 'codes' && block.type !== 'phones' && <RowsEditor rows={block.rows ?? []} onChange={(rows) => set({ rows: rows.length ? rows : undefined })} />}
        <details className="text-sm rounded-lg border border-black/10 dark:border-white/10 px-3 py-2">
          <summary className="cursor-pointer font-medium select-none">🎨 צבעים, עיצוב ותגיות</summary>
          <div className="grid sm:grid-cols-2 gap-3 mt-3">
            <div className="sm:col-span-2"><TagInput value={block.tags} onChange={(tags) => set({ tags })} /></div>
            <ColorField label="רקע הבלוק" value={st.bg} onChange={(bg) => set({ style: { ...st, bg } })} />
            <ColorField label="צבע טקסט" value={st.color} onChange={(color) => set({ style: { ...st, color } })} />
            <label className="block"><div className="mb-1 opacity-80">כיוון כתיבה</div>
              <select className="input" value={st.dir || 'auto'} onChange={(e) => set({ style: { ...st, dir: e.target.value as never } })}>
                <option value="auto">אוטומטי</option><option value="rtl">עברית (ימין לשמאל)</option><option value="ltr">English (LTR)</option>
              </select>
            </label>
          </div>
        </details>
      </div>
    </div>
  )
}

/** עורך רשימת קודים: מוסיפים כמה שורות שרוצים – לכל אחת כותרת, קוד והסבר */
function CodesEditor({ block, onChange, phone }: { block: Block; onChange: (b: Block) => void; phone?: boolean }) {
  const items = block.items ?? []
  const setItems = (next: CodeItem[]) => onChange({ ...block, items: next })
  const upd = (id: string, p: Partial<CodeItem>) => setItems(items.map((i) => (i.id === id ? { ...i, ...p } : i)))
  const move = (idx: number, dir: -1 | 1) => {
    const c = [...items]
    const [x] = c.splice(idx, 1)
    c.splice(idx + dir, 0, x)
    setItems(c)
  }
  return (
    <div className="space-y-3">
      <input className="input font-semibold" dir="auto" placeholder={phone ? 'כותרת לרשימה (לא חובה), למשל: טלפונים של ספקים' : 'כותרת לרשימה (לא חובה), למשל: קודים לשיאומי'} value={block.content} onChange={(e) => onChange({ ...block, content: e.target.value })} />
      {items.map((it, i) => (
        <div key={it.id} className="rounded-xl border border-black/10 dark:border-white/10 p-3 space-y-2 bg-[var(--card)]">
          <div className="flex items-center gap-1">
            <span className="text-sm opacity-60 flex-1">{phone ? 'טלפון' : 'קוד'} {i + 1}</span>
            <button type="button" className="icon-btn !w-8 !h-8" disabled={i === 0} onClick={() => move(i, -1)} aria-label="למעלה"><ChevronUp size={16} /></button>
            <button type="button" className="icon-btn !w-8 !h-8" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label="למטה"><ChevronDown size={16} /></button>
            <button type="button" className="icon-btn !w-8 !h-8" onClick={() => setItems([...items.slice(0, i + 1), { ...it, id: uid() }, ...items.slice(i + 1)])} aria-label="שכפול"><Copy size={15} /></button>
            <button type="button" className="icon-btn !w-8 !h-8 text-red-600" onClick={() => setItems(items.filter((x) => x.id !== it.id))} aria-label="מחיקה"><Trash2 size={15} /></button>
          </div>
          <input className="input" dir="auto" placeholder={phone ? 'שם, למשל: מעבדה – יוסי' : 'כותרת, למשל: בדיקת IMEI'} value={it.title} onChange={(e) => upd(it.id, { title: e.target.value })} />
          <input className="input font-mono text-left" dir="ltr" placeholder={phone ? '050-0000000' : '*#06#'} value={it.code} onChange={(e) => upd(it.id, { code: e.target.value })} />
          {!phone && <textarea className="input min-h-16" dir="auto" placeholder="הסבר (לא חובה)" value={it.note} onChange={(e) => upd(it.id, { note: e.target.value })} />}
        </div>
      ))}
      <button type="button" className="btn btn-soft w-full border-2 border-dashed border-black/15 dark:border-white/15"
        onClick={() => setItems([...items, { id: uid(), title: '', code: '', note: '' }])}>{phone ? '+ הוספת טלפון' : '+ הוספת קוד'}</button>
    </div>
  )
}

/** שורות נוספות בפריט: כל שורה מוצגת בנפרד מתחת לתוכן – רק לתצוגה או עם כפתור העתקה */
function RowsEditor({ rows, onChange }: { rows: ExtraRow[]; onChange: (r: ExtraRow[]) => void }) {
  const upd = (id: string, p: Partial<ExtraRow>) => onChange(rows.map((r) => (r.id === id ? { ...r, ...p } : r)))
  const move = (idx: number, dir: -1 | 1) => {
    const c = [...rows]
    const [x] = c.splice(idx, 1)
    c.splice(idx + dir, 0, x)
    onChange(c)
  }
  return (
    <div className="space-y-2">
      {rows.length > 0 && <div className="text-sm font-medium opacity-80">שורות נוספות (יוצגו כל אחת בנפרד מתחת)</div>}
      {rows.map((r, i) => (
        <div key={r.id} className="rounded-lg border border-black/10 dark:border-white/10 p-2 space-y-2 bg-[var(--card)]">
          <div className="flex flex-wrap items-center gap-2">
            <input className="input !min-h-9 !py-1 flex-1 min-w-28" dir="auto" placeholder="תווית (לא חובה), למשל: קוד יבואן" value={r.label ?? ''} onChange={(e) => upd(r.id, { label: e.target.value || undefined })} />
            <select className="input !w-auto !min-h-9 !py-1" value={r.copy ? 'copy' : 'show'} onChange={(e) => upd(r.id, { copy: e.target.value === 'copy' })} title="מה השורה עושה">
              <option value="copy">📋 עם כפתור העתקה</option>
              <option value="show">👁 רק תצוגה</option>
            </select>
            <div className="flex">
              <button type="button" className="icon-btn !w-8 !h-8" disabled={i === 0} onClick={() => move(i, -1)} aria-label="למעלה"><ChevronUp size={16} /></button>
              <button type="button" className="icon-btn !w-8 !h-8" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label="למטה"><ChevronDown size={16} /></button>
              <button type="button" className="icon-btn !w-8 !h-8 text-red-600" onClick={() => onChange(rows.filter((x) => x.id !== r.id))} aria-label="מחיקת שורה"><Trash2 size={15} /></button>
            </div>
          </div>
          <textarea className="input !min-h-10" rows={1} dir="auto" placeholder="התוכן של השורה, למשל: 8965" value={r.value} onChange={(e) => upd(r.id, { value: e.target.value })} />
        </div>
      ))}
      <button type="button" className="btn btn-soft w-full border-2 border-dashed border-black/15 dark:border-white/15 text-sm"
        onClick={() => onChange([...rows, { id: uid(), value: '', copy: true }])}>+ הוספת שורה</button>
    </div>
  )
}
