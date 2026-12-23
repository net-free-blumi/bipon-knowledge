/** זיהוי מספרי טלפון ישראליים בתוך טקסט, כדי שלחיצה עליהם תחייג */
// תו לפני ואחרי: לא ספרה ולא * או #, כדי לא לתפוס חלק ממספר חשבון או מקוד כמו *#06#
const BODY = String.raw`(?:(?:\+972[-\s]?|0)(?:5\d|7[2-9]|[23489])[-\s]?\d{3}[-\s]?\d{4}|1[-\s]?[578]00[-\s]?\d{3}[-\s]?\d{3})`
const find = () => new RegExp(String.raw`(^|[^\d*#+/=_-])(${BODY})(?![\d*#/_-])`, 'g')

export const telHref = (num: string) => `tel:${num.replace(/[^\d+*#]/g, '').replace(/#/g, '%23')}`

/** האם הערך כולו הוא מספר טלפון */
export const isPhone = (s: string) => new RegExp(`^${BODY}$`).test(s.trim())

/** מפרק טקסט לקטעים: רגיל, או מספר טלפון */
export function splitPhones(text: string): { text: string; phone?: boolean }[] {
  const out: { text: string; phone?: boolean }[] = []
  let at = 0
  for (const m of text.matchAll(find())) {
    const start = m.index + m[1].length
    if (start > at) out.push({ text: text.slice(at, start) })
    out.push({ text: m[2], phone: true })
    at = start + m[2].length
  }
  if (at < text.length) out.push({ text: text.slice(at) })
  return out
}

/** הופך מספרי טלפון בתוך HTML (אחרי ניקוי) לקישורי חיוג. לתצוגה בלבד, לא נשמר */
export function linkPhones(html: string): string {
  if (!find().test(html)) return html
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
  const texts: Text[] = []
  while (walker.nextNode()) texts.push(walker.currentNode as Text)
  for (const t of texts) {
    if (t.parentElement?.closest('a, pre, code')) continue
    const parts = splitPhones(t.data)
    if (!parts.some((p) => p.phone)) continue
    t.replaceWith(...parts.map((p) => {
      if (!p.phone) return doc.createTextNode(p.text)
      const a = doc.createElement('a')
      a.href = telHref(p.text); a.dir = 'ltr'; a.className = 'tel'; a.textContent = p.text
      return a
    }))
  }
  return doc.body.innerHTML
}

/** מכשיר מגע (פלאפון, טאבלט): לחיצה על מספר מחייגת. במחשב היא מעתיקה */
export const canDial = () => window.matchMedia('(hover: none) and (pointer: coarse)').matches
