/**
 * ייבוא תוכן מקובץ (kb-import): מצרף כרטיסיות ובלוקים לעץ הקיים.
 * – כרטיסייה עם אותו שם תחת אותו אב → משתמשים בקיימת ומוסיפים לה רק בלוקים חדשים.
 * – בלוק שזהה לבלוק קיים → מדלגים (אפשר להריץ את אותו קובץ פעמיים בלי כפילויות).
 * – private:true בכרטיסייה ראשית → אזור נעול; הילדים יורשים.
 */
import type { Block, ChangeOp, CodeItem, KNode, Tag } from './types'
import { childrenOf, nextOrder, type NodeMap } from './tree'
import { createNodeOp, newTagOps, updateNodeOp } from './ops'
import { makeNode, type Actor } from './data'
import { normTag, uid } from './util'
import { defaultClick } from '../components/BlockEditor'

export interface ImportBlock {
  type: Block['type']
  content?: string
  url?: string
  onClick?: Block['onClick']
  tags?: string[]
  items?: Omit<CodeItem, 'id'>[]
}
export interface ImportNode {
  title: string
  icon?: string
  private?: boolean
  pinned?: boolean
  tags?: string[]
  style?: KNode['style']
  blocks?: ImportBlock[]
  children?: ImportNode[]
}
export interface ImportFile {
  kind: 'kb-import'
  version: 1
  tags?: Tag[]
  tree: ImportNode[]
}

const sig = (b: Pick<Block, 'type' | 'content' | 'url' | 'items'>) =>
  JSON.stringify([b.type, (b.content ?? '').trim(), b.url ?? '', (b.items ?? []).map((i) => [i.title, i.code, i.note])])

export function isImportFile(x: unknown): x is ImportFile {
  return !!x && typeof x === 'object' && (x as ImportFile).kind === 'kb-import' && Array.isArray((x as ImportFile).tree)
}

export function buildImportOps(file: ImportFile, map: NodeMap, existingTags: Map<string, Tag>, actor: Actor) {
  const work = new Map(map) // עותק עבודה כדי לחשב סדר ולמצוא כרטיסיות שנוצרו בקובץ עצמו
  const created = new Map<string, KNode>()
  const updated = new Map<string, { before: KNode; after: KNode }>()
  const allTags = new Set<string>()
  let newCards = 0
  let newBlocks = 0

  const toBlock = (b: ImportBlock): Block => ({
    id: uid(),
    type: b.type,
    content: b.content ?? '',
    url: b.url,
    onClick: b.onClick ?? defaultClick(b.type),
    tags: (b.tags ?? []).map(normTag),
    ...(b.items ? { items: b.items.map((i) => ({ id: uid(), title: i.title ?? '', code: i.code ?? '', note: i.note ?? '' })) } : {}),
  })

  const walk = (list: ImportNode[], parentId: string | null, inheritedPrivate: boolean) => {
    for (const src of list) {
      const isPrivate = inheritedPrivate || !!src.private
      const tags = (src.tags ?? []).map(normTag)
      tags.forEach((t) => allTags.add(t))
      const blocks = (src.blocks ?? []).map(toBlock)
      blocks.forEach((b) => b.tags.forEach((t) => allTags.add(t)))

      const existing = childrenOf(work, parentId).find((n) => n.title.trim() === src.title.trim() && !!n.private === isPrivate)
      let node: KNode
      if (existing) {
        const base = updated.get(existing.id)?.after ?? created.get(existing.id) ?? existing
        const have = new Set(base.blocks.map(sig))
        const add = blocks.filter((b) => !have.has(sig(b)))
        const mergedTags = [...new Set([...base.tags, ...tags])]
        node = { ...base, blocks: [...base.blocks, ...add], tags: mergedTags }
        newBlocks += add.length
        if (created.has(existing.id)) created.set(existing.id, node)
        else if (add.length || mergedTags.length !== base.tags.length) updated.set(existing.id, { before: updated.get(existing.id)?.before ?? existing, after: node })
      } else {
        node = makeNode({
          parentId, title: src.title.trim(), icon: src.icon ?? '📁', order: nextOrder(work, parentId),
          tags, blocks, style: src.style ?? {}, pinned: !!src.pinned, private: isPrivate,
        }, actor)
        created.set(node.id, node)
        newCards++
        newBlocks += blocks.length
      }
      work.set(node.id, node)
      if (src.children?.length) walk(src.children, node.id, isPrivate)
    }
  }
  walk(file.tree, null, false)

  const tagOps: ChangeOp[] = []
  for (const t of file.tags ?? []) {
    const id = normTag(t.id || t.name)
    if (!existingTags.has(id)) tagOps.push({ col: 'tags', id, action: 'create', before: null, after: { id, name: t.name, color: t.color } })
  }
  const known = new Map(existingTags)
  tagOps.forEach((o) => known.set(o.id, o.after as unknown as Tag))
  const ops: ChangeOp[] = [
    ...tagOps,
    ...newTagOps([...allTags], known),
    ...[...created.values()].map(createNodeOp),
    ...[...updated.values()].map(({ before, after }) => updateNodeOp(before, after)),
  ]
  return { ops, newCards, newBlocks, updatedCards: updated.size }
}
