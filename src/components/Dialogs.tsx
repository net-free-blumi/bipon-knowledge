/**
 * חלונות שאלה ידידותיים באמצע המסך – במקום ההודעות של הדפדפן (confirm / prompt / alert).
 * שימוש: if (!(await askConfirm('למחוק?'))) return
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AlertTriangle, HelpCircle, Info } from 'lucide-react'

type Kind = 'confirm' | 'text' | 'alert'
interface Req {
  id: number
  kind: Kind
  title: string
  message?: string
  okText: string
  cancelText: string
  danger?: boolean
  placeholder?: string
  initial?: string
  resolve: (v: unknown) => void
}

let queue: Req[] = []
let seq = 0
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
const push = (r: Omit<Req, 'id' | 'resolve'>) => new Promise<unknown>((resolve) => { queue = [...queue, { ...r, id: ++seq, resolve }]; emit() })
const done = (id: number, v: unknown) => {
  const r = queue.find((q) => q.id === id)
  queue = queue.filter((q) => q.id !== id)
  emit()
  r?.resolve(v)
}

export interface AskOpts { message?: string; okText?: string; cancelText?: string; danger?: boolean }

/** שאלת כן/לא. מחזיר true אם אישרו */
export const askConfirm = (title: string, o: AskOpts = {}) =>
  push({ kind: 'confirm', title, message: o.message, okText: o.okText ?? 'אישור', cancelText: o.cancelText ?? 'ביטול', danger: o.danger }) as Promise<boolean>

/** בקשת טקסט. מחזיר את הטקסט, או null אם ביטלו */
export const askText = (title: string, o: AskOpts & { placeholder?: string; initial?: string; ltr?: boolean } = {}) =>
  push({ kind: 'text', title, message: o.message, okText: o.okText ?? 'אישור', cancelText: o.cancelText ?? 'ביטול', placeholder: o.placeholder, initial: o.initial }) as Promise<string | null>

/** הודעה עם כפתור "הבנתי" */
export const showAlert = (title: string, message?: string) =>
  push({ kind: 'alert', title, message, okText: 'הבנתי', cancelText: '' }) as Promise<void>

export function DialogHost() {
  const q = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => queue)
  const cur = q[0]
  if (!cur) return null
  return <DialogBox key={cur.id} r={cur} />
}

function DialogBox({ r }: { r: Req }) {
  const [text, setText] = useState(r.initial ?? '')
  const okRef = useRef<HTMLButtonElement>(null)
  const inRef = useRef<HTMLInputElement>(null)
  const cancelVal = r.kind === 'confirm' ? false : r.kind === 'text' ? null : undefined
  const okVal = () => (r.kind === 'confirm' ? true : r.kind === 'text' ? text : undefined)

  useEffect(() => {
    if (r.kind === 'text') { inRef.current?.focus(); inRef.current?.select() } else okRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); done(r.id, cancelVal) } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const Icon = r.danger ? AlertTriangle : r.kind === 'alert' ? Info : HelpCircle
  const ltr = r.initial?.startsWith('http')
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]" onMouseDown={() => done(r.id, cancelVal)}>
      <div role="alertdialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}
        className="panel dark:text-slate-100 w-full max-w-sm shadow-2xl p-5 text-center pop-in">
        <div className={`mx-auto mb-3 w-12 h-12 rounded-full flex items-center justify-center ${r.danger ? 'bg-red-100 text-red-600 dark:bg-red-500/15' : 'bg-[var(--primary)]/10 text-[var(--primary)]'}`}>
          <Icon size={24} />
        </div>
        <div className="font-bold text-lg leading-snug break-words">{r.title}</div>
        {r.message && <div className="mt-2 text-sm opacity-75 whitespace-pre-line break-words">{r.message}</div>}
        {r.kind === 'text' && (
          <input ref={inRef} className="input mt-4" dir={ltr ? 'ltr' : 'auto'} value={text} placeholder={r.placeholder}
            onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && done(r.id, text)} />
        )}
        <div className="mt-5 flex gap-2">
          <button ref={okRef} className={`btn flex-1 ${r.danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => done(r.id, okVal())}>{r.okText}</button>
          {r.kind !== 'alert' && <button className="btn btn-soft flex-1" onClick={() => done(r.id, cancelVal)}>{r.cancelText}</button>}
        </div>
      </div>
    </div>
  )
}
