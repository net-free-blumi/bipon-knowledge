/**
 * קריאות: כל צבע טקסט נבדק מול הרקע שעליו הוא מוצג.
 * אם הניגודיות נמוכה מתקן הנגישות (WCAG AA, 4.5) הצבע מותאם בתצוגה בלבד; מה שנשמר לא משתנה.
 */
type RGB = [number, number, number]
export const AA = 4.5
/** מרווח מעל התקן לריבועים, כי שורות וכפתורים בתוכם צובעים מעט את הרקע */
export const ROOMY = 7
const DARK = '#0f172a'
const LIGHT = '#ffffff'

/** צבע CSS (hex או rgb) למספרים. null = לא צבע אטום שאפשר לבדוק */
export function parseColor(c?: string | null): RGB | null {
  const s = c?.trim() ?? ''
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s)
  if (short) return [1, 2, 3].map((i) => parseInt(short[i] + short[i], 16)) as RGB
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(s)
  if (hex) return [1, 2, 3].map((i) => parseInt(hex[i], 16)) as RGB
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(s)
  if (rgb && (rgb[4] === undefined || parseFloat(rgb[4]) === (rgb[4].endsWith('%') ? 100 : 1))) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]
  if (!s || typeof document === 'undefined' || !/^[a-z]+$/i.test(s)) return null
  return named(s)
}

/** שמות צבעים (red, white) מגיעים מטקסט שהודבק מ-Word או מאתרים */
function named(name: string): RGB | null {
  if (/^(transparent|inherit|initial|unset|revert|currentcolor)$/i.test(name)) return null
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#010203'
  ctx.fillStyle = name
  return ctx.fillStyle === '#010203' ? null : parseColor(ctx.fillStyle)
}

const toHex = (c: RGB) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
const blend = (a: RGB, b: RGB, t: number) => a.map((v, i) => v + (b[i] - v) * t) as RGB

function luminance(c: RGB): number {
  const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function ratio(a: RGB, b: RGB): number {
  const x = luminance(a), y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

export function contrast(a: string, b: string): number {
  const x = parseColor(a), y = parseColor(b)
  return x && y ? ratio(x, y) : 21
}

/** ערבוב שני צבעים: t=0 הראשון, t=1 השני */
export function mix(a: string, b: string, t: number): string {
  const x = parseColor(a), y = parseColor(b)
  return x && y ? toHex(blend(x, y, t)) : a
}

/** טקסט כהה או לבן: מה שנקרא טוב יותר על הרקע. על צבעי ביניים (אדום, כחול) רק שחור מלא מספיק */
export function onColor(bg: string): string {
  const light = contrast(LIGHT, bg), dark = contrast(DARK, bg)
  if (Math.max(light, dark) < 5) return contrast('#000000', bg) > light ? '#000000' : LIGHT
  return light >= dark ? LIGHT : DARK
}

/** טקסט על כפתור בצבע הראשי: לבן כל עוד הוא קריא */
export const onButton = (bg: string) => (contrast(LIGHT, bg) >= AA ? LIGHT : onColor(bg))

/** אותו צבע אם הוא קריא על הרקע, אחרת הגוון הקרוב ביותר שלו שכן נקרא */
export function legible(fg: string, bg: string, min = AA): string {
  const f = parseColor(fg), b = parseColor(bg)
  if (!f || !b || ratio(f, b) >= min) return fg
  const end = onColor(bg)
  // שחור, לבן ואפור: אין גוון לשמור עליו
  if (Math.max(...f) - Math.min(...f) < 40) return end
  const to = parseColor(end)!
  for (let t = 0.1; t < 1; t += 0.1) {
    const c = blend(f, to, t)
    if (ratio(c, b) >= min + 0.4) return toHex(c)
  }
  return end
}

/** צבע הטקסט בריבוע לפי הרקע והצבע שנבחרו. undefined = הצבע הרגיל של האתר */
export function textOn(color: string | undefined, bg: string | undefined, card: string): string | undefined {
  if (color) return legible(color, bg || card, ROOMY)
  return bg ? onColor(bg) : undefined
}

/** מתקן צבעים שנבחרו בתוך טקסט עשיר: צבע שלא נקרא על הרקע, או טקסט בהיר על מרקר בהיר */
export function legibleHtml(html: string, surface: string): string {
  if (!/color|background/i.test(html)) return html
  const body = new DOMParser().parseFromString(html, 'text/html').body
  const walk = (el: Element, bg: string) => {
    for (const child of el.children) {
      let on = bg
      if (child instanceof HTMLElement) {
        const own = parseColor(child.style.backgroundColor)
        const fg = child.style.color || child.getAttribute('color') || ''
        if (own) on = toHex(own)
        if (parseColor(fg)) child.style.color = legible(toHex(parseColor(fg)!), on, 5)
        else if (own) child.style.color = onColor(on)
      }
      // לקטע קוד יש רקע כהה משלו
      walk(child, child.tagName === 'PRE' ? DARK : on)
    }
  }
  walk(body, surface)
  return body.innerHTML
}

/** רקע שטקסט כהה או לבן נקרא עליו בנוחות, גם טקסט משני. גוון ביניים (סגול, אפור בינוני) מוכהה או מובהר מעט */
export function readableCard(card: string): string {
  const c = parseColor(card)
  if (!c) return card
  const fg = onColor(card)
  const away = parseColor(fg === LIGHT ? '#000000' : LIGHT)!
  for (let t = 0; t < 1; t += 0.05) {
    const out = toHex(blend(c, away, t))
    if (contrast(fg, out) >= 8) return t ? out : card
  }
  return card
}

/** הפיקסל הגרוע ביותר שיכול להיות מאחורי כרטיסייה שקופה */
const worstPixel = (card: string, dim: number): RGB => {
  const v = onColor(card) === LIGHT ? 255 * (1 - dim / 100) : 0
  return [v, v, v]
}

/** הצבע שמולו בודקים טקסט: הכרטיסייה עצמה, או הכרטיסייה השקופה מעל המקום הכי בעייתי בתמונה */
export function cardBackdrop(card: string, opacity: number, dim = 0): string {
  const c = parseColor(card)
  return c && opacity < 100 ? toHex(blend(worstPixel(card, dim), c, opacity / 100)) : card
}

/** האטימות הנמוכה ביותר לכרטיסיות מעל תמונת רקע, שבה הטקסט עדיין נקרא על כל תמונה */
export function minCardOpacity(card: string, dim = 0): number {
  const fg = onColor(card)
  for (let op = 40; op < 100; op += 5) {
    const bg = cardBackdrop(card, op, dim)
    // נבדק טקסט משני (מעט שקוף) בתוך שורה מוצללת, שהוא החלש ביותר בכרטיסייה
    if (contrast(mix(bg, fg, 0.75), bg) >= AA + 1) return op
  }
  return 100
}
