/** בניית פעולות שינוי (ChangeOp) נפוצות */
import type { ChangeOp, Collection, KNode, Tag } from './types'
import { descendants, nextOrder, type NodeMap } from './tree'
import { clean, hashColor, normTag, uid } from './util'

const asRec = (n: unknown) => clean(n) as Record<string, unknown>

export const colOf = (n: KNode): Collection => (n.private ? 'privateNodes' : 'nodes')

export function updateNodeOp(before: KNode, after: KNode): ChangeOp {
  return { col: colOf(before), id: before.id, action: 'update', before: asRec(before), after: asRec(after), baseRev: before.rev }
}

export function createNodeOp(n: KNode): ChangeOp {
  return { col: colOf(n), id: n.id, action: 'create', before: null, after: asRec(n) }
}

/** תגיות חדשות שאינן קיימות עדיין במאגר התגיות */
export function newTagOps(tagIds: string[], existing: Map<string, Tag>): ChangeOp[] {
  const seen = new Set<string>()
  const out: ChangeOp[] = []
  for (const raw of tagIds) {
    const id = normTag(raw)
    if (!id || existing.has(id) || seen.has(id)) continue
    seen.add(id)
    out.push({ col: 'tags', id, action: 'create', before: null, after: { id, name: id, color: hashColor(id) } })
  }
  return out
}

export function allTagsOf(n: KNode): string[] {
  return [...n.tags, ...n.blocks.flatMap((b) => b.tags)]
}

/** מחיקה רכה של כרטיסייה וכל צאצאיה (ניתן לשחזר מסל המחזור) */
export function softDeleteOps(map: NodeMap, id: string): ChangeOp[] {
  const batchId = uid()
  const root = map.get(id)!
  return [root, ...descendants(map, id)].map((n) => updateNodeOp(n, { ...n, deleted: true, deleteBatch: batchId }))
}

export function restoreOps(map: NodeMap, n: KNode): ChangeOp[] {
  const group = n.deleteBatch ? [...map.values()].filter((x) => x.deleteBatch === n.deleteBatch) : [n]
  const out = group.map((x) => updateNodeOp(x, { ...x, deleted: false, deleteBatch: null }))
  // אם האב מחוק – מחזירים לשורש
  const parent = n.parentId ? map.get(n.parentId) : null
  if (parent && parent.deleted && parent.deleteBatch !== n.deleteBatch) {
    const op = out.find((o) => o.id === n.id)!
    op.after = { ...op.after!, parentId: null }
  }
  return out
}

/** שכפול כרטיסייה כולל כל תתי הכרטיסיות */
export function duplicateOps(map: NodeMap, id: string, actorEmail: string): ChangeOp[] {
  const src = map.get(id)!
  const idMap = new Map<string, string>()
  const all = [src, ...descendants(map, id)]
  all.forEach((n) => idMap.set(n.id, uid()))
  const now = Date.now()
  return all.map((n) => {
    const copy: KNode = {
      ...n,
      id: idMap.get(n.id)!,
      parentId: n.id === src.id ? n.parentId : idMap.get(n.parentId!)!,
      title: n.id === src.id ? `${n.title} (עותק)` : n.title,
      order: n.id === src.id ? n.order + 1 : n.order,
      blocks: n.blocks.map((b) => ({ ...b, id: uid() })),
      rev: 0, createdAt: now, updatedAt: now, createdBy: actorEmail, updatedBy: actorEmail, pinned: false,
    }
    return createNodeOp(copy)
  })
}

/** העתקה של כרטיסייה (עם כל מה שבתוכה) לקטגוריה אחרת – "העתק / הדבק" */
export function copyToOps(map: NodeMap, id: string, targetParent: string | null, actorEmail: string): ChangeOp[] | string {
  const src = map.get(id)
  if (!src) return 'הכרטיסייה שהועתקה כבר לא קיימת'
  const target = targetParent ? map.get(targetParent) : null
  const toPrivate = !!target?.private
  if (src.private && !toPrivate) return 'אי אפשר להדביק תוכן מהאזור הנעול מחוץ לו'
  const all = [src, ...descendants(map, id)]
  if (targetParent && all.some((n) => n.id === targetParent)) return 'אי אפשר להדביק כרטיסייה בתוך עצמה'
  const idMap = new Map<string, string>()
  all.forEach((n) => idMap.set(n.id, uid()))
  const now = Date.now()
  return all.map((n) => createNodeOp({
    ...n,
    id: idMap.get(n.id)!,
    parentId: n.id === src.id ? targetParent : idMap.get(n.parentId!)!,
    title: n.id === src.id && src.parentId === targetParent ? `${n.title} (עותק)` : n.title,
    order: n.id === src.id ? nextOrder(map, targetParent) : n.order,
    blocks: n.blocks.map((b) => ({ ...b, id: uid() })),
    private: toPrivate || undefined,
    rev: 0, createdAt: now, updatedAt: now, createdBy: actorEmail, updatedBy: actorEmail, pinned: false,
  }))
}

export function moveOps(map: NodeMap, id: string, newParent: string | null): ChangeOp[] | string {
  const n = map.get(id)!
  if (newParent === id) return 'אי אפשר להעביר כרטיסייה לתוך עצמה'
  if (newParent && descendants(map, id).some((d) => d.id === newParent)) return 'אי אפשר להעביר כרטיסייה לתוך תת-כרטיסייה שלה'
  if (n.parentId === newParent) return []
  const target = newParent ? map.get(newParent) : null
  if (!!target?.private !== !!n.private) return n.private ? 'אי אפשר להוציא כרטיסייה מהאזור הנעול' : 'אי אפשר להעביר כרטיסייה רגילה לאזור הנעול (צרו אותה מחדש בתוכו)'
  return [updateNodeOp(n, { ...n, parentId: newParent, order: nextOrder(map, newParent) })]
}

/** שינוי סדר – מחשב order חדש רק לפריטים שזזו */
export function reorderOps(ordered: KNode[]): ChangeOp[] {
  const ops: ChangeOp[] = []
  ordered.forEach((n, i) => {
    const order = (i + 1) * 1000
    if (n.order !== order) ops.push(updateNodeOp(n, { ...n, order }))
  })
  return ops
}
