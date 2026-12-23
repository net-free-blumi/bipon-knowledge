/** הצגה והוספה של תמונות: תמונה בודדת, טקסט עשיר עם תמונות, הגדלה למסך מלא, אזור גרירה וכפתורי יישור */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { AlignCenter, AlignLeft, AlignRight, ImagePlus, X } from 'lucide-react'
import type { Align } from '../lib/types'
import { imageRefsIn, isImageRef, loadImage, addImage, peekImage } from '../lib/images'
import { sanitize } from '../lib/util'
import { legibleHtml } from '../lib/contrast'
import { linkPhones } from '../lib/phone'
import { useSurface } from './surface'
import { useStore } from '../state/store'

const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='

/* ---------------- הגדלה למסך מלא ---------------- */

let zoomed: string | null = null
const subs = new Set<() => void>()
const zoom = (src: string | null) => { zoomed = src; subs.forEach((f) => f()) }

export function LightboxHost() {
  const src = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => zoomed)
  useEffect(() => {
    if (!src) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') zoom(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [src])
  if (!src) return null
  return (
    <div role="dialog" aria-modal="true" aria-label="תמונה מוגדלת" className="fixed inset-0 z-[110] bg-black/90 overflow-auto flex p-3 fade-in" onClick={() => zoom(null)}>
      <img src={src} alt="" className="m-auto max-w-full pop-in" />
      <button type="button" className="icon-btn fixed top-3 left-3 bg-black/70 text-white ring-1 ring-white/50" aria-label="סגירה"><X size={22} /></button>
    </div>
  )
}

/* ---------------- הצגה ---------------- */

/** טוען תמונות שהועלו, ומרענן את הרכיב כשהן מגיעות. מחזיר את אלה שלא נמצאו */
function useImages(refs: string[]): Set<string> {
  const [missing, setMissing] = useState<Set<string>>(new Set())
  const [, tick] = useState(0)
  const key = refs.join()
  useEffect(() => {
    let on = true
    for (const ref of key ? key.split(',') : []) {
      if (peekImage(ref)) continue
      void loadImage(ref).then((data) => {
        if (!on) return
        if (data) tick((n) => n + 1)
        else setMissing((m) => new Set(m).add(ref))
      })
    }
    return () => { on = false }
  }, [key])
  return missing
}

export function Img({ url, alt = '', className = '', style, zoomable }: { url: string; alt?: string; className?: string; style?: CSSProperties; zoomable?: boolean }) {
  const isRef = isImageRef(url)
  const missing = useImages(isRef ? [url] : [])
  const src = isRef ? peekImage(url) : url
  if (missing.has(url)) return <span className="text-sm opacity-75">🖼️ התמונה לא נטענה. נסו לרענן את הדף</span>
  if (!src) return <span className="inline-block w-full max-w-60 h-36 rounded-lg animate-pulse bg-black/10 dark:bg-white/10" aria-label="טוען תמונה" />
  return <img src={src} alt={alt} loading="lazy" decoding="async" className={`${zoomable ? 'cursor-zoom-in' : ''} ${className}`} style={style}
    onClick={zoomable ? (e) => { e.stopPropagation(); zoom(src) } : undefined} />
}

/** טקסט עשיר לתצוגה, כולל תמונות שהועלו */
export function RichHtml({ html, className = '', dir, zoomable, empty }: { html: string; className?: string; dir?: string; zoomable?: boolean; empty?: string }) {
  const surface = useSurface()
  const clean = useMemo(() => linkPhones(legibleHtml(sanitize(html), surface)), [html, surface])
  const refs = useMemo(() => imageRefsIn(clean), [clean])
  useImages(refs)
  let shown = clean || empty || ''
  for (const ref of refs) shown = shown.replaceAll(`src="${ref}"`, `src="${peekImage(ref) ?? BLANK}"`)
  return <div className={`rich ${zoomable ? 'rich-zoom' : ''} ${className}`} dir={dir || 'auto'} dangerouslySetInnerHTML={{ __html: shown }}
    onClick={zoomable ? (e) => {
      const t = e.target
      if (t instanceof HTMLImageElement && !t.closest('a')) { e.stopPropagation(); zoom(t.src) }
    } : undefined} />
}

/* ---------------- הוספה ---------------- */

export const imagesIn = (dt: DataTransfer | null) => [...(dt?.files ?? [])].filter((f) => f.type.startsWith('image/'))

/** מעלה קבצים ומחזיר הפניות. שגיאה בקובץ אחד לא עוצרת את האחרים */
export function useUpload() {
  const { toast } = useStore()
  const [busy, setBusy] = useState(false)
  const upload = async (files: File[]): Promise<string[]> => {
    if (!files.length) return []
    setBusy(true)
    const out: string[] = []
    for (const f of files) {
      try { out.push(await addImage(f)) } catch (e) { toast(`${f.name}: ${(e as Error).message}`, 'err') }
    }
    setBusy(false)
    return out
  }
  return { busy, upload }
}

/** מאזינים לגרירה והדבקה של קובצי תמונה על אזור. אם עורך פנימי כבר טיפל באירוע, לא עושים כלום */
export function useImageDrop(onFiles: (files: File[]) => void, enabled = true) {
  const [over, setOver] = useState(false)
  const handlers = !enabled ? {} : {
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes('Files')) return
      e.preventDefault()
      e.stopPropagation()
      setOver(true)
    },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false) },
    onDrop: (e: React.DragEvent) => {
      setOver(false)
      if (e.defaultPrevented) { e.stopPropagation(); return }
      const files = imagesIn(e.dataTransfer)
      if (!files.length) return
      e.preventDefault()
      e.stopPropagation()
      onFiles(files)
    },
    onPaste: (e: React.ClipboardEvent) => {
      if (e.defaultPrevented) { e.stopPropagation(); return }
      const files = imagesIn(e.clipboardData)
      if (!files.length) return
      e.preventDefault()
      e.stopPropagation()
      onFiles(files)
    },
  }
  return { over, handlers }
}

