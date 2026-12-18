import { useMemo, useState } from 'react'
import { useStore } from '../state/store'
import { useAuth } from '../state/auth'
import { childrenOf, descendants } from '../lib/tree'
import { moveOps } from '../lib/ops'
import { Modal } from './ui'
import type { KNode } from '../lib/types'

/** העברת כרטיסייה לקטגוריה אחרת (בחירה מעץ) */
export default function MoveDialog({ nodeId, onClose }: { nodeId: string; onClose: () => void }) {
  const { nodes, change, toast } = useStore()
  useAuth()
  const node = nodes.get(nodeId)!
  const [filter, setFilter] = useState('')
  const blocked = useMemo(() => new Set([nodeId, ...descendants(nodes, nodeId).map((d) => d.id)]), [nodes, nodeId])
  const rows = useMemo(() => {
    const out: { n: KNode; depth: number }[] = []
    const walk = (pid: string | null, depth: number) => {
      for (const c of childrenOf(nodes, pid)) {
        if (blocked.has(c.id)) continue
        out.push({ n: c, depth })
        walk(c.id, depth + 1)
      }
    }
    walk(null, 0)
    return filter ? out.filter((r) => r.n.title.includes(filter)) : out
  }, [nodes, blocked, filter])

  const move = async (target: string | null) => {
    const ops = moveOps(nodes, nodeId, target)
    if (typeof ops === 'string') return toast(ops, 'err')
    if (!ops.length) return onClose()
    const tName = target ? nodes.get(target)?.title : 'דף הבית'
    const r = await change(ops, `העברת "${node.title}" אל "${tName}"`, 'move')
    if (r !== 'error') onClose()
  }

  return (
    <Modal open onClose={onClose} title={`העברת "${node.title}" אל…`}>
      <input className="input mb-3" placeholder="סינון…" value={filter} onChange={(e) => setFilter(e.target.value)} />
      <div className="space-y-1">
        <button className="w-full text-right px-3 py-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 font-medium" onClick={() => move(null)}>🏠 דף הבית (רמה עליונה)</button>
        {rows.map(({ n, depth }) => (
          <button key={n.id} className={`w-full text-right px-3 py-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 ${n.id === node.parentId ? 'opacity-50' : ''}`}
            style={{ paddingInlineStart: 12 + depth * 20 }} onClick={() => move(n.id)}>
            {n.icon} {n.title}
          </button>
        ))}
      </div>
    </Modal>
  )
}
