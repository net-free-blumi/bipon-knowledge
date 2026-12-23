/** אפקטים ואנימציות. כולם נעצרים כשמכבים אנימציות (המחלקה calm על html) */
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Phone } from 'lucide-react'
import type { Block } from '../lib/types'
import { mix, onColor } from '../lib/contrast'
import { telHref } from '../lib/phone'

/* פס האור נע רק כשהריבוע על המסך, כדי לא לבזבז סוללה. המהירות קבועה: ריבוע גדול = סיבוב ארוך יותר */
let watcher: IntersectionObserver | null = null
const watch = (el: Element) => {
  watcher ??= new IntersectionObserver((entries) => {
    for (const { target, isIntersecting, boundingClientRect: r } of entries) {
      const s = (target as HTMLElement).style
      s.setProperty('--orbit-time', `${Math.min(24, Math.max(4, (r.width + r.height) * 2 / 260)).toFixed(1)}s`)
      target.toggleAttribute('data-on', isIntersecting)
    }
  }, { rootMargin: '40px' })
  watcher.observe(el)
  return () => watcher?.unobserve(el)
}

/** פס צבע שמסתובב סביב המסגרת של האלמנט שמכיל אותו (שצריך להיות relative) */
export function Orbit({ color, radius, width = 2 }: { color: string; radius?: number | string; width?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => (ref.current ? watch(ref.current) : undefined), [])
  return <span ref={ref} aria-hidden className="orbit" style={{ '--orbit': color, '--orbit-width': `${width}px`, borderRadius: radius } as CSSProperties} />
}

const TYPE_COLORS: Partial<Record<Block['type'], string>> = { note: '#f59e0b', info: '#0ea5e9', code: '#10b981', codes: '#10b981', phones: '#22c55e', link: '#8b5cf6', guide: '#ec4899', copy: '#6366f1', image: '#f97316', video: '#ef4444', table: '#14b8a6' }

/** צבע הפס: מה שנבחר לריבוע (מסגרת, ואז רקע), ואם לא נבחר כלום – צבע לפי סוג הפריט */
export function accentOf(st: { bg?: string; border?: string } | undefined, fallback: string): string {
  // הפס נע על המסגרת או על שפת הרקע, לכן הוא גוון בהיר או כהה יותר שלהם, אחרת לא רואים שהוא זז
  if (st?.border) return mix(st.border, onColor(st.border), 0.6)
  if (st?.bg) return mix(st.bg, onColor(st.bg), 0.55)
  return fallback
}
/** צבע קבוע לכרטיסייה שלא נבחר לה צבע */
const CARD_COLORS = ['#8b5cf6', '#ec4899', '#f59e0b', '#22c55e', '#0ea5e9', '#f97316', '#14b8a6', '#6366f1', '#ef4444']
export const cardColorOf = (id: string) => CARD_COLORS[[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % CARD_COLORS.length]

export const typeColor = (b: Block, primary: string) => TYPE_COLORS[b.type] ?? primary

/** כתמי צבע רכים שזזים לאט מאחורי הדף */
export const Aurora = () => <div aria-hidden className="aurora"><i /><i /><i /></div>

/** מספר שרץ מאפס עד הערך */
export function CountUp({ value }: { value: number }) {
  const [n, setN] = useState(value)
  const from = useRef(0)
  useEffect(() => {
    if (document.documentElement.classList.contains('calm')) { setN(value); return }
    const a = from.current, t0 = performance.now()
    let id = requestAnimationFrame(function step(t) {
      const p = Math.min(1, Math.max(0, (t - t0) / 900))
      const cur = Math.round(a + (value - a) * (1 - (1 - p) ** 3))
      from.current = cur
      setN(cur)
      if (p < 1) id = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(id)
  }, [value])
  return <span className="tabular-nums">{n}</span>
}

/** מילים שמתחלפות בשדה החיפוש */
export function Rotating({ words }: { words: string[] }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => { if (!document.hidden && !document.documentElement.classList.contains('calm')) setI((x) => (x + 1) % words.length) }, 2200)
    return () => window.clearInterval(t)
  }, [words.length])
  return <span key={i} className="swap inline-block">{words[i]}</span>
}

/** הטיה תלת-ממדית קלה אחרי העכבר (רק במחשב) */
export const tilt = {
  onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse') return
    const r = e.currentTarget.getBoundingClientRect(), s = e.currentTarget.style
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height
    s.setProperty('--rx', `${((0.5 - y) * 9).toFixed(1)}deg`)
    s.setProperty('--ry', `${((x - 0.5) * 9).toFixed(1)}deg`)
    s.setProperty('--mx', `${(x * 100).toFixed(0)}%`)
    s.setProperty('--my', `${(y * 100).toFixed(0)}%`)
  },
  onPointerLeave: (e: React.PointerEvent<HTMLElement>) => { for (const k of ['--rx', '--ry']) e.currentTarget.style.removeProperty(k) },
}

const CREDIT_PHONE = '0515157166'
/** קרדיט: פס קבוע בתחתית המסך, בכל דף */
export function Credit() {
  return (
    <footer className="credit fixed bottom-0 inset-x-0 z-30 bg-[var(--card)]/95 text-[var(--card-fg)] [--primary-text:var(--primary-on-card)] backdrop-blur safe-bottom">
      <span aria-hidden className="flow-line absolute top-0 inset-x-0" />
      <div className="h-10 flex items-center justify-center gap-2 text-sm">
        <span>קרדיט: <b>מ בלום</b></span>
        <a href={telHref(CREDIT_PHONE)} className="inline-flex items-center gap-1.5 h-10 px-2 font-semibold text-primary" aria-label={`חיוג למ בלום ${CREDIT_PHONE}`}>
          <Phone size={15} className="ring-bell" /><span dir="ltr">{CREDIT_PHONE}</span>
        </a>
      </div>
    </footer>
  )
}
