/** כפתור "יש תוכן חדש" למנהל – מוסיף חבילות תוכן מהקוד בלחיצה אחת, בלי קבצים */
import { useEffect, useState } from 'react'
import { doc, onSnapshot } from '../lib/fs'
import { restCommit } from '../lib/rest'
import { db } from '../lib/firebase'
import { useStore } from '../state/store'
import { isDemo } from '../lib/demo'
import { useAuth } from '../state/auth'
import { CONTENT_PACKS, type ContentPack } from '../content/packs'
import { buildImportOps } from '../lib/importer'
import { askConfirm } from './Dialogs'

export default function ContentUpdates() {
  const { isAdmin, actor } = useAuth()
  const { nodes, tags, change, toast, ready } = useStore()
  const [applied, setApplied] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!isAdmin || isDemo) return // תוכן אמיתי לא נכנס להדגמה
    return onSnapshot(doc(db, 'settings', 'contentPacks'), (s) => setApplied((s.data()?.applied as string[]) ?? []), () => setApplied(null))
  }, [isAdmin])

  if (!isAdmin || !ready || !applied) return null
  const waiting = CONTENT_PACKS.filter((p) => !applied.includes(p.id))
  if (!waiting.length) return null

  const mark = (p: ContentPack) => restCommit([{ kind: 'arrayUnion', path: 'settings/contentPacks', field: 'applied', values: [p.id] }])

  const apply = async (p: ContentPack) => {
    if (!actor) return
    setBusy(true)
    try {
      const { ops, newCards, newBlocks } = buildImportOps(await p.load(), nodes, tags, actor)
      if (ops.length) {
        const r = await change(ops, `עדכון תוכן: ${p.title} (${newCards} כרטיסיות, ${newBlocks} פריטים)`, 'import')
        if (r === 'error') return
        toast(`נוספו ${newCards} כרטיסיות ו-${newBlocks} פריטים ✓`)
      } else toast('התוכן כבר קיים באתר ✓', 'info')
      await mark(p)
    } catch (e) {
      console.error(e); toast('ההוספה נכשלה', 'err')
    } finally { setBusy(false) }
  }

  return (
    <section className="space-y-2">
      {waiting.map((p) => (
        <div key={p.id} className="panel p-4 shadow-sm ring-2 ring-[var(--primary)]/50 flex flex-wrap items-start sm:items-center gap-3">
          <span className="text-2xl">📦</span>
          <div className="flex-1 min-w-[12rem]">
            <div className="font-semibold">יש תוכן חדש להוספה <span className="text-xs bg-amber-400 text-amber-950 rounded px-1.5 py-0.5 ms-1 whitespace-nowrap inline-block">🔒 רק מנהלים רואים</span></div>
            <div className="text-sm opacity-80">{p.title}. שום דבר קיים לא יימחק, ומה שכבר קיים לא ייכנס פעמיים.</div>
          </div>
          <div className="flex gap-2 max-sm:basis-full">
          <button className="btn btn-primary max-sm:flex-1" disabled={busy} onClick={() => void apply(p)}>{busy ? 'מוסיף…' : 'הוספה לאתר'}</button>
          <button className="btn btn-soft max-sm:flex-1" disabled={busy} onClick={() => void askConfirm('לדלג על העדכון הזה?', { okText: 'כן, לדלג' }).then((ok) => { if (ok) void mark(p) })}>דילוג</button>
          </div>
        </div>
      ))}
    </section>
  )
}
