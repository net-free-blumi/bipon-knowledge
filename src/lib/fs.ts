/**
 * קריאה מ-Firestore. במצב רגיל אלה הפונקציות של Firebase כמו שהן.
 * בהדגמה לבודקי גוגל (lib/demo.ts) אותן פונקציות עובדות מול מסד קטן בזיכרון, ולכן כל המסכים עובדים באמת
 * (עריכה, אישורים, משתמשים, היסטוריה) בלי לפנות לשרת. סגירת האפליקציה מחזירה את תוכן הדוגמה.
 */
import {
  collection as fbCollection, doc as fbDoc, query as fbQuery, where as fbWhere, orderBy as fbOrderBy, limit as fbLimit,
  startAfter as fbStartAfter, getDoc as fbGetDoc, getDocs as fbGetDocs, onSnapshot as fbOnSnapshot,
} from 'firebase/firestore'
import { isDemo } from './demo'
import { demoSeed } from './demoSeed'
import type { RestWrite } from './rest'

type Data = Record<string, unknown>
type Filter = (rows: [string, Data][]) => [string, Data][]
interface Ref { path: string; filters?: Filter[] }

const docs = new Map<string, Data>(isDemo ? demoSeed() : [])
const watchers = new Set<() => void>()
const copy = <T,>(v: T): T => structuredClone(v)
const META = { hasPendingWrites: false, fromCache: false }

const docSnap = (path: string) => {
  const d = docs.get(path)
  return { id: path.split('/').pop()!, exists: () => !!d, data: () => d && copy(d), metadata: META }
}

function rowsOf({ path, filters = [] }: Ref) {
  const rows = [...docs].filter(([p]) => p.startsWith(`${path}/`))
  return filters.reduce((r, f) => f(r), rows)
}

function read(ref: Ref, seen: Map<string, string>) {
  if (ref.path.includes('/')) return docSnap(ref.path)
  const list = rowsOf(ref).map(([p]) => docSnap(p))
  const now = new Map(list.map((d) => [d.id, JSON.stringify(d.data())]))
  const changes = [
    ...list.filter((d) => seen.get(d.id) !== now.get(d.id)).map((d) => ({ type: seen.has(d.id) ? 'modified' : 'added', doc: d })),
    ...[...seen.keys()].filter((id) => !now.has(id)).map((id) => ({ type: 'removed', doc: { id, data: () => ({}) } })),
  ]
  seen.clear()
  now.forEach((v, k) => seen.set(k, v))
  return { docs: list, docChanges: () => changes, metadata: META }
}

const demo = {
  collection: (_db: unknown, path: string): Ref => ({ path }),
  doc: (_db: unknown, ...path: string[]): Ref => ({ path: path.join('/') }),
  query: (ref: Ref, ...filters: Filter[]): Ref => ({ path: ref.path, filters }),
  where: (field: string, op: string, value: unknown): Filter => (rows) =>
    rows.filter(([, d]) => (op === 'in' ? (value as unknown[]).includes(d[field]) : d[field] === value)),
  orderBy: (field: string, dir = 'asc'): Filter => (rows) =>
    [...rows].sort(([, a], [, b]) => ((a[field] as number) - (b[field] as number)) * (dir === 'desc' ? -1 : 1)),
  limit: (n: number): Filter => (rows) => rows.slice(0, n),
  startAfter: (last: { id: string }): Filter => (rows) => rows.slice(rows.findIndex(([p]) => p.endsWith(`/${last.id}`)) + 1),
  getDoc: async (ref: Ref) => docSnap(ref.path),
  getDocs: async (ref: Ref) => read(ref, new Map()),
  onSnapshot: (ref: Ref, ...args: unknown[]) => {
    const next = args.find((a) => typeof a === 'function') as (s: unknown) => void
    const seen = new Map<string, string>()
    let last: string | undefined
    const run = () => {
      const s = read(ref, seen)
      // מודיעים רק על שינוי אמיתי, כמו בשרת
      const key = 'docs' in s ? JSON.stringify([...seen]) : JSON.stringify(s.data() ?? null)
      if (key === last) return
      last = key
      next(s)
    }
    watchers.add(run)
    queueMicrotask(() => { if (watchers.has(run)) run() })
    return () => { watchers.delete(run) }
  },
}

/** כתיבה למסד של ההדגמה, באותו מבנה של הכתיבה לשרת (lib/rest.ts) */
export function demoCommit(writes: RestWrite[]) {
  for (const w of writes) {
    const cur = docs.get(w.path)
    if (w.kind === 'delete') docs.delete(w.path)
    else if (w.kind === 'set') docs.set(w.path, copy(w.data))
    else if (w.kind === 'arrayUnion') docs.set(w.path, { ...cur, [w.field]: [...new Set([...((cur?.[w.field] as unknown[]) ?? []), ...w.values])] })
    else if (w.kind === 'update' && !cur) throw Object.assign(new Error('not found'), { code: 'not-found' })
    else {
      // mask קיים רק לשדות מקוננים ברמה אחת (שמות תצוגה)
      const data = copy(w.data)
      if (w.kind === 'merge' && w.mask) for (const k of Object.keys(data)) data[k] = { ...(cur?.[k] as Data), ...(data[k] as Data) }
      docs.set(w.path, { ...cur, ...data })
    }
  }
  watchers.forEach((f) => f())
}

const firebase = {
  collection: fbCollection, doc: fbDoc, query: fbQuery, where: fbWhere, orderBy: fbOrderBy, limit: fbLimit,
  startAfter: fbStartAfter, getDoc: fbGetDoc, getDocs: fbGetDocs, onSnapshot: fbOnSnapshot,
}
const api = isDemo ? (demo as unknown as typeof firebase) : firebase
export const { collection, doc, query, where, orderBy, limit, startAfter, getDoc, getDocs, onSnapshot } = api
