/** ניהול תגיות + תצוגת כל הפריטים של תגית אחת או כמה תגיות יחד */
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../state/store'
import { isVisible, pathTo } from '../lib/tree'
import { Tags as TagsIcon } from 'lucide-react'
import { TagChip, Empty, ColorField, PageTitle } from '../components/ui'
import BlockView from '../components/BlockView'
import { updateNodeOp } from '../lib/ops'
import type { ChangeOp, Tag } from '../lib/types'
import { normTag } from '../lib/util'
import { askConfirm } from '../components/Dialogs'

export function useTagCounts() {
  const { nodes } = useStore()
  return useMemo(() => {
    const cnt = new Map<string, number>()
    for (const n of nodes.values()) {
      if (!isVisible(nodes, n)) continue
      for (const t of new Set([...n.tags, ...n.blocks.flatMap((b) => b.tags)])) cnt.set(t, (cnt.get(t) || 0) + 1)
    }
    return cnt
  }, [nodes])
}

export default function Tags() {
  const { tag } = useParams()
  return tag ? <TagItems initial={decodeURIComponent(tag)} /> : <TagList />
}

function TagList() {
  const { tags, editMode, change, nodes } = useStore()
  const counts = useTagCounts()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<Tag | null>(null)
  const all = useMemo(() => {
    const ids = new Set([...tags.keys(), ...counts.keys()])
    return [...ids].filter((t) => !q || t.includes(normTag(q))).sort((a, b) => (counts.get(b) || 0) - (counts.get(a) || 0))
  }, [tags, counts, q])

  const saveTag = async (orig: Tag, next: Tag) => {
    const newId = normTag(next.name)
    const ops: ChangeOp[] = []
    if (newId !== orig.id) {
      // שינוי שם: מעדכנים בכל הכרטיסיות והבלוקים
      for (const n of nodes.values()) {
        const has = n.tags.includes(orig.id) || n.blocks.some((b) => b.tags.includes(orig.id))
        if (!has) continue
        const rep = (arr: string[]) => [...new Set(arr.map((t) => (t === orig.id ? newId : t)))]
        ops.push(updateNodeOp(n, { ...n, tags: rep(n.tags), blocks: n.blocks.map((b) => ({ ...b, tags: rep(b.tags) })) }))
      }
      ops.push({ col: 'tags', id: orig.id, action: 'delete', before: { ...orig }, after: null })
      ops.push({ col: 'tags', id: newId, action: 'create', before: null, after: { id: newId, name: next.name.replace(/^#/, ''), color: next.color } })
    } else {
      ops.push({ col: 'tags', id: orig.id, action: 'update', before: { ...orig }, after: { ...orig, name: next.name.replace(/^#/, ''), color: next.color } })
    }
    const r = await change(ops, `עדכון תגית #${orig.name}`, 'tag')
    if (r !== 'error') setEdit(null)
  }
  const deleteTag = async (t: Tag) => {
    if (!(await askConfirm(`למחוק את התגית #${t.name}?`, { message: 'התגית תוסר מכל הפריטים.', okText: 'כן, למחוק', danger: true }))) return
    const ops: ChangeOp[] = []
    for (const n of nodes.values()) {
      if (!(n.tags.includes(t.id) || n.blocks.some((b) => b.tags.includes(t.id)))) continue
      ops.push(updateNodeOp(n, { ...n, tags: n.tags.filter((x) => x !== t.id), blocks: n.blocks.map((b) => ({ ...b, tags: b.tags.filter((x) => x !== t.id) })) }))
    }
    if (tags.has(t.id)) ops.push({ col: 'tags', id: t.id, action: 'delete', before: { ...t }, after: null })
    await change(ops, `מחיקת תגית #${t.name}`, 'tag')
    setEdit(null)
  }

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <PageTitle icon={<TagsIcon size={22} />} sub="לחיצה על תגית מציגה את כל מה שמסומן בה">תגיות</PageTitle>
      <input className="input max-w-md" placeholder="חיפוש תגית…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="panel shadow-sm p-4 flex flex-wrap gap-2">
        {all.map((t) => (
          <span key={t} className="inline-flex items-center gap-1">
            <TagChip tag={t} count={counts.get(t) || 0} onClick={() => nav(`/tags/${encodeURIComponent(t)}`)} />
            {editMode && <button className="chip-btn" title={`עריכת התגית ${tags.get(t)?.name ?? t}`} onClick={() => setEdit(tags.get(t) ?? { id: t, name: t, color: '#64748b' })}>✏️</button>}
          </span>
        ))}
        {!all.length && <Empty icon="🏷️" text="אין תגיות" />}
      </div>
      {!editMode && <p className="on-page text-xs">כדי לשנות שם או צבע של תגית, עברו למצב עריכה.</p>}
      {edit && <TagEditor tag={edit} onSave={saveTag} onDelete={deleteTag} onClose={() => setEdit(null)} />}
    </div>
  )
}

function TagEditor({ tag, onSave, onDelete, onClose }: { tag: Tag; onSave: (o: Tag, n: Tag) => void; onDelete: (t: Tag) => void; onClose: () => void }) {
  const [t, setT] = useState(tag)
  return (
    <div className="panel p-4 shadow-lg space-y-3 max-w-md">
      <div className="font-semibold">עריכת תגית</div>
      <input className="input" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} />
      <ColorField label="צבע" value={t.color} onChange={(color) => setT({ ...t, color })} />
      <div className="flex gap-2 justify-end">
        <button className="btn btn-danger ml-auto" onClick={() => onDelete(tag)}>מחיקה</button>
        <button className="btn btn-soft" onClick={onClose}>ביטול</button>
        <button className="btn btn-primary" onClick={() => onSave(tag, t)}>שמירה</button>
      </div>
    </div>
  )
}

function TagItems({ initial }: { initial: string }) {
  const { nodes } = useStore()
  const counts = useTagCounts()
  const [sel, setSel] = useState<string[]>([normTag(initial)])
  const results = useMemo(() => {
    const out: { nodeId: string; blockId?: string }[] = []
    for (const n of nodes.values()) {
      if (!isVisible(nodes, n)) continue
      if (sel.every((t) => n.tags.includes(t))) out.push({ nodeId: n.id })
      for (const b of n.blocks) if (sel.every((t) => b.tags.includes(t) || n.tags.includes(t)) && b.tags.some((t) => sel.includes(t))) out.push({ nodeId: n.id, blockId: b.id })
    }
    return out
  }, [nodes, sel])
  const others = [...counts.keys()].filter((t) => !sel.includes(t)).slice(0, 20)

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <Link to="/tags" className="on-page inline-block text-sm py-1.5 hover:underline">→ כל התגיות</Link>
      <div className="flex flex-wrap gap-2 items-center">
        <h1 className="on-page text-2xl font-bold ml-2">פריטים עם</h1>
        {sel.map((t) => <TagChip key={t} tag={t} active onRemove={sel.length > 1 ? () => setSel(sel.filter((x) => x !== t)) : undefined} />)}
      </div>
      <div className="panel shadow-sm p-3 flex flex-wrap gap-1.5 items-center text-sm"><span className="opacity-75">הוספת סינון:</span>{others.map((t) => <TagChip key={t} tag={t} count={counts.get(t)} onClick={() => setSel([...sel, t])} />)}</div>
      <div className="space-y-3">
        {results.map((r) => {
          const n = nodes.get(r.nodeId)!
          const b = r.blockId ? n.blocks.find((x) => x.id === r.blockId) : null
          return (
            <div key={r.nodeId + (r.blockId ?? '')} className="panel p-3 shadow-sm">
              <Link to={`/n/${n.id}${b ? `?b=${b.id}` : ''}`} className="text-sm opacity-80 hover:opacity-100 hover:underline block py-1 mb-1 empty:hidden">{pathTo(nodes, n.id).slice(0, b ? undefined : -1).map((p) => `${p.icon} ${p.title}`).join(' › ')}</Link>
              {b ? <BlockView block={b} /> : <Link to={`/n/${n.id}`} className="block py-1 font-semibold text-lg hover:underline">{n.icon} {n.title}</Link>}
            </div>
          )
        })}
        {!results.length && <Empty icon="🔍" text="אין פריטים עם כל התגיות האלה" />}
      </div>
    </div>
  )
}
