/**
 * כתיבה ל-Firestore דרך REST (fetch רגיל) במקום ערוץ ה-WebChannel של ה-SDK.
 * אצל המשתמש ב-Chrome ערוץ הכתיבה של ה-SDK נתקע (הקריאה עובדת), ושינויים "נתקעו בדרך".
 * כאן כל שמירה היא בקשה אחת: מצליחה מיד או נכשלת עם שגיאה ברורה. חוקי האבטחה חלים כרגיל.
 */
import { isDemo } from './demo'
import { demoCommit } from './fs'
import { auth, firebaseConfig, useEmulators } from './firebase'
import { uid } from './util'

type V = Record<string, unknown>
const ROOT = () => `projects/${firebaseConfig.projectId}/databases/(default)/documents`

function enc(v: unknown): V {
  if (v === null || v === undefined) return { nullValue: null }
  if (typeof v === 'boolean') return { booleanValue: v }
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }
  if (typeof v === 'string') return { stringValue: v }
  if (Array.isArray(v)) return { arrayValue: { values: v.filter((x) => x !== undefined).map(enc) } }
  if (typeof v === 'object') return { mapValue: { fields: encFields(v as V) } }
  return { stringValue: String(v) }
}
function encFields(o: V): Record<string, V> {
  const f: Record<string, V> = {}
  for (const [k, val] of Object.entries(o)) if (val !== undefined) f[k] = enc(val)
  return f
}
export const q = (k: string) => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) ? k : '`' + k.replace(/[`\\]/g, '\\$&') + '`')

export type RestWrite =
  | { kind: 'set'; path: string; data: V }
  | { kind: 'update'; path: string; data: V } // שדות עליונים בלבד; המסמך חייב להתקיים
  | { kind: 'merge'; path: string; data: V; mask?: string[] } // כמו update אבל יוצר אם לא קיים; mask = נתיבי שדות מדויקים (לשדות מקוננים)
  | { kind: 'delete'; path: string }
  | { kind: 'arrayUnion'; path: string; field: string; values: unknown[] }

export const newId = () => uid() + uid().slice(0, 4)

export async function restCommit(writes: RestWrite[]): Promise<void> {
  if (!writes.length) return
  if (isDemo) return demoCommit(writes)
  const user = auth.currentUser
  if (!user) throw Object.assign(new Error('לא מחובר'), { code: 'unauthenticated' })
  const token = await user.getIdToken()
  const name = (p: string) => `${ROOT()}/${p}`
  const body = {
    writes: writes.map((w) => {
      switch (w.kind) {
        case 'set': return { update: { name: name(w.path), fields: encFields(w.data) } }
        case 'update': return { update: { name: name(w.path), fields: encFields(w.data) }, updateMask: { fieldPaths: Object.keys(w.data).map(q) }, currentDocument: { exists: true } }
        case 'merge': return { update: { name: name(w.path), fields: encFields(w.data) }, updateMask: { fieldPaths: w.mask ?? Object.keys(w.data).map(q) } }
        case 'delete': return { delete: name(w.path) }
        case 'arrayUnion': return { transform: { document: name(w.path), fieldTransforms: [{ fieldPath: q(w.field), appendMissingElements: { values: w.values.map(enc) } }] } }
      }
    }),
  }
  const ctrl = new AbortController()
  const t = window.setTimeout(() => ctrl.abort(), 30000)
  try {
    const res = await fetch(`${useEmulators ? 'http://127.0.0.1:8080' : 'https://firestore.googleapis.com'}/v1/${ROOT()}:commit`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body), signal: ctrl.signal,
    })
    if (!res.ok) {
      const j = await res.json().catch(() => ({})) as { error?: { status?: string; message?: string } }
      const code = j.error?.status === 'PERMISSION_DENIED' ? 'permission-denied' : (j.error?.status ?? String(res.status)).toLowerCase()
      throw Object.assign(new Error(j.error?.message ?? `HTTP ${res.status}`), { code })
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw Object.assign(new Error('השרת לא ענה אחרי 30 שניות'), { code: 'deadline-exceeded' })
    throw e
  } finally { window.clearTimeout(t) }
}
