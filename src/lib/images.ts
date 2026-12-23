/**
 * תמונות שהועלו (גרירה / הדבקה / בחירה מהגלריה).
 *
 * כל תמונה נשמרת במסמך נפרד ולא בתוך הכרטיסייה, כי מסמך מוגבל ל-1MB, וכל עריכה כותבת את הכרטיסייה
 * שוב להיסטוריה. בתוך התוכן נשמרת רק הפניה קצרה: /kbimg/<id>.
 *
 * המסמכים נשמרים ב-versions/img_<id> (ובאזור הנעול ב-privateVersions/img_p_<id>): אוספים שלא ניתן
 * לשנות או למחוק בהם, ושחוקי האבטחה הקיימים כבר מכסים – מאושרים קוראים, מנהלים יוצרים.
 *
 * תמונה חדשה חיה בזיכרון עד לשמירת התוכן שמשתמש בה (takeImageOps), ולכן ביטול עריכה לא משאיר זבל בשרת.
 */
import { doc, getDoc } from 'firebase/firestore'
import { db } from './firebase'
import { restCommit } from './rest'
import { resizeImage } from './image'
import type { ChangeOp } from './types'
import { uid } from './util'

const PREFIX = '/kbimg/'
const REF_G = /\/kbimg\/((?:p_)?[a-z0-9]+)/g
const ID = /^(p_)?[a-z0-9]+$/
/** רק תמונות base64 רגילות. הערך מוכנס ל-HTML, לכן הבדיקה קשיחה */
const DATA = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/
const GUIDE_IMG_MAX = { side: 1280, bytes: 170_000 }

const cache = new Map<string, string>()
const loading = new Map<string, Promise<string | null>>()
const unsaved = new Set<string>()
/** תמונות חדשות שעברו למזהה של האזור הנעול בזמן השמירה */
const movedToPrivate = new Map<string, string>()

const idOf = (ref: string) => ref.slice(PREFIX.length)
const pathOf = (id: string) => (id.startsWith('p_') ? 'privateVersions' : 'versions') + `/img_${id}`

export const isImageRef = (url?: string): url is string => !!url && url.startsWith(PREFIX) && ID.test(idOf(url))
export const peekImage = (ref: string) => cache.get(idOf(ref))
export const imageRefsIn = (text: string) => [...new Set([...text.matchAll(REF_G)].map((m) => m[0]))]

/** מקטין את הקובץ ומחזיר הפניה שאפשר לשים בתוכן */
export async function addImage(file: File): Promise<string> {
  const data = await resizeImage(file, GUIDE_IMG_MAX.side, GUIDE_IMG_MAX.bytes)
  const id = uid()
  cache.set(id, data)
  unsaved.add(id)
  return PREFIX + id
}

export function loadImage(ref: string): Promise<string | null> {
  const id = idOf(ref)
  const hit = cache.get(id)
  if (hit) return Promise.resolve(hit)
  let p = loading.get(id)
  if (!p) {
    p = getDoc(doc(db, pathOf(id))).then((s) => {
      const data = s.data()?.data
      if (typeof data !== 'string' || !DATA.test(data)) return null
      cache.set(id, data)
      return data
    }).catch(() => null).finally(() => loading.delete(id))
    loading.set(id, p)
  }
  return p
}

/** מחליף הפניות בתמונות עצמן (לייצוא ולהדפסה) */
export async function embedImages(html: string): Promise<string> {
  const refs = imageRefsIn(html)
  await Promise.all(refs.map(loadImage))
  return html.replace(REF_G, (ref) => peekImage(ref) ?? '')
}

/**
 * מוצא תמונות שעוד לא נשמרו בתוך השינויים, ומחזיר פעולות שמירה עבורן.
 * תמונה חדשה שנכנסת לאזור הנעול מקבלת מזהה נעול, כדי שעובדים לא יוכלו לקרוא אותה.
 */
export function takeImageOps(ops: ChangeOp[]): { ops: ChangeOp[]; images: ChangeOp[] } {
  const images = new Map<string, ChangeOp>()
  const out = ops.map((op) => {
    if (!op.after) return op
    let json = JSON.stringify(op.after)
    if (op.col === 'privateNodes') {
      json = json.replace(REF_G, (ref, id: string) => {
        if (unsaved.has(id) && !id.startsWith('p_')) {
          const pid = `p_${id}`
          movedToPrivate.set(id, pid)
          cache.set(pid, cache.get(id)!)
          unsaved.delete(id)
          unsaved.add(pid)
        }
        const to = movedToPrivate.get(id)
        return to ? PREFIX + to : ref
      })
    }
    for (const ref of imageRefsIn(json)) {
      const id = idOf(ref)
      if (unsaved.has(id)) images.set(id, { col: 'images', id, action: 'create', before: null, after: { data: cache.get(id)! } })
    }
    return { ...op, after: JSON.parse(json) as Record<string, unknown> }
  })
  return { ops: out, images: [...images.values()] }
}

/** כתיבת התמונות לשרת (מנהל בלבד). אי אפשר לדרוס תמונה קיימת, לכן מדלגים עליה */
export async function writeImages(images: ChangeOp[], by: string) {
  for (const { id, after } of images) {
    const data = after?.data
    if (!ID.test(id) || typeof data !== 'string' || !DATA.test(data)) continue
    if (!unsaved.has(id) && (await getDoc(doc(db, pathOf(id)))).exists()) continue
    await restCommit([{ kind: 'set', path: pathOf(id), data: { itemId: `img_${id}`, data, at: Date.now(), by } }])
    unsaved.delete(id)
  }
}
