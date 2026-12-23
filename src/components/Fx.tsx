/** אפקטים ואנימציות. כולם נעצרים כשמכבים אנימציות (המחלקה calm על html) */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigationType, type NavigateFunction } from 'react-router-dom'
import { Phone } from 'lucide-react'
import type { Block } from '../lib/types'
import { mix, onColor } from '../lib/contrast'
import { telHref } from '../lib/phone'

/* פס האור: שני כתמי צבע שנעים על היקף הריבוע. התנועה היא translate בלבד, ולכן כרטיס המסך מריץ אותה
   גם כשהדף עסוק. נעים רק כשהריבוע על המסך. המהירות קבועה: ריבוע גדול = סיבוב ארוך יותר */
const run = (el: Element, w: number, h: number) => {
  const size = `${w}x${h}`
  if (!w || !h || el.getAttribute('data-size') === size) return
  el.setAttribute('data-size', size)
  const half = w + h
  const at = [[0, 0], [w, 0], [w, h], [0, h], [0, 0]].map(([x, y]) => `${x}px ${y}px`)
  const duration = Math.min(24, Math.max(4, half * 2 / 260)) * 1000
  ;[...el.children].forEach((dot, i) => {
    const old = dot.getAnimations()[0]
    const next = dot.animate({ translate: at, offset: [0, w / half / 2, 0.5, 0.5 + w / half / 2, 1] }, { duration, iterations: Infinity, delay: -i * duration / 2 })
    if (old) old.cancel()
    if (!el.hasAttribute('data-on')) next.pause()
  })
}
let sizes: ResizeObserver | null = null
let watcher: IntersectionObserver | null = null
const watch = (el: Element) => {
  sizes ??= new ResizeObserver((entries) => { for (const { target: t } of entries) if (t.hasAttribute('data-on')) run(t, t.clientWidth, t.clientHeight) })
  watcher ??= new IntersectionObserver((entries) => {
    for (const { target: t, isIntersecting } of entries) {
      t.toggleAttribute('data-on', isIntersecting)
      if (isIntersecting) run(t, t.clientWidth, t.clientHeight)
      for (const dot of t.children) for (const a of dot.getAnimations()) { if (isIntersecting) a.play(); else a.pause() }
    }
  })
  watcher.observe(el)
  sizes.observe(el)
  return () => { watcher?.unobserve(el); sizes?.unobserve(el) }
}

/** פס צבע שמסתובב סביב המסגרת של האלמנט שמכיל אותו (שצריך להיות relative) */
export function Orbit({ color, radius, width = 2 }: { color: string; radius?: number | string; width?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => (ref.current ? watch(ref.current) : undefined), [])
  return <span ref={ref} aria-hidden className="orbit" style={{ '--orbit': color, '--orbit-width': `${width}px`, borderRadius: radius } as CSSProperties}><i /><i /></span>
}

/** הילה שנושמת סביב הריבוע, וברק שעובר עליו פעם אחת כשהוא נכנס למסך */
export function Glow({ color, radius }: { color: string; radius?: number | string }) {
  const style = { '--orbit': color, borderRadius: radius } as CSSProperties
  return <><span aria-hidden className="glow" style={style} /><span aria-hidden className="sheen" style={style} /></>
}

/* ---------- כניסה בגלילה ----------
   אלמנט עם rise wait מחכה שיגיעו אליו. מה שנכנס יחד למסך מקבל השהיה מדורגת */
let revealer: IntersectionObserver | null = null
export const reveal = (el: HTMLElement | null) => {
  if (!el || el.hasAttribute('data-in')) return
  revealer ??= new IntersectionObserver((entries) => {
    let i = 0
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue
      ;(target as HTMLElement).style.setProperty('--i', String(i++))
      target.setAttribute('data-in', '')
      revealer!.unobserve(target)
    }
  })
  revealer.observe(el)
}

/* ---------- מעברים בין דפים ---------- */
const calm = () => document.documentElement.classList.contains('calm')
let arrived: (() => void) | null = null

