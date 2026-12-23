/** חיפוש מתקדם: תוצאות בזמן הקלדה, הדגשה, קטע רלוונטי, סינון לפי תגית/קטגוריה/סוג */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import { useStore } from '../state/store'
import { childrenOf } from '../lib/tree'
import { markText, type SearchHit, type SearchResult } from '../lib/search'
import { BLOCK_ICONS, BLOCK_LABELS } from './BlockView'
import { TagChip } from './ui'
import { Orbit } from './Fx'
import type { BlockType } from '../lib/types'

function Highlight({ text, terms }: { text: string; terms: string[] }) {
  const parts = useMemo(() => markText(text, terms), [text, terms])
  return <>{parts.map((p, i) => (p.hit ? <mark key={i} className="sr">{p.text}</mark> : <span key={i}>{p.text}</span>))}</>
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
  const selRef = useRef<HTMLButtonElement>(null)
  // מעבר עם החיצים: התוצאה המסומנת תמיד נראית
  useEffect(() => { selRef.current?.scrollIntoView({ block: 'nearest' }) }, [sel])

  const { hits, match } = useMemo<SearchResult>(
    () => search.search(q, { tags: tagF, rootId: rootF || undefined, kind: kindF || undefined }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, tagF, rootF, kindF, searchVersion],
  )
  const roots = useMemo(() => childrenOf(nodes, null), [nodes])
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
    <div className="fixed inset-0 z-50 bg-black/60 sm:bg-black/40 sm:backdrop-blur-md flex justify-center items-start sm:pt-16 fade-in" onMouseDown={onClose}>
      <div className="search-in relative panel w-full sm:max-w-2xl h-[100dvh] sm:h-auto sm:max-h-[80vh] flex flex-col shadow-2xl sm:rounded-[var(--radius)] rounded-none" onMouseDown={(e) => e.stopPropagation()}>
        <Orbit color="var(--primary)" width={3} />
        <div className="relative flex items-center gap-2 p-3 border-b border-black/10 dark:border-white/10">
          {q && <span key={q} aria-hidden className="scan" />}
          <span key={q ? 'on' : 'off'} className={`shrink-0 text-primary ${q ? 'pop-in' : '[animation:bob_1.6s_ease-in-out_infinite]'}`}><Search size={20} /></span>
          <input ref={inputRef} value={q} onChange={(e) => { setQ(e.target.value); setSel(0) }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, hits.length - 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
              if (e.key === 'Enter' && hits[sel]) open(hits[sel])
              if (e.key === 'Escape') onClose()
            }}
            placeholder="קוד, דגם, נושא או תגית…" aria-label="חיפוש בכל המערכת" className="flex-1 bg-transparent outline-none text-lg min-w-0" />
          <button className="icon-btn" onClick={onClose} aria-label="סגירה"><X size={20} /></button>
        </div>
        <div className="flex flex-wrap gap-2 p-2 border-b border-black/5 dark:border-white/5 text-sm">
          <select className="input max-sm:flex-1 max-sm:min-w-0 sm:!w-auto !min-h-9 !py-1" value={rootF} onChange={(e) => setRootF(e.target.value)}>
            <option value="">כל הקטגוריות</option>
            {roots.map((r) => <option key={r.id} value={r.id}>{r.icon} {r.title}</option>)}
          </select>
          <select className="input max-sm:flex-1 max-sm:min-w-0 sm:!w-auto !min-h-9 !py-1" value={kindF} onChange={(e) => setKindF(e.target.value)}>
            <option value="">כל סוגי התוכן</option>
            <option value="card">📁 כרטיסיות</option>
            {(Object.keys(BLOCK_LABELS) as BlockType[]).map((k) => <option key={k} value={k}>{BLOCK_ICONS[k]} {BLOCK_LABELS[k]}</option>)}
          </select>
          {tagF.map((t) => <TagChip key={t} tag={t} active onRemove={() => setTagF(tagF.filter((x) => x !== t))} />)}
        </div>
        <div className="overflow-y-auto flex-1">
          {!q && !tagF.length && !rootF && !kindF && (
            <div className="p-4">
              <div className="text-sm opacity-80 mb-2">תגיות פופולריות</div>
              <div className="flex flex-wrap gap-1.5">
                {popular.map(([t, c], i) => <span key={t} className="rise" style={{ '--i': i } as CSSProperties}><TagChip tag={t} count={c} onClick={() => setTagF([...tagF, t])} /></span>)}
                {!popular.length && [...tags.values()].slice(0, 12).map((t) => <TagChip key={t.id} tag={t.id} onClick={() => setTagF([t.id])} />)}
              </div>
              <div className="text-xs opacity-75 mt-4">טיפ: Ctrl+K או / פותחים את החיפוש מכל מקום. החיפוש מבין גם מילים נרדפות (למשל "קוד בדיקת מכשיר" ימצא IMEI).</div>
            </div>
          )}
          {(q || tagF.length > 0 || rootF || kindF) && hits.length === 0 && <div className="p-8 text-center opacity-80">לא נמצאו תוצאות{q.trim() && <> עבור ״{q.trim()}״</>}.<div className="text-sm mt-1">אפשר לנסות מילה אחת, או מילה אחרת{(tagF.length > 0 || rootF || kindF) && ', או להסיר את הסינון'}.</div></div>}
          {match !== 'all' && hits.length > 0 && (
            <div className="px-4 py-2 text-sm bg-black/5 dark:bg-white/10" role="status">
              {match === 'similar' ? 'לא נמצאה התאמה מדויקת. אלה תוצאות עם כתיב דומה:' : 'לא נמצאו כל המילים יחד. אלה התוצאות הקרובות ביותר:'}
            </div>
          )}
          {hits.map((h, i) => {
            // כמה תוצאות מאותה כרטיסייה: הכותרת מופיעה פעם אחת, והפריטים מתחתיה
            const sub = i > 0 && hits[i - 1].nodeId === h.nodeId
            return (
              <button key={h.id} ref={i === sel ? selRef : undefined} onClick={() => open(h)} onMouseEnter={() => setSel(i)} style={{ '--i': i } as CSSProperties}
                className={`rise w-full transition-colors text-right px-4 block ${sub ? 'pb-3 pt-1 ps-10' : `py-3 ${i ? 'border-t border-black/10 dark:border-white/10' : ''}`} ${i === sel ? 'bg-[var(--primary)]/10' : ''}`}>
                {!sub && <>
                  <div className="text-xs opacity-75 mb-0.5 truncate">{h.path || 'דף הבית'}</div>
                  <div className="font-semibold">{nodes.get(h.nodeId)?.icon} <Highlight text={h.title} terms={h.terms} /></div>
                </>}
                {h.text && (
                  <div className="flex gap-2 text-sm opacity-90 mt-0.5">
                    <span className="shrink-0" title={BLOCK_LABELS[h.kind as BlockType]}>{BLOCK_ICONS[h.kind as BlockType]}</span>
                    <div className={`min-w-0 break-words ${h.kind === 'code' ? 'font-mono' : ''}`}>
                      {h.text.split('\n').map((line, k) => <div key={k} dir="auto" className="text-right"><Highlight text={line} terms={h.terms} /></div>)}
                    </div>
                  </div>
                )}
                {!sub && h.tags.length > 0 && <div className="flex flex-wrap gap-1 mt-1">{h.tags.slice(0, 5).map((t) => <TagChip key={t} tag={t} />)}</div>}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
