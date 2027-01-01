/**
 * שכבת הנתונים: כל שינוי תוכן עובר דרך applyChange.
 * – מנהל: השינוי נכתב ישירות (commitOps) + נרשם בהיסטוריה + נשמרת גרסה קודמת.
 * – עובד: נוצרת "הצעת שינוי" (proposals) שממתינה לאישור המנהל.
 * חוקי האבטחה ב-Firestore אוכפים זאת גם בצד השרת: רק המנהל רשאי לכתוב לתוכן החי.
 */
import { collection, doc, getDoc, getDocs, query, where, limit } from './fs'
import { newId, q, restCommit, type RestWrite } from './rest'
import { ref, set, remove } from 'firebase/database'
import { db, rtdb } from './firebase'
import { isNodeCol, type AppUser, type ChangeOp, type KNode, type Proposal, type ThemeSettings, type UserPrefs, type Collection } from './types'
import { clean, emailKey, rtdbEmailKey, uid } from './util'
import { isAdminEmail } from './config'
import { isDemo } from './demo'
import { imageRefsIn, loadImage, takeImageOps, writeImages } from './images'

export interface Actor {
  uid: string
  email: string
  name: string
  photo: string
  isAdmin: boolean
}

export const defaultTheme: ThemeSettings = {
  primary: '#4f46e5',
  background: '#f1f5f9',
  backgroundDark: '#0b1120',
  cardBg: '#ffffff',
  cardBgDark: '#1e293b',
  fontFamily: 'Rubik',
  baseFontSize: 16,
  radius: 16,
  gap: 14,
  shadow: 'sm',
  colsMobile: 2,
  colsTablet: 3,
  colsDesktop: 4,
  colsWide: 6,
  cardMinHeight: 110,
  synonyms: [
    ['imei', 'קוד בדיקת מכשיר', 'בדיקת מכשיר', '*#06#', 'מספר סידורי'],
    ['שיאומי', 'xiaomi', 'רדמי', 'redmi', 'פוקו', 'poco'],
    ['אייפון', 'iphone', 'אפל', 'apple'],
    ['סמסונג', 'samsung', 'גלקסי', 'galaxy'],
    ['ניוד', 'ניודים', 'העברת מספר'],
  ],
}

export function makeNode(partial: Partial<KNode> & { parentId: string | null; title: string }, actor: Actor): KNode {
  const now = Date.now()
  return {
    id: uid(),
    icon: '📁',
    order: 1000,
    tags: [],
    blocks: [],
    style: {},
    pinned: false,
    deleted: false,
    deleteBatch: null,
    rev: 0,
    createdAt: now,
    createdBy: actor.email,
    updatedAt: now,
    updatedBy: actor.email,
    ...partial,
  }
}

function titleOf(op: ChangeOp): string {
  const a = (op.after ?? op.before ?? {}) as { title?: string; name?: string }
  return a.title ?? a.name ?? op.id
}

/** כתיבה ישירה של שינויים (מנהל בלבד – נאכף בחוקי האבטחה) */
export async function commitOps(
  allOps: ChangeOp[],
  actor: Actor,
  meta: { summary: string; proposal?: Proposal; rootOf?: (id: string) => string | null },
) {
  // קודם התמונות, כדי שתוכן שמפנה אליהן לא יעלה לאוויר לפניהן
  await writeImages(allOps.filter((o) => o.col === 'images'), meta.proposal?.authorEmail ?? actor.email)
  const ops = allOps.filter((o) => o.col !== 'images')
  const now = Date.now()
  const batchId = uid()
  // Firestore מגביל 500 פעולות לבאץ' – מחלקים
  const chunks: ChangeOp[][] = []
  // וגם לפי גודל: בקשה אחת לשרת מוגבלת ל-10MB, וכל פעולה נכתבת 3 פעמים (פריט, היסטוריה, גרסה) – תמונות מגדילות מאוד
  let cur: ChangeOp[] = []
  let curSize = 0
  for (const op of ops) {
    const sz = JSON.stringify(op).length * 3
    if (cur.length && (cur.length >= 120 || curSize + sz > 5_000_000)) { chunks.push(cur); cur = []; curSize = 0 }
    cur.push(op); curSize += sz
  }
  if (cur.length) chunks.push(cur)
  for (const chunk of chunks) {
    const batch: RestWrite[] = []
    for (const op of chunk) {
      const dpath = `${op.col}/${op.id}`
      let after = op.after ? { ...op.after } : null
      if (isNodeCol(op.col) && after) {
        const prevRev = (op.before as { rev?: number } | null)?.rev ?? 0
        after = { ...after, id: op.id, rev: prevRev + 1, updatedAt: now, updatedBy: meta.proposal?.authorEmail ?? actor.email }
      }
      if (op.action === 'delete' && !isNodeCol(op.col)) batch.push({ kind: 'delete', path: dpath })
      else if (after) batch.push({ kind: 'set', path: dpath, data: clean(after) })

      batch.push({ kind: 'set', path: `auditLogs/${newId()}`, data: clean({
        at: now,
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorName: actor.name,
        action: op.action,
        col: op.col,
        itemId: op.id,
        // היסטוריה גלויה לכל העובדים – לכן פריטים מהאזור הנעול נרשמים בלי תוכן
        itemTitle: op.col === 'privateNodes' ? '🔒 אזור מנהלים' : titleOf(op),
        rootId: op.col === 'nodes' && meta.rootOf ? meta.rootOf(op.id) : null,
        before: op.col === 'privateNodes' ? null : op.before ?? null,
        after: op.col === 'privateNodes' ? null : after ?? null,
        summary: ops.some((o) => o.col === 'privateNodes') ? '🔒 שינוי באזור המנהלים' : meta.summary,
        batchId,
        proposalId: meta.proposal?.id ?? null,
        proposedBy: meta.proposal?.authorName ?? null,
        proposedByEmail: meta.proposal?.authorEmail ?? null,
      }) })
      if (op.before && isNodeCol(op.col)) {
        batch.push({ kind: 'set', path: `${op.col === 'privateNodes' ? 'privateVersions' : 'versions'}/${newId()}`, data: clean({ itemId: op.id, col: op.col, at: now, by: actor.email, snapshot: op.before }) })
      }
    }
    if (meta.proposal) {
      batch.push({ kind: 'update', path: `proposals/${meta.proposal.id}`, data: {
        status: 'approved', reviewedAt: now, reviewerNote: '', authorSeen: false,
      } })
    }
    await restCommit(batch)
  }
}