/** הכרטיסייה שנלחצה גדלה והופכת לדף שלה. בדפדפן שלא תומך: מעבר רגיל */
export function morphTo(card: HTMLElement | null, to: string, nav: NavigateFunction) {
  if (!card || calm() || !document.startViewTransition) { nav(to); return }
  let hero: HTMLElement | null = null
  card.style.viewTransitionName = 'hero'
  const t = document.startViewTransition(async () => {
    // מחכים שהדף החדש יצויר. אם משהו נתקע לא משאירים מסך קפוא
    const ready = new Promise<void>((ok) => { arrived = ok; window.setTimeout(ok, 500) })
    nav(to)
    await ready
    arrived = null
    card.style.viewTransitionName = ''
    hero = document.getElementById('page-hero')
    if (hero) { hero.style.viewTransitionName = 'hero'; hero.style.animation = 'none' }
  })
  t.ready.catch(() => undefined)
  void t.finished.finally(() => { card.style.viewTransitionName = ''; if (hero) hero.style.viewTransitionName = '' })
}

/** בכל מעבר לדף חדש: מתחילים מלמעלה, והתוכן נכנס בתנועה */
export function RouteFx() {
  const { pathname, search } = useLocation()
  const type = useNavigationType()
  const last = useRef(pathname)
  useLayoutEffect(() => {
    if (last.current === pathname) return
    last.current = pathname
    if (type !== 'POP' && !new URLSearchParams(search).has('b')) window.scrollTo(0, 0)
    if (arrived) arrived()
    else if (!calm()) document.querySelector('main')?.animate([{ opacity: 0, translate: type === 'POP' ? '-36px 0' : '36px 0' }, {}], { duration: 520, easing: 'cubic-bezier(.16,1,.3,1)' })
  }, [pathname, search, type])
  return null
}

/** החלפת מצב כהה/בהיר: הצבעים החדשים נפתחים כעיגול מהכפתור */
export function themeSwap(from: HTMLElement, apply: () => void) {
  if (calm() || !document.startViewTransition) { apply(); return }
  const r = from.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
  const root = document.documentElement
  root.classList.add('vt-theme')
  const t = document.startViewTransition(() => flushSync(apply))
  void t.ready.then(() => root.animate(
    { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px at ${x}px ${y}px)`] },
    { duration: 700, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' },
  )).catch(() => undefined)
  void t.finished.finally(() => root.classList.remove('vt-theme'))
}

/** גל אור מתחת לאצבע בכל לחיצה על כפתור, קישור או כרטיסייה */
export function PressLight() {
  useEffect(() => {
    const on = (e: PointerEvent) => {
      if (calm() || !(e.target instanceof Element) || !e.target.closest('button:not(:disabled), a, [role="button"], [role="link"]')) return
      const el = document.createElement('span')
      el.className = 'press-light'
      el.style.left = `${e.clientX}px`
      el.style.top = `${e.clientY}px`
      document.body.append(el)
      el.addEventListener('animationend', () => el.remove())
    }
    window.addEventListener('pointerdown', on, { passive: true })
    return () => window.removeEventListener('pointerdown', on)
  }, [])
  return null
}

/** טעינה: טבעות אור מסתובבות סביב הסמל. אותו עיצוב מופיע גם ב-index.html, לפני שהאתר עצמו נטען */
export function Loader({ text = 'טוען את המאגר' }: { text?: string }) {
  return (
    <div className="loader" role="status">
      <div className="loader-rings" aria-hidden><i /><i /><i /><b>📱</b></div>
      <div className="loader-text">{text}</div>
      <div className="loader-bar" aria-hidden />
    </div>
  )
}

/** כותרת שנכנסת מילה אחרי מילה */
export function Words({ text }: { text: string }) {
  return <>{text.split(' ').map((w, i) => <span key={`${i}${w}`} className="word" style={{ '--i': i } as CSSProperties}><span>{w}</span>{' '}</span>)}</>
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
    <footer className="credit fixed bottom-0 inset-x-0 z-30 bg-[var(--card)] text-[var(--card-fg)] [--primary-text:var(--primary-on-card)] safe-bottom">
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
