import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useStore } from '../state/store'
import { hashColor, normTag } from '../lib/util'
import { legible, mix, onColor } from '../lib/contrast'
import { useSurface } from './surface'
import { Words } from './Fx'

export function Modal({ open, onClose, title, children, wide, footer }: {
  open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean; footer?: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [open, onClose])
  if (!open) return null
  // ישירות תחת body, כדי ששום דבר בדף לא יופיע מעל החלון
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-[2px] fade-in" onMouseDown={onClose}>
      <div
        className={`dialog-in panel w-full ${wide ? 'sm:max-w-4xl' : 'sm:max-w-lg'} max-h-[92dvh] flex flex-col shadow-2xl rounded-b-none sm:rounded-b-[var(--radius)]`}
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-black/10 dark:border-white/10">
          <div className="font-semibold text-lg truncate">{title}</div>
          <button className="icon-btn" onClick={onClose} aria-label="סגירה"><X size={20} /></button>
        </div>
        <div className="overflow-y-auto p-4 flex-1">{children}</div>
        {footer && <div className="px-4 py-3 border-t border-black/10 dark:border-white/10 flex flex-wrap gap-2 justify-end safe-bottom">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

export function Toasts() {
  const { toasts } = useStore()
  return (
    <div className="fixed bottom-14 inset-x-0 z-[60] flex flex-col items-center gap-2 pointer-events-none safe-bottom">
      {toasts.map((t) => (
        <div key={t.id} className={`pop-in px-4 py-2 rounded-xl shadow-lg text-white text-sm font-medium ${t.kind === 'err' ? 'bg-red-600' : t.kind === 'info' ? 'bg-sky-700' : 'bg-emerald-700'}`}>
          {t.text}
        </div>
      ))}
    </div>
  )
}

export function Avatar({ src, name, size = 32, ring }: { src?: string; name?: string; size?: number; ring?: string }) {
  const style = { width: size, height: size, boxShadow: ring ? `0 0 0 2px ${ring}` : undefined }
  if (src) return <img src={src} alt={name} referrerPolicy="no-referrer" className="rounded-full object-cover shrink-0" style={style} />
  return (
    <div className="rounded-full shrink-0 flex items-center justify-center font-semibold" style={{ ...style, background: hashColor(name || '?'), color: onColor(hashColor(name || '?')), fontSize: size * 0.45 }}>
      {(name || '?').slice(0, 1)}
    </div>
  )
}

export function TagChip({ tag, onClick, onRemove, active, count }: {
  tag: string; onClick?: () => void; onRemove?: () => void; active?: boolean; count?: number
}) {
  const { tags } = useStore()
  const surface = useSurface()
  const t = tags.get(normTag(tag))
  const color = t?.color ?? hashColor(normTag(tag))
  return (
    <span
      onClick={onClick}
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium border ${onClick ? 'cursor-pointer' : ''}`}
      style={{ background: active ? color : `${color}1f`, color: active ? onColor(color) : legible(color, mix(surface, color, 0.12), 5), borderColor: `${color}55` }}
    >
      #{t?.name ?? tag}
      {count !== undefined && <span>{count}</span>}
      {onRemove && (
        <button onClick={(e) => { e.stopPropagation(); onRemove() }} className="-my-1 -me-2 w-7 h-7 flex items-center justify-center opacity-80 hover:opacity-100" aria-label="הסרה"><X size={14} /></button>
      )}
    </span>
  )
}

export const EMOJIS = ['📁','📂','🔧','🛠️','📱','🍎','🟠','🟧','🔢','🗂️','📶','📝','🔁','📦','💰','🛡️','🧩','⚠️','📘','📗','📕','💡','🔑','🔒','🔋','🔌','📷','🎧','⌚','💻','🖥️','🖨️','📞','☎️','📡','🌐','⭐','📌','✅','❌','❗','❓','🏷️','🧾','💳','🧮','📊','📈','🗓️','⏰','🚚','🏪','👤','👥','🎯','🔍','⚙️','🧰','🪛','🔩','🧪','💬','📣','🆕','🔥','❤️','💙','💚','💛','💜']

export function EmojiPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <input className="input !w-24 text-center text-xl" value={value} onChange={(e) => onChange(e.target.value.slice(0, 8))} aria-label="אייקון" />
        <span className="text-sm opacity-75">אפשר להקליד כל אימוג׳י, או לבחור:</span>
      </div>
      <div className="grid grid-cols-7 sm:grid-cols-10 gap-1">
        {EMOJIS.map((e) => (
          <button key={e} type="button" onClick={() => onChange(e)} className={`text-xl rounded-lg h-9 hover:bg-black/5 dark:hover:bg-white/10 ${value === e ? 'ring-2 ring-[var(--primary)]' : ''}`}>{e}</button>
        ))}
      </div>
    </div>
  )
}

export const SWATCHES = ['', '#ffffff', '#f1f5f9', '#0f172a', '#4f46e5', '#2563eb', '#0ea5e9', '#14b8a6', '#22c55e', '#84cc16', '#eab308', '#f97316', '#ef4444', '#ec4899', '#a855f7', '#78716c']

export function ColorField({ label, value, onChange }: { label: string; value?: string; onChange: (v: string) => void }) {
  return (
    <div>
      <div className="text-sm mb-1 opacity-80">{label}</div>
      <div className="flex flex-wrap gap-1.5 items-center">
        {SWATCHES.map((c) => (
          <button
            key={c || 'none'} type="button" onClick={() => onChange(c)} title={c || 'ברירת מחדל'} aria-label={`${label}: ${c || 'ברירת מחדל'}`} aria-pressed={(value || '') === c}
            className={`w-8 h-8 rounded-full border border-black/15 ${value === c || (!value && !c) ? 'ring-2 ring-offset-1 ring-[var(--primary)]' : ''}`}
            style={{ background: c || 'repeating-conic-gradient(#ccc 0 25%, #fff 0 50%) 50% / 10px 10px' }}
          />
        ))}
        <input type="color" value={value || '#4f46e5'} onChange={(e) => onChange(e.target.value)} className="w-9 h-8 rounded cursor-pointer bg-transparent" aria-label={label} />
      </div>
    </div>
  )
}

/** כותרת אחידה לכל עמוד: אייקון, שם, ומשפט הסבר */
export function PageTitle({ icon, children, sub }: { icon: ReactNode; children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="on-page rise flex items-center gap-3">
      <span aria-hidden className="halo relative shrink-0 w-11 h-11 rounded-xl bg-[var(--primary)]/12 text-primary flex items-center justify-center">{icon}</span>
      <div className="min-w-0"><h1 className="page-title">{typeof children === 'string' ? <Words text={children} /> : children}</h1>{sub && <p className="text-sm opacity-80">{sub}</p>}</div>
    </div>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <div className="text-sm mb-1 opacity-80">{label}</div>
      {children}
    </label>
  )
}

export function Range({ label, value, min, max, step = 1, onChange, unit = '' }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; unit?: string
}) {
  return (
    <label className="block">
      <div className="text-sm mb-1 opacity-80 flex justify-between"><span>{label}</span><span>{value}{unit}</span></div>
      <input type="range" className="w-full accent-[var(--primary)]" value={value} min={min} max={max} step={step} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}

export function Empty({ icon, text, children }: { icon: string; text: string; children?: ReactNode }) {
  return (
    <div className="on-page !mx-auto text-center !py-12">
      <div aria-hidden className="mx-auto mb-4 w-20 h-20 rounded-full bg-[var(--primary)]/10 flex items-center justify-center text-4xl"><span className="[animation:bob_2.4s_ease-in-out_infinite]">{icon}</span></div>
      <div className="mb-4">{text}</div>
      {children}
    </div>
  )
}

/** אייקון של כרטיסייה: תמונה (אם הועלתה) או אימוג'י */
export function NodeIcon({ node, className = '', size = 40 }: { node: { icon: string; iconImage?: string }; className?: string; size?: number }) {
  if (node.iconImage) return <img src={node.iconImage} alt="" className={`object-contain rounded-lg ${className}`} style={{ width: size, height: size }} draggable={false} />
  return <span className={className}>{node.icon}</span>
}