/** שליחת שינוי: מנהל → מיידי, עובד → הצעה לאישור. מחזיר 'live' או 'proposed' */
export async function applyChange(
  ops: ChangeOp[],
  actor: Actor,
  summary: string,
  kind: string,
  rootOf?: (id: string) => string | null,
): Promise<'live' | 'proposed'> {
  if (!ops.length) return 'live'
  const taken = takeImageOps(ops)
  const all = [...taken.images, ...taken.ops]
  if (actor.isAdmin) {
    await commitOps(all, actor, { summary, rootOf })
    return 'live'
  }
  const p: Omit<Proposal, 'id'> = {
    summary,
    kind,
    ops: clean(all),
    status: 'pending',
    authorUid: actor.uid,
    authorEmail: actor.email,
    authorName: actor.name,
    authorPhoto: actor.photo,
    createdAt: Date.now(),
    authorSeen: true,
  }
  // הצעה היא מסמך אחד, והתמונות החדשות נמצאות בתוכה עד האישור
  if (new Blob([JSON.stringify(p)]).size > 1_000_000) throw Object.assign(new Error('proposal too large'), { code: 'too-large' })
  await restCommit([{ kind: 'set', path: `proposals/${newId()}`, data: p as unknown as Record<string, unknown> }])
  return 'proposed'
}

/** בדיקת התנגשויות: האם הפריט השתנה מאז שהעובד התחיל לערוך */
export async function findConflicts(p: Proposal): Promise<string[]> {
  const out: string[] = []
  for (const op of p.ops) {
    if (!isNodeCol(op.col) || op.action === 'create') continue
    const snap = await getDoc(doc(db, op.col, op.id))
    const cur = snap.data() as KNode | undefined
    if (cur && op.baseRev !== undefined && cur.rev !== op.baseRev) out.push(cur.title)
  }
  return out
}

export async function approveProposal(p: Proposal, admin: Actor, rootOf?: (id: string) => string | null) {
  // מעדכנים את ה-before למצב הנוכחי כדי שההיסטוריה והגרסאות יהיו מדויקות
  const ops: ChangeOp[] = []
  for (const op of p.ops) {
    if (isNodeCol(op.col) && op.action !== 'create') {
      const snap = await getDoc(doc(db, op.col, op.id))
      ops.push({ ...op, before: (snap.data() as Record<string, unknown>) ?? op.before ?? null })
    } else ops.push(op)
  }
  await commitOps(ops, admin, { summary: p.summary, proposal: p, rootOf })
}

export async function rejectProposal(p: Proposal, note: string) {
  await restCommit([{ kind: 'update', path: `proposals/${p.id}`, data: { status: 'rejected', reviewedAt: Date.now(), reviewerNote: note, authorSeen: false } }])
}
export async function cancelProposal(p: Proposal) {
  await restCommit([{ kind: 'update', path: `proposals/${p.id}`, data: { status: 'cancelled', reviewedAt: Date.now() } }])
}
export async function markProposalSeen(id: string) {
  await restCommit([{ kind: 'update', path: `proposals/${id}`, data: { authorSeen: true } }])
}

/* ---------------- ניהול משתמשים (מנהל בלבד) ---------------- */

/** מי רשאי לקרוא מ-Realtime Database (נוכחות ונעילות) */
async function setAllowed(email: string, on: boolean) {
  if (isDemo) return
  const r = ref(rtdb, `allowed/${rtdbEmailKey(email)}`)
  await (on ? set(r, true) : remove(r))
}

