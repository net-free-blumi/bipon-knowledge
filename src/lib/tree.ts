/** פונקציות עזר לעבודה עם עץ הכרטיסיות (parentId) */
import type { KNode } from './types'

export type NodeMap = Map<string, KNode>

export function childrenOf(map: NodeMap, parentId: string | null): KNode[] {
  const out: KNode[] = []
  for (const n of map.values()) if (!n.deleted && n.parentId === parentId) out.push(n)
  return out.sort((a, b) => a.order - b.order || a.createdAt - b.createdAt)
}

export function pathTo(map: NodeMap, id: string | null): KNode[] {
  const path: KNode[] = []
  const seen = new Set<string>()
  let cur = id ? map.get(id) : undefined
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id)
    path.unshift(cur)
    cur = cur.parentId ? map.get(cur.parentId) : undefined
  }
  return path
}

export function rootOf(map: NodeMap, id: string): string | null {
  return pathTo(map, id)[0]?.id ?? null
}

export function descendants(map: NodeMap, id: string, includeDeleted = false): KNode[] {
  const out: KNode[] = []
  const stack = [id]
  while (stack.length) {
    const pid = stack.pop()!
    for (const n of map.values()) {
      if (n.parentId === pid && (includeDeleted || !n.deleted)) {
        out.push(n)
        stack.push(n.id)
      }
    }
  }
  return out
}

/** האם הכרטיסייה גלויה (לא מחוקה וגם אף אב שלה לא מחוק) */
export function isVisible(map: NodeMap, n: KNode): boolean {
  let cur: KNode | undefined = n
  const seen = new Set<string>()
  while (cur && !seen.has(cur.id)) {
    if (cur.deleted) return false
    seen.add(cur.id)
    cur = cur.parentId ? map.get(cur.parentId) : undefined
  }
  return true
}

export function nextOrder(map: NodeMap, parentId: string | null): number {
  const kids = childrenOf(map, parentId)
  return kids.length ? kids[kids.length - 1].order + 1000 : 1000
}
