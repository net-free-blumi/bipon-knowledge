/** תצוגת השוואה קריאה בין מצב קודם לחדש (להצעות שינוי ולהיסטוריה) */
import type { Block, ChangeOp, KNode } from '../lib/types'
import { useStore } from '../state/store'
import { htmlToText } from '../lib/util'
import { blockPlain } from '../lib/exporter'
import { isImageRef } from '../lib/images'
import { BLOCK_ICONS, BLOCK_LABELS } from './BlockView'

const ACTION: Record<string, string> = { create: '➕ יצירה', update: '✏️ עריכה', delete: '🗑️ מחיקה', restore: '♻️ שחזור' }
const COL: Record<string, string> = { images: 'תמונה', nodes: 'כרטיסייה', privateNodes: '🔒 כרטיסייה נעולה', tags: 'תגית', settings: 'הגדרות עיצוב' }

const blockText = (b: Block) => b.type === 'guide'
  ? `${b.title ? `${b.title}\n` : ''}${blockPlain(b)}\n🖼️ ${(b.steps ?? []).reduce((n, s) => n + s.images.length, 0)} תמונות`
  : b.type === 'codes' || b.type === 'phones'
  ? `${b.content} ${(b.items ?? []).map((i) => `[${i.title}] ${i.code} – ${i.note}`).join(' | ')}`
  : (['code', 'copy', 'heading', 'select'].includes(b.type) ? b.content : htmlToText(b.content)) + (b.url ? (isImageRef(b.url) ? ' 🖼️' : ` (${b.url})`) : '')

function Row({ label, before, after }: { label: string; before: string; after: string }) {
  if (before === after) return null
  return (
    <div className="grid sm:grid-cols-[90px_1fr] gap-x-2 gap-y-1 text-sm py-2 sm:py-1">
      <div className="opacity-75">{label}</div>
      <div className="min-w-0 space-y-1">
        {before && <div className="rounded-md bg-red-50 dark:bg-red-500/10 text-red-800 dark:text-red-300 px-2 py-0.5 line-through decoration-red-400/60 break-words whitespace-pre-line" dir="auto">{before}</div>}
        {after && <div className="rounded-md bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 break-words whitespace-pre-line" dir="auto">{after}</div>}
      </div>
    </div>
  )
}

export function OpDiff({ op }: { op: ChangeOp }) {
  const { nodes } = useStore()
  const b = (op.before || {}) as Partial<KNode> & Record<string, unknown>
  const a = (op.after || {}) as Partial<KNode> & Record<string, unknown>
  const title = (a.title || b.title || a.name || b.name || op.id) as string
  const parentName = (id?: string | null) => (id ? nodes.get(id)?.title ?? '?' : 'דף הבית')

  let action = ACTION[op.action] ?? op.action
  if ((op.col === 'nodes' || op.col === 'privateNodes') && op.action === 'update') {
    if (a.deleted && !b.deleted) action = ACTION.delete
    else if (!a.deleted && b.deleted) action = ACTION.restore
  }

  if (op.col === 'images') {
    const data = (op.after as { data?: string } | null)?.data
    return (
      <div className="rounded-xl border border-black/10 dark:border-white/10 p-3">
        <div className="font-medium mb-1">🖼️ תמונה חדשה</div>
        {data?.startsWith('data:image/') && <img src={data} alt="" className="max-h-60 max-w-full rounded-lg" />}
      </div>
    )
  }

  const rows: React.ReactNode[] = []
  if (op.col === 'nodes' || op.col === 'privateNodes') {
    rows.push(<Row key="t" label="שם" before={b.title ?? ''} after={a.title ?? ''} />)
    rows.push(<Row key="i" label="אייקון" before={b.icon ?? ''} after={a.icon ?? ''} />)
    if (op.action !== 'create') rows.push(<Row key="p" label="מיקום" before={'parentId' in b ? parentName(b.parentId) : ''} after={'parentId' in a ? parentName(a.parentId) : ''} />)
    if (op.action !== 'create' && a.order !== b.order && a.parentId === b.parentId) rows.push(<div key="o" className="text-sm opacity-80">↕️ שינוי סדר</div>)
    rows.push(<Row key="tg" label="תגיות" before={(b.tags ?? []).join(', ')} after={(a.tags ?? []).join(', ')} />)
    rows.push(<Row key="pn" label="נעיצה" before={b.pinned ? 'נעוץ' : op.action === 'create' ? '' : 'לא נעוץ'} after={a.pinned ? 'נעוץ' : op.action === 'create' ? '' : 'לא נעוץ'} />)
    rows.push(<Row key="st" label="עיצוב" before={b.style ? JSON.stringify(b.style) : ''} after={a.style ? JSON.stringify(a.style) : ''} />)
    const bb = new Map((b.blocks ?? []).map((x) => [x.id, x]))
    const ab = new Map((a.blocks ?? []).map((x) => [x.id, x]))
    for (const [id, nb] of ab) {
      const ob = bb.get(id)
      const lbl = `${BLOCK_ICONS[nb.type]} ${BLOCK_LABELS[nb.type]}`
      if (!ob) rows.push(<Row key={id} label={`חדש: ${lbl}`} before="" after={blockText(nb)} />)
      else if (JSON.stringify(ob) !== JSON.stringify(nb)) {
        const txtChanged = blockText(ob) !== blockText(nb)
        rows.push(txtChanged ? <Row key={id} label={lbl} before={blockText(ob)} after={blockText(nb)} />
          : <div key={id} className="text-sm opacity-80">{lbl}: שינוי הגדרות/עיצוב</div>)
      }
    }
    for (const [id, ob] of bb) if (!ab.has(id)) rows.push(<Row key={id} label={`נמחק: ${BLOCK_LABELS[ob.type]}`} before={blockText(ob)} after="" />)
    const bo = (b.blocks ?? []).map((x) => x.id).filter((x) => ab.has(x)).join()
    const ao = (a.blocks ?? []).map((x) => x.id).filter((x) => bb.has(x)).join()
    if (op.action !== 'create' && bo !== ao) rows.push(<div key="bo" className="text-sm opacity-80">↕️ שינוי סדר בלוקים</div>)
  } else {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    for (const k of keys) rows.push(<Row key={k} label={k} before={b[k] === undefined ? '' : JSON.stringify(b[k])} after={a[k] === undefined ? '' : JSON.stringify(a[k])} />)
  }

  return (
    <div className="rounded-xl border border-black/10 dark:border-white/10 p-3">
      <div className="font-medium mb-1">{action} {COL[op.col]}: {a.icon || b.icon || ''} {title}</div>
      {op.action !== 'delete' && <div className="divide-y divide-black/5 dark:divide-white/5">{rows}</div>}
    </div>
  )
}
