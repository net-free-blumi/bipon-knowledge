/** "עוד" – אפשרויות נוספות לריבוע: גודל, צל, פתיחה בלחיצה, הוספה לידו, העברה וקישור */
import { useState } from 'react'
import { ArrowDownToLine, ArrowUpToLine, FolderInput, Link2, Plus } from 'lucide-react'
import type { Block, BlockType } from '../lib/types'
import { SHADOWS, WIDE_TYPES } from '../lib/blocks'
import { BLOCK_ICONS, BLOCK_LABELS } from './BlockView'
import { Modal } from './ui'

export type TileAction = 'first' | 'last' | 'moveTo' | 'link'

export default function TileMore({ block: b, grid, onStyle, onCollapse, onAction, onInsert, onClose }: {
  block: Block
  /** הריבועים מסודרים זה לצד זה (ברשימה אין משמעות לרוחב) */
  grid: boolean
  onStyle: (p: NonNullable<Block['style']>) => void
  onCollapse: (v: boolean) => void
  onAction: (a: TileAction) => void
  onInsert: (type: BlockType, where: 'before' | 'after') => void
  onClose: () => void
}) {
  const [insert, setInsert] = useState<'before' | 'after' | null>(null)
  const st = b.style ?? {}
  const act = 'btn btn-soft !justify-start text-sm'
  if (insert) {
    return (
      <Modal open onClose={onClose} title={insert === 'before' ? 'מה להוסיף לפני הריבוע?' : 'מה להוסיף אחרי הריבוע?'}>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(BLOCK_LABELS) as BlockType[]).map((t) => (
            <button key={t} type="button" className={act} onClick={() => onInsert(t, insert)}>{BLOCK_ICONS[t]} {BLOCK_LABELS[t]}</button>
          ))}
        </div>
      </Modal>
    )
  }
  return (
    <Modal open onClose={onClose} title="עוד אפשרויות לריבוע">
      <div className="space-y-5">
        {grid && <Choice label="רוחב" value={st.span ?? (WIDE_TYPES.includes(b.type) ? 'full' : 1)} options={[[1, 'רגיל'], [2, 'כפול'], ['full', 'כל השורה']]} onChange={(span) => onStyle({ span })} />}
        <Choice label="גודל התוכן" value={st.zoom ?? 1} options={[[0.85, 'קטן'], [1, 'רגיל'], [1.2, 'גדול'], [1.45, 'ענק']]} onChange={(z) => onStyle({ zoom: z === 1 ? undefined : z })} />
        <Choice label="צל" value={st.shadow ?? 'none'} options={(Object.keys(SHADOWS) as (keyof typeof SHADOWS)[]).map((k) => [k, { none: 'בלי', md: 'עדין', lg: 'חזק' }[k]])} onChange={(s) => onStyle({ shadow: s === 'none' ? undefined : s })} />
        <Choice label="תצוגה" value={!!b.collapsed} options={[[false, 'פתוח תמיד'], [true, 'סגור, נפתח בלחיצה']]} onChange={onCollapse} />
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={act} onClick={() => setInsert('before')}><Plus size={17} />הוספת פריט לפניו</button>
          <button type="button" className={act} onClick={() => setInsert('after')}><Plus size={17} />הוספת פריט אחריו</button>
          <button type="button" className={act} onClick={() => onAction('first')}><ArrowUpToLine size={17} />להתחלה</button>
          <button type="button" className={act} onClick={() => onAction('last')}><ArrowDownToLine size={17} />לסוף</button>
          <button type="button" className={act} onClick={() => onAction('moveTo')}><FolderInput size={17} />העברה לכרטיסייה אחרת</button>
          <button type="button" className={act} onClick={() => onAction('link')}><Link2 size={17} />העתקת קישור לריבוע</button>
        </div>
      </div>
    </Modal>
  )
}

function Choice<T extends string | number | boolean>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label}>
      <div className="text-sm font-medium mb-1.5">{label}</div>
      <div className="flex gap-1 p-1 rounded-xl bg-black/5 dark:bg-white/10">
        {options.map(([v, t]) => (
          <button key={String(v)} type="button" aria-pressed={v === value} onClick={() => onChange(v)}
            className={`flex-1 min-h-10 px-2 rounded-lg text-sm ${v === value ? 'bg-[var(--primary)] text-[var(--on-primary)] font-semibold shadow' : 'hover:bg-black/5 dark:hover:bg-white/10'}`}>{t}</button>
        ))}
      </div>
    </div>
  )
}
