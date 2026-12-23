/** מסך ייצוא: בחירת היקף (הכל / קטגוריה) ופורמט */
import { useMemo, useState } from 'react'
import { FileSpreadsheet, FileText, FileDown, Database, Download } from 'lucide-react'
import { useStore } from '../state/store'
import { PageTitle } from '../components/ui'
import { childrenOf } from '../lib/tree'
import { exportExcel, exportPdf, exportWord, flattenTree, download, fileDate } from '../lib/exporter'
import { exportAll } from '../lib/data'

export default function Export() {
  const { nodes, tags, toast } = useStore()
  const [root, setRoot] = useState('')
  const [busy, setBusy] = useState('')
  const roots = useMemo(() => childrenOf(nodes, null), [nodes])
  const rootId = root || null
  const title = root ? `מאגר הידע - ${nodes.get(root)?.title ?? ''}` : 'מאגר הידע'
  const count = useMemo(() => flattenTree(nodes, rootId), [nodes, rootId])
  const blocks = count.reduce((s, i) => s + i.node.blocks.length, 0)

  const run = async (kind: string, fn: () => Promise<unknown> | unknown) => {
    setBusy(kind)
    try {
      const r = await fn()
      if (r === false) toast('הדפדפן חסם חלון חדש – אשרו חלונות קופצים לאתר ונסו שוב', 'err')
      else toast('הייצוא מוכן ✓')
    } catch (e) {
      console.error(e)
      toast('הייצוא נכשל', 'err')
    } finally { setBusy('') }
  }

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <PageTitle icon={<Download size={22} />} sub="הורדת המידע כקובץ">ייצוא המידע</PageTitle>
      <div className="panel p-4 shadow-sm flex flex-wrap items-center gap-3">
        <span className="font-medium">מה לייצא:</span>
        <select className="input !w-auto" value={root} onChange={(e) => setRoot(e.target.value)}>
          <option value="">📚 כל המאגר</option>
          {roots.map((r) => <option key={r.id} value={r.id}>{r.icon} {r.title}</option>)}
        </select>
        <span className="text-sm opacity-80">{count.length} כרטיסיות · {blocks} פריטי תוכן</span>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <Card id="xlsx" icon={<FileSpreadsheet size={26} />} title="Excel מעוצב"
          desc="4 גיליונות: כל הכרטיסיות עם נתיב מלא, כל התוכן, רשימת קודים מהירה ותגיות. מימין לשמאל, עם סינון וקישור לכל כרטיסייה."
          busy={busy} on={() => run('xlsx', () => exportExcel(nodes, tags, rootId, title))} />
        <Card id="pdf" icon={<FileText size={26} />} title="PDF להדפסה"
          desc="מסמך עם שער, תוכן עניינים וכל ההיררכיה. נפתח חלון הדפסה – בוחרים ״שמירה כ-PDF״."
          busy={busy} on={() => run('pdf', () => exportPdf(nodes, tags, rootId, title))} />
        <Card id="doc" icon={<FileDown size={26} />} title="מסמך Word"
          desc="אותו מסמך מלא כקובץ שנפתח ב-Word לעריכה והפצה."
          busy={busy} on={() => run('doc', () => exportWord(nodes, tags, rootId, title))} />
        <Card id="json" icon={<Database size={26} />} title="גיבוי מלא (JSON)"
          desc="כל המידע כולל עיצוב והגדרות – לשחזור מלא של המאגר (תמיד כל המאגר)."
          busy={busy} on={() => run('json', async () => download(`knowledge-backup-${fileDate()}.json`, JSON.stringify(await exportAll(), null, 2), 'application/json'))} />
      </div>
    </div>
  )
}

function Card({ id, icon, title: t, desc, on, busy }: { id: string; icon: React.ReactNode; title: string; desc: string; on: () => void; busy: string }) {
  return (
    <button onClick={on} disabled={!!busy} className="panel shadow-sm p-5 text-right flex gap-4 items-start hover:ring-2 ring-[var(--primary)]/40 disabled:opacity-60">
      <div className="shrink-0 w-12 h-12 rounded-xl bg-[var(--primary)]/10 text-primary flex items-center justify-center">{icon}</div>
      <div><div className="font-semibold text-lg">{busy === id ? 'מכין…' : t}</div><div className="text-sm opacity-80 mt-1">{desc}</div></div>
    </button>
  )
}