/** כפתור הוספת תמונה: לחיצה פותחת גלריה/מצלמה/קבצים, ואפשר גם לגרור לתוכו */
export function ImageAdd({ onAdd, label = 'הוספת תמונה', hint = 'או לגרור לכאן, או להדביק', multiple = true, className = '' }: {
  onAdd: (refs: string[]) => void; label?: string; hint?: string; multiple?: boolean; className?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const { busy, upload } = useUpload()
  const take = (files: File[]) => void upload(multiple ? files : files.slice(0, 1)).then((refs) => { if (refs.length) onAdd(refs) })
  const { over, handlers } = useImageDrop(take)
  return (
    <>
      <input ref={input} type="file" accept="image/*" multiple={multiple} hidden
        onChange={(e) => { take([...(e.target.files ?? [])]); e.target.value = '' }} />
      <button type="button" disabled={busy} {...handlers} onClick={(e) => { e.stopPropagation(); input.current?.click() }}
        className={`w-full flex flex-wrap items-center justify-center gap-x-2 rounded-xl border-2 border-dashed px-3 py-3 text-sm font-medium transition ${over ? 'border-[var(--primary)] bg-[var(--primary)]/15' : 'border-black/20 dark:border-white/20 hover:border-[var(--primary)]'} ${className}`}>
        <ImagePlus size={18} />{busy ? 'מעלה…' : over ? 'לשחרר כאן' : label}
        {!busy && !over && <span className="hidden sm:inline font-normal opacity-75">{hint}</span>}
      </button>
    </>
  )
}

/* ---------------- יישור ---------------- */

const ALIGNS = [['right', AlignRight, 'לימין'], ['center', AlignCenter, 'לאמצע'], ['left', AlignLeft, 'לשמאל']] as const

/** ימין / אמצע / שמאל. לחיצה על הבחירה הנוכחית מחזירה לברירת המחדל */
export function AlignButtons({ value, onChange, label, light }: { value?: Align; onChange: (a: Align | undefined) => void; label?: string; light?: boolean }) {
  return (
    <span role="group" aria-label={`יישור ${label ?? ''}`} className="inline-flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
      {label && <span className="text-xs opacity-80 ml-1">{label}</span>}
      {ALIGNS.map(([a, Icon, t]) => (
        <button key={a} type="button" title={`יישור ${t}`} aria-label={`יישור ${label ? label + ' ' : ''}${t}`} aria-pressed={value === a} onClick={() => onChange(value === a ? undefined : a)}
          className={`h-9 w-9 rounded-md flex items-center justify-center ${light ? (value === a ? 'bg-[var(--on-primary)] text-[var(--primary)]' : 'hover:bg-black/20') : value === a ? 'bg-[var(--primary)] text-[var(--on-primary)]' : 'hover:bg-black/10 dark:hover:bg-white/10'}`}><Icon size={17} /></button>
      ))}
    </span>
  )
}
