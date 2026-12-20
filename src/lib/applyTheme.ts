import type { ThemeSettings } from './types'

/** מחיל עיצוב כללי כמשתני CSS על הדף (משמש גם לתצוגה מקדימה בעמוד העיצוב) */
export function applyTheme(theme: ThemeSettings, dark: boolean) {
  const r = document.documentElement
  const p = (k: string, v: string) => r.style.setProperty(k, v)
  r.classList.toggle('dark', dark)
  p('--primary', theme.primary)
  p('--bg', dark ? theme.backgroundDark : theme.background)
  p('--card', dark ? theme.cardBgDark : theme.cardBg)
  p('--radius', `${theme.radius}px`)
  p('--gap', `${theme.gap}px`)
  p('--font', `'${theme.fontFamily}'`)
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
  p('--card-op', `${img ? theme.cardOpacity ?? 100 : 100}%`)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.primary)
}

/** Firestore לא מאפשר מערך בתוך מערך – המילים הנרדפות נשמרות כשורת טקסט לכל קבוצה */
export const themeToDoc = (t: ThemeSettings) => ({ ...t, synonyms: t.synonyms.map((g) => g.join(', ')) }) as unknown as Record<string, unknown>
export function themeFromDoc(d: Record<string, unknown> | undefined): Partial<ThemeSettings> {
  if (!d) return {}
  const syn = d.synonyms as unknown[] | undefined
  return { ...(d as Partial<ThemeSettings>), synonyms: Array.isArray(syn) ? syn.map((g) => Array.isArray(g) ? g as string[] : String(g).split(',').map((x) => x.trim()).filter(Boolean)) : undefined } as Partial<ThemeSettings>
}
