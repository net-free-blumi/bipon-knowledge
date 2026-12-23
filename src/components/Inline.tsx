/**
 * עריכה חיה במקום: טקסט שנראה רגיל, ובמצב עריכה של מנהל – לוחצים עליו ומשנים ישירות.
 * השמירה קורית כשיוצאים מהשדה (או Enter בשדה של שורה אחת). Esc מבטל.
 */
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { RichHtml } from './Img'

const RichText = lazy(() => import('./RichText'))

export function InlineText({ value, onSave, multiline, placeholder, className = '', style, dir = 'auto', ltr }: {
  value: string
  onSave: (v: string) => void
  multiline?: boolean
  placeholder?: string
  className?: string
  style?: CSSProperties
  dir?: 'auto' | 'rtl' | 'ltr'
  ltr?: boolean
}) {
  const [v, setV] = useState(value)
  const focused = useRef(false)
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if (!focused.current) setV(value) }, [value])
  // גובה אוטומטי לפי התוכן
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => { el.style.height = '0px'; el.style.height = `${el.scrollHeight}px` }
    fit()
    // כשהרוחב משתנה (סיבוב הטלפון, שינוי רוחב הריבוע) השורות נשברות אחרת
    let w = el.offsetWidth
    const ro = new ResizeObserver(() => { if (el.offsetWidth !== w) { w = el.offsetWidth; fit() } })
    ro.observe(el)
    return () => ro.disconnect()
  }, [v])
  const commit = () => { focused.current = false; if (v !== value) onSave(multiline ? v : v.replace(/\n/g, ' ')) }
  return (
    <textarea ref={ref} rows={1} value={v} placeholder={placeholder} dir={ltr ? 'ltr' : dir} spellCheck={false}
      onClick={(e) => e.stopPropagation()}
      onFocus={() => { focused.current = true }}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') { setV(value); focused.current = false; (e.target as HTMLTextAreaElement).blur() }
        if (e.key === 'Enter' && !multiline) { e.preventDefault(); (e.target as HTMLTextAreaElement).blur() }
      }}
      title="לחצו כדי לערוך"
      className={`inline-edit block w-full resize-none overflow-hidden bg-transparent outline-none rounded-md ${ltr ? 'text-left' : ''} ${className}`}
      style={style} />
  )
}

/** טקסט עשיר: מוצג כרגיל, לחיצה פותחת את העורך העשיר במקום עצמו */
export function InlineRich({ value, onSave, className = '', dir, eager, placeholder = 'לחצו כדי לכתוב…' }: { value: string; onSave: (html: string) => void; className?: string; dir?: string; /** לעדכן בכל הקלדה ולא רק בסיום */ eager?: boolean; placeholder?: string }) {
  const [open, setOpen] = useState(false)
  const [html, setHtml] = useState(value)
  const [initial, setInitial] = useState(value)
  useEffect(() => { if (!open) setHtml(value) }, [value, open])
  if (!open) {
    return (
      <div className={`inline-edit cursor-text rounded-md min-h-6 ${className}`} title="לחצו כדי לערוך" role="button" tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setInitial(value); setOpen(true) } }}
        onClick={(e) => { e.stopPropagation(); setInitial(value); setOpen(true) }}>
        <RichHtml html={value} dir={dir} empty={`<p style="opacity:.75">${placeholder}</p>`} />
      </div>
    )
  }
  return (
    <div onClick={(e) => e.stopPropagation()} className="space-y-2">
      <Suspense fallback={<div className="h-24 animate-pulse rounded-xl bg-black/5" />}>
        <RichText value={html} onChange={(v) => { setHtml(v); if (eager) onSave(v) }} />
      </Suspense>
      <div className="flex gap-2 justify-end">
        <button type="button" className="btn btn-soft !min-h-9" onClick={() => { setHtml(initial); if (eager) onSave(initial); setOpen(false) }}>ביטול</button>
        <button type="button" className="btn btn-primary !min-h-9" onClick={() => { if (html !== value) onSave(html); setOpen(false) }}>סיום</button>
      </div>
    </div>
  )
}
