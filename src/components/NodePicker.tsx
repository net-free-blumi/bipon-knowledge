/** בחירת כרטיסייה מתוך עץ כל הכרטיסיות */
import { useMemo, useState } from 'react'
import { useStore } from '../state/store'
import { childrenOf } from '../lib/tree'
import type { KNode } from '../lib/types'
import { Modal } from './ui'

export default function NodePicker({ title, hide, currentId, allowRoot, onPick, onClose }: {
  title: string
  /** כרטיסיות שלא מוצגות, יחד עם כל מה שבתוכן */
  hide?: (n: KNode) => boolean
  currentId?: string | null
  allowRoot?: boolean
  onPick: (id: string | null) => void
  onClose: () => void
}) {
  const { nodes } = useStore()
  const [filter, setFilter] = useState('')
  const rows = useMemo(() => {
    const out: { n: KNode; depth: number }[] = []
    const walk = (pid: string | null, depth: number) => {
      for (const c of childrenOf(nodes, pid)) {
        if (hide?.(c)) continue
        out.push({ n: c, depth })
        walk(c.id, depth + 1)
      }
    }
    walk(null, 0)
    return filter ? out.filter((r) => r.n.title.includes(filter)) : out
  }, [nodes, hide, filter])
  const row = 'w-full text-right px-3 py-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10'
  return (
    <Modal open onClose={onClose} title={title}>
      <input className="input mb-3" placeholder="סינון…" value={filter} onChange={(e) => setFilter(e.target.value)} />
      <div className="space-y-1">
        {allowRoot && <button className={`${row} font-medium`} onClick={() => onPick(null)}>🏠 דף הבית (רמה עליונה)</button>}
        {rows.map(({ n, depth }) => (
          <button key={n.id} className={`${row} ${n.id === currentId ? 'opacity-75' : ''}`} style={{ paddingInlineStart: 12 + depth * 20 }} onClick={() => onPick(n.id)}>
            {n.icon} {n.title}
          </button>
        ))}
      </div>
    </Modal>
  )
}
