/**
 * הגשר לאפליקציית האנדרואיד (android/). בדפדפן רגיל isNative=false וכלום מזה לא פועל.
 * האפליקציה מגישה את קבצי האתר מהמכשיר, ולכן הכניסה עם Google, שמירת קבצים והדפסה נעשות דרכה.
 */
interface Port { postMessage: (s: string) => void; onmessage: ((e: MessageEvent<string>) => void) | null }
const port = (window as unknown as { BiponNative?: Port }).BiponNative
export const isNative = !!port

let nextId = 0
const waiting = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>()
if (port) {
  port.onmessage = (e) => {
    const m = JSON.parse(e.data) as { id: number; result?: unknown; error?: string }
    const w = waiting.get(m.id)
    waiting.delete(m.id)
    if (m.error !== undefined) w?.reject(new Error(m.error))
    else w?.resolve(m.result as never)
  }
}

export function callNative<T = unknown>(method: string, args: object = {}): Promise<T> {
  if (!port) return Promise.reject(new Error('not-native'))
  return new Promise<T>((resolve, reject) => {
    const id = ++nextId
    waiting.set(id, { resolve: resolve as (v: never) => void, reject })
    port.postMessage(JSON.stringify({ id, method, args }))
  })
}

/** בחירת מקום לשמירה במכשיר ושמירת הקובץ */
export async function saveNative(name: string, blob: Blob) {
  const data = await new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
  await callNative('save', { name, type: blob.type.split(';')[0] || 'application/octet-stream', data }).catch(() => undefined)
}

/** צבע שורת הסטטוס ושורת הניווט, כמו התפריט העליון של האתר */
export function nativeColors(color: string, light: boolean) {
  const c = document.createElement('canvas').getContext('2d')
  if (!c) return
  c.fillStyle = color // ממיר כל צורת כתיבה של צבע ל-#rrggbb
  const bar = /^#[0-9a-f]{6}$/i.test(c.fillStyle) ? c.fillStyle : light ? '#ffffff' : '#1e293b'
  void callNative('colors', { bar, light }).catch(() => undefined)
}
