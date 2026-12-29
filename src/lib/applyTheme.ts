import { isNative, nativeColors } from './native'
import type { ThemeSettings } from './types'
import { cardBackdrop, legible, minCardOpacity, onButton, onColor, readableCard } from './contrast'

/** הצבעים שמוצגים בפועל, אחרי בדיקת קריאות */
export function themeColors(theme: ThemeSettings, dark: boolean) {
  const card = readableCard(dark ? theme.cardBgDark : theme.cardBg)
  const dim = theme.bgDim ?? 0
  const opacity = theme.bgImage ? Math.max(theme.cardOpacity ?? 100, minCardOpacity(card, dim)) : 100
  return { bg: dark ? theme.backgroundDark : theme.background, card, opacity, backdrop: cardBackdrop(card, opacity, dim) }
}

/** מחיל עיצוב כללי כמשתני CSS על הדף (משמש גם לתצוגה מקדימה בעמוד העיצוב) */
export function applyTheme(theme: ThemeSettings, dark: boolean) {
  const r = document.documentElement
  const p = (k: string, v: string) => r.style.setProperty(k, v)
  const { bg, card, opacity, backdrop } = themeColors(theme, dark)
  // הגוונים הכהים נקבעים לפי הכרטיסייה בפועל: אפשר לבחור כרטיסייה בהירה גם במצב כהה, ולהפך
  const darkCard = onColor(card) === '#ffffff'
  r.classList.toggle('dark', darkCard)
  r.style.colorScheme = darkCard ? 'dark' : 'light'
  p('--page-fg', onColor(bg))
  p('--card-fg', onColor(card))
  p('--on-primary', onButton(theme.primary))
  p('--primary-on-card', legible(theme.primary, backdrop))
  p('--danger', legible(darkCard ? '#fca5a5' : '#b91c1c', backdrop))
  p('--primary-text', legible(theme.primary, bg))
  p('--primary', theme.primary)
  p('--bg', bg)
  p('--card', card)
  p('--radius', `${theme.radius}px`)
  p('--gap', `${theme.gap}px`)
  p('--font', `'${theme.fontFamily}'`)
  // מסך הטעינה (index.html) נפתח בפעם הבאה כבר בצבעים האלה
  try { localStorage.setItem('kb-boot', JSON.stringify([bg, onColor(bg), theme.primary])) } catch { /* גלישה פרטית */ }
  p('--base', `${theme.baseFontSize}px`)
  const img = !!theme.bgImage
  r.classList.toggle('has-bg-image', img)
  if (img) p('--bg-image', `url("${theme.bgImage}")`)
  else r.style.removeProperty('--bg-image')
  const fit = theme.bgFit ?? 'cover'
  p('--bg-size', fit === 'repeat' ? 'auto' : fit === 'stretch' ? '100% 100%' : fit)
  p('--bg-repeat', fit === 'repeat' ? 'repeat' : 'no-repeat')
  p('--bg-pos', theme.bgPos ?? 'center')
  p('--bg-dim', String((theme.bgDim ?? 0) / 100))
  p('--bg-blur', `${theme.bgBlur ?? 0}px`)
  p('--card-op', `${opacity}%`)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.primary)
  if (isNative) nativeColors(card, !darkCard)
}

/** Firestore לא מאפשר מערך בתוך מערך – המילים הנרדפות נשמרות כשורת טקסט לכל קבוצה */
export const themeToDoc = (t: ThemeSettings) => ({ ...t, synonyms: t.synonyms.map((g) => g.join(', ')) }) as unknown as Record<string, unknown>
/** קבוצה מברירת המחדל הישנה: שמות של סינונים שונים אינם מילים נרדפות (חיפוש "הדרן" הציג גם נטסמארט ועסקן) */
const OLD_FILTER_GROUP = 'סינון,סינונים,נטסמארט,הדרן,עסקן'
export function themeFromDoc(d: Record<string, unknown> | undefined): Partial<ThemeSettings> {
  if (!d) return {}
  const syn = d.synonyms as unknown[] | undefined
  const synonyms = Array.isArray(syn)
    ? syn.map((g) => Array.isArray(g) ? g as string[] : String(g).split(',').map((x) => x.trim()).filter(Boolean)).filter((g) => g.join(',') !== OLD_FILTER_GROUP)
    : undefined
  return { ...(d as Partial<ThemeSettings>), synonyms } as Partial<ThemeSettings>
}
