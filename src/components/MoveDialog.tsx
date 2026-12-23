import { useCallback, useMemo } from 'react'
import { useStore } from '../state/store'
import { descendants } from '../lib/tree'
import { moveOps } from '../lib/ops'
import type { KNode } from '../lib/types'
import NodePicker from './NodePicker'

/** העברת כרטיסייה לקטגוריה אחרת (בחירה מעץ) */
export default function MoveDialog({ nodeId, onClose }: { nodeId: string; onClose: () => void }) {
  const { nodes, change, toast } = useStore()
  const node = nodes.get(nodeId)!
  const blocked = useMemo(() => new Set([nodeId, ...descendants(nodes, nodeId).map((d) => d.id)]), [nodes, nodeId])
  const hide = useCallback((n: KNode) => blocked.has(n.id), [blocked])

  const move = async (target: string | null) => {
    const ops = moveOps(nodes, nodeId, target)
    if (typeof ops === 'string') return toast(ops, 'err')
    if (!ops.length) return onClose()
    const tName = target ? nodes.get(target)?.title : 'דף הבית'
    const r = await change(ops, `העברת "${node.title}" אל "${tName}"`, 'move')
    if (r !== 'error') onClose()
  }

  return <NodePicker title={`העברת "${node.title}" אל…`} hide={hide} currentId={node.parentId} allowRoot onPick={(id) => void move(id)} onClose={onClose} />
}
