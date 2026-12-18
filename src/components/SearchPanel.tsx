/** חיפוש מתקדם: תוצאות בזמן הקלדה, הדגשה, קטע רלוונטי, סינון לפי תגית/קטגוריה/סוג */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import { useStore } from '../state/store'
import { childrenOf } from '../lib/tree'
import { snippet, type SearchHit } from '../lib/search'
import { BLOCK_ICONS, BLOCK_LABELS } from './BlockView'
import { TagChip } from './ui'
import type { BlockType } from '../lib/types'

function Highlight({ text, terms }: { text: string; terms: string[] }) {
  const parts = useMemo(() => {
    const ts = terms.filter((t) => t.length > 0).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    if (!ts.length) return [text]
    return text.split(new RegExp(`(${ts.join('|')})`, 'gi'))
  }, [text, terms])
  const lower = terms.map((t) => t.toLowerCase())
  return <>{parts.map((p, i) => (lower.includes(p.toLowerCase()) ? <mark key={i} className="sr">{p}</mark> : <span key={i}>{p}</span>))}</>
}

export default function SearchPanel({ onClose }: { onClose: () => void }) {
  const { search, searchVersion, nodes, tags } = useStore()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [tagF, setTagF] = useState<string[]>([])
  const [rootF, setRootF] = useState('')
  const [kindF, setKindF] = useState('')
  const [sel, setSel] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => inputRef.current?.focus(), [])

  const hits = useMemo<SearchHit[]>(
    () => search.search(q, { tags: tagF, rootId: rootF || undefined, kind: kindF || undefined }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, tagF, rootF, kindF, searchVersion],
  )
  const roots = useMemo(() => childrenOf(nodes, null), [nodes])
  const words = useMemo(() => [...new Set([...q.trim().split(/\s+/).filter(Boolean), ...hits.flatMap((h) => h.terms)])], [q, hits])
  const popular = useMemo(() => {
    const cnt = new Map<string, number>()
    for (const n of nodes.values()) if (!n.deleted) for (const t of [...n.tags, ...n.blocks.flatMap((b) => b.tags)]) cnt.set(t, (cnt.get(t) || 0) + 1)
    return [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)
  }, [nodes])

  const open = (h: SearchHit) => {
    onClose()
    nav(`/n/${h.nodeId}${h.blockId ? `?b=${h.blockId}` : ''}`)
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex justify-center items-start sm:pt-16" onMouseDown={onClose}>
      <div className="panel dark:text-slate-100 w-full sm:max-w-2xl h-[100dvh] sm:h-auto sm:max-h-[80vh] flex flex-col shadow-2xl sm:rounded-[var(--radius)] rounded-none" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 p-3 border-b border-black/10 dark:border-white/10">
          <Search size={20} className="opacity-60 shrink-0" />
          <input ref={inputRef} value={q} onChange={(e) => { setQ(e.target.value); setSel(0) }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, hits.length - 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
              if (e.key === 'Enter' && hits[sel]) open(hits[sel])
              if (e.key === 'Escape') onClose()
            }}
            placeholder="חיפוש בכל המערכת… (קוד, דגם, נושא, תגית)" className="flex-1 bg-transparent outline-none text-lg min-w-0" />
          <button className="icon-btn" onClick={onClose} aria-label="סגירה"><X size={20} /></button>
        </div>
        <div className="flex flex-wrap gap-2 p-2 border-b border-black/5 dark:border-white/5 text-sm">
          <select className="input !w-auto !min-h-9 !py-1" value={rootF} onChange={(e) => setRootF(e.target.value)}>
            <option value="">כל הקטגוריות</option>
            {roots.map((r) => <option key={r.id} value={r.id}>{r.icon} {r.title}</option>)}
          </select>
          <select className="input !w-auto !min-h-9 !py-1" value={kindF} onChange={(e) => setKindF(e.target.value)}>
            <option value="">כל סוגי התוכן</option>
            <option value="card">📁 כרטיסיות</option>
            {(Object.keys(BLOCK_LABELS) as BlockType[]).map((k) => <option key={k} value={k}>{BLOCK_ICONS[k]} {BLOCK_LABELS[k]}</option>)}
          </select>
          {tagF.map((t) => <TagChip key={t} tag={t} active onRemove={() => setTagF(tagF.filter((x) => x !== t))} />)}
        </div>
        <div className="overflow-y-auto flex-1">
          {!q && !tagF.length && !rootF && !kindF && (
            <div className="p-4">
              <div className="text-sm opacity-70 mb-2">תגיות פופולריות</div>
              <div className="flex flex-wrap gap-1.5">
                {popular.map(([t, c]) => <TagChip key={t} tag={t} count={c} onClick={() => setTagF([...tagF, t])} />)}
                {!popular.length && [...tags.values()].slice(0, 12).map((t) => <TagChip key={t.id} tag={t.id} onClick={() => setTagF([t.id])} />)}
              </div>
              <div className="text-xs opacity-60 mt-4">טיפ: Ctrl+K או / פותחים את החיפוש מכל מקום. החיפוש מבין גם מילים נרדפות (למשל "קוד בדיקת מכשיר" ימצא IMEI).</div>
            </div>
          )}
          {(q || tagF.length > 0 || rootF || kindF) && hits.length === 0 && <div className="p-8 text-center opacity-60">לא נמצאו תוצאות</div>}
          {hits.map((h, i) => (
            <button key={h.id} onClick={() => open(h)} onMouseEnter={() => setSel(i)}
              className={`w-full text-right px-4 py-3 border-b border-black/5 dark:border-white/5 block ${i === sel ? 'bg-[var(--primary)]/10' : ''}`}>
              <div className="flex items-center gap-2 text-xs opacity-60 mb-0.5">
                <span>{h.kind === 'card' ? '📁' : BLOCK_ICONS[h.kind as BlockType]}</span>
                <span className="truncate">{h.path || 'דף הבית'}</span>
              </div>
              <div className="font-semibold"><Highlight text={nodes.get(h.nodeId)?.icon + ' ' + h.title} terms={words} /></div>
              {h.text && <div className={`text-sm opacity-80 mt-0.5 break-words ${h.kind === 'code' ? 'font-mono' : ''}`} dir="auto"><Highlight text={snippet(h.text, words)} terms={words} /></div>}
              {h.tags && <div className="flex flex-wrap gap-1 mt-1">{[...new Set(h.tags.split(' ').filter(Boolean))].slice(0, 5).map((t) => <TagChip key={t} tag={t} />)}</div>}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
