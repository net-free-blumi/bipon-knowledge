import DOMPurify from 'dompurify'

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 10)

export const emailKey = (email: string) => email.trim().toLowerCase()
/** מפתח בטוח ל-Realtime Database (אסור נקודות) */
export const rtdbEmailKey = (email: string) => emailKey(email).replace(/\./g, ',')

/** ניקוי HTML מתוכן זדוני */
export function sanitize(html: string): string {
  return DOMPurify.sanitize(html, {
    ADD_ATTR: ['target', 'dir', 'style', 'colspan', 'rowspan'],
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
  })
}

export function htmlToText(html: string): string {
  if (!html) return ''
  // מסמך מנותק: תמונות שבתוך הטקסט לא נטענות
  const d = new DOMParser().parseFromString(sanitize(html), 'text/html').body
  d.querySelectorAll('p,div,li,br,h1,h2,h3,h4,tr').forEach((el) => el.append(' '))
  return (d.textContent || '').replace(/\s+/g, ' ').trim()
}

export function formatTime(ts?: number): string {
  if (!ts) return ''
  return new Date(ts).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })
}

export function timeAgo(ts?: number): string {
  if (!ts) return ''
  const s = Math.round((Date.now() - ts) / 1000)
  if (s < 60) return 'עכשיו'
  const m = Math.round(s / 60)
  if (m < 60) return `לפני ${m} דק׳`
  const h = Math.round(m / 60)
  if (h < 24) return `לפני ${h} שע׳`
  const d = Math.round(h / 24)
  return `לפני ${d} ימים`
}

/** העתקה ללוח שעובדת גם במובייל וגם בדפדפנים ישנים */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* ננסה דרך חלופית */
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  ta.setSelectionRange(0, text.length)
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  ta.remove()
  return ok
}

export function youtubeEmbed(url: string): string | null {
  const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{6,})/)
  return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : null
}

export function isSafeUrl(url?: string): boolean {
  if (!url) return false
  try {
    const u = new URL(url, window.location.href)
    return ['http:', 'https:', 'tel:', 'mailto:'].includes(u.protocol)
  } catch {
    return false
  }
}

export const TAG_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#64748b']

export function hashColor(s: string): string {
  let h = 0
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0
  return TAG_COLORS[Math.abs(h) % TAG_COLORS.length]
}

export const normTag = (t: string) => t.replace(/^#/, '').trim().toLowerCase()

/** הסרת undefined מאובייקט לפני שמירה ב-Firestore */
export function clean<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T
}

export function readableTextColor(bg?: string): string | undefined {
  if (!bg || !/^#[0-9a-f]{6}$/i.test(bg)) return undefined
  const r = parseInt(bg.slice(1, 3), 16)
  const g = parseInt(bg.slice(3, 5), 16)
  const b = parseInt(bg.slice(5, 7), 16)
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#111827' : '#ffffff'
}

/** אחרי שכפול: גוללים אל העותק החדש ומהבהבים סביבו (בפלאפון העותק נוצר מתחת למסך ולא רואים אותו) */
export function revealElement(domId: string, timeoutMs = 5000) {
  const until = Date.now() + timeoutMs
  const tick = () => {
    const el = document.getElementById(domId)
    if (!el) { if (Date.now() < until) window.setTimeout(tick, 100); return }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el.classList.add('hl-flash')
    window.setTimeout(() => el.classList.remove('hl-flash'), 2300)
  }
  tick()
}
