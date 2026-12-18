import { lazy, Suspense } from 'react'
import { ChevronDown, ChevronUp, Copy, GripVertical, Trash2 } from 'lucide-react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Block, BlockType, ClickAction } from '../lib/types'
import { BLOCK_ICONS, BLOCK_LABELS } from './BlockView'
import { TagInput } from './TagInput'
import { ColorField } from './ui'

const RichText = lazy(() => import('./RichText'))

export const RICH_TYPES: BlockType[] = ['text', 'note', 'info', 'table']

export function defaultClick(type: BlockType): ClickAction {
  return type === 'code' || type === 'copy' ? 'copy' : type === 'link' ? 'open' : 'none'
}

export default function BlockEditor({ block, onChange, onDelete, onDuplicate, onMove, first, last }: {
  block: Block
  onChange: (b: Block) => void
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
          onChange={(e) => {
            const type = e.target.value as BlockType
            set({ type, onClick: defaultClick(type) })
          }}>
          {(Object.keys(BLOCK_LABELS) as BlockType[]).map((t) => <option key={t} value={t}>{BLOCK_ICONS[t]} {BLOCK_LABELS[t]}</option>)}
        </select>
        <select className="input !w-auto !min-h-9 !py-1" value={block.onClick} onChange={(e) => set({ onClick: e.target.value as ClickAction })} title="מה קורה בלחיצה">
          <option value="none">לחיצה: כלום</option>
          <option value="copy">לחיצה: העתקה</option>
          <option value="open">לחיצה: פתיחת קישור</option>
        </select>
        <div className="flex-1" />
        <button className="icon-btn !w-8 !h-8" disabled={first} onClick={() => onMove(-1)} aria-label="למעלה"><ChevronUp size={18} /></button>
        <button className="icon-btn !w-8 !h-8" disabled={last} onClick={() => onMove(1)} aria-label="למטה"><ChevronDown size={18} /></button>
        <button className="icon-btn !w-8 !h-8" onClick={onDuplicate} aria-label="שכפול"><Copy size={16} /></button>
        <button className="icon-btn !w-8 !h-8 text-red-600" onClick={onDelete} aria-label="מחיקת בלוק"><Trash2 size={16} /></button>
      </div>
      <div className="p-3 space-y-3">
        {isRich ? (
          <Suspense fallback={<div className="h-24 animate-pulse rounded-xl bg-black/5" />}>
            <RichText value={block.content} onChange={(content) => set({ content })} />
          </Suspense>
        ) : block.type === 'code' ? (
          <textarea dir="ltr" className="input font-mono min-h-24 text-left" value={block.content} placeholder="הקוד כאן…" onChange={(e) => set({ content: e.target.value })} />
        ) : block.type === 'heading' ? (
          <input className="input text-lg font-bold" value={block.content} placeholder="כותרת" onChange={(e) => set({ content: e.target.value })} />
        ) : (
          <>
            {(block.type === 'link' || block.type === 'image' || block.type === 'video') && (
              <input dir="ltr" className="input text-left" value={block.url || ''} placeholder={block.type === 'video' ? 'קישור YouTube או קובץ וידאו https://…' : 'https://…'} onChange={(e) => set({ url: e.target.value })} />
            )}
            <textarea className="input min-h-20" dir="auto" value={block.content}
              placeholder={block.type === 'link' ? 'טקסט הקישור' : block.type === 'image' || block.type === 'video' ? 'כיתוב (לא חובה)' : 'הטקסט כאן…'}
              onChange={(e) => set({ content: e.target.value })} />
          </>
        )}
        <details className="text-sm">
          <summary className="cursor-pointer opacity-70 select-none">תגיות ועיצוב הבלוק</summary>
          <div className="grid sm:grid-cols-2 gap-3 mt-3">
            <div className="sm:col-span-2"><TagInput value={block.tags} onChange={(tags) => set({ tags })} /></div>
            <ColorField label="רקע הבלוק" value={st.bg} onChange={(bg) => set({ style: { ...st, bg } })} />
            <ColorField label="צבע טקסט" value={st.color} onChange={(color) => set({ style: { ...st, color } })} />
            <label className="block"><div className="mb-1 opacity-80">יישור</div>
              <select className="input" value={st.align || ''} onChange={(e) => set({ style: { ...st, align: (e.target.value || undefined) as never } })}>
                <option value="">אוטומטי</option><option value="right">ימין</option><option value="center">מרכז</option><option value="left">שמאל</option>
              </select>
            </label>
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