export async function upsertUser(email: string, name: string) {
  const id = emailKey(email)
  const existing = await getDoc(doc(db, 'users', id))
  const base: AppUser = existing.exists()
    ? { ...(existing.data() as AppUser), name: (existing.data() as AppUser).name || name, status: 'active' }
    : { email: id, name, photo: '', status: 'active', role: isAdminEmail(id) ? 'admin' : 'editor', addedAt: Date.now() }
  await restCommit([{ kind: 'set', path: `users/${id}`, data: clean(base) as unknown as Record<string, unknown> }])
  await setAllowed(id, true)
}

export async function setUserStatus(email: string, status: 'active' | 'blocked') {
  await restCommit([{ kind: 'update', path: `users/${emailKey(email)}`, data: { status } }])
  await setAllowed(email, status === 'active')
}

export async function removeUser(email: string) {
  await restCommit([{ kind: 'delete', path: `users/${emailKey(email)}` }])
  await setAllowed(email, false)
}

/** עדכון פרטי פרופיל של המשתמש עצמו (שם/תמונה/זמן אחרון) */
export async function touchSelf(email: string, data: { photo: string; uid: string }) {
  try {
    await restCommit([{ kind: 'update', path: `users/${emailKey(email)}`, data: { ...data, lastSeen: Date.now() } }])
  } catch {
    /* המשתמש עדיין לא קיים – לא קריטי */
  }
}

/* ---------------- העדפות אישיות ---------------- */

export const defaultPrefs: UserPrefs = { favorites: [], dark: null, columns: 0, compact: false }

export async function savePrefs(uidStr: string, prefs: Partial<UserPrefs>) {
  await restCommit([{ kind: 'merge', path: `userPrefs/${uidStr}`, data: clean(prefs) as Record<string, unknown> }])
}

/* ---------------- תגובות ---------------- */

export async function addComment(nodeId: string, text: string, actor: Actor) {
  await restCommit([{ kind: 'set', path: `comments/${newId()}`, data: {
    nodeId, text: text.slice(0, 4000), authorUid: actor.uid, authorName: actor.name, authorPhoto: actor.photo, at: Date.now(),
  } }])
}
export async function deleteComment(id: string) {
  await restCommit([{ kind: 'delete', path: `comments/${id}` }])
}
export async function loadComments(nodeId: string) {
  const s = await getDocs(query(collection(db, 'comments'), where('nodeId', '==', nodeId), limit(200)))
  return s.docs.map((d) => ({ id: d.id, ...d.data() }))
}

/* ---------------- גיבוי / ייצוא ---------------- */

export async function exportAll(): Promise<Record<string, unknown>> {
  const cols: string[] = ['nodes', 'privateNodes', 'tags', 'settings']
  const out: Record<string, unknown> = { exportedAt: new Date().toISOString(), version: 1 }
  for (const c of cols) {
    try {
      const s = await getDocs(collection(db, c))
      out[c] = s.docs.map((d) => ({ _id: d.id, ...d.data() }))
    } catch {
      /* אזור המנהלים לא זמין לעובדים – מדלגים */
    }
  }
  const images: Record<string, unknown>[] = []
  for (const ref of imageRefsIn(JSON.stringify([out.nodes, out.privateNodes]))) {
    const data = await loadImage(ref)
    if (data) images.push({ _id: ref.split('/').pop()!, data })
  }
  out.images = images
  return out
}

/** שחזור מגיבוי: כותב מחדש את כל הכרטיסיות/תגיות/הגדרות מקובץ JSON (מנהל בלבד) */
export async function importAll(data: Record<string, unknown>, actor: Actor, current: Map<string, KNode>) {
  const ops: ChangeOp[] = []
  for (const c of ['images', 'nodes', 'privateNodes', 'tags', 'settings'] as Collection[]) {
    const arr = (data[c] as Array<Record<string, unknown>>) || []
    for (const item of arr) {
      const { _id, ...rest } = item
      const id = String(_id)
      ops.push({
        col: c, id, action: 'restore', after: rest,
        before: isNodeCol(c) ? ((current.get(id) as unknown as Record<string, unknown>) ?? null) : null,
      })
    }
  }
  await commitOps(ops, actor, { summary: 'שחזור מגיבוי' })
  return ops.length
}

/** שם תצוגה ותפקיד למשתמש (מנהל ראשי בלבד). השם נשמר גם ב-settings/people כדי שכל העובדים יראו אותו */
export async function setUserName(email: string, name: string) {
  const id = emailKey(email)
  await restCommit([
    { kind: 'update', path: `users/${id}`, data: { name } },
    { kind: 'merge', path: 'settings/people', data: { names: { [id]: name } }, mask: [`names.${q(id)}`] },
  ])
}
export async function setUserRole(email: string, role: AppUser['role']) {
  await restCommit([{ kind: 'update', path: `users/${emailKey(email)}`, data: { role } }])
}
