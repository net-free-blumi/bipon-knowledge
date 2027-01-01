/**
 * מסך הצעות השינוי.
 * מנהל: רואה את כל ההצעות הממתינות, משווה לפני/אחרי, מאשר או דוחה עם הערה.
 * עובד: רואה את ההצעות שלו ואת סטטוס האישור, ויכול לבטל הצעה ממתינה.
 */
import { isDemo } from '../lib/demo'
import { useEffect, useState } from 'react'
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { Check, Inbox, X } from 'lucide-react'
import { db } from '../lib/firebase'
import { useStore } from '../state/store'
import { useAuth } from '../state/auth'
import { approveProposal, cancelProposal, findConflicts, markProposalSeen, rejectProposal } from '../lib/data'
import type { Proposal } from '../lib/types'
import { Avatar, Empty, PageTitle } from '../components/ui'
import { OpDiff } from '../components/Diff'
import { AdminOnlyBanner } from './NodePage'
import { formatTime } from '../lib/util'
import { askConfirm, askText } from '../components/Dialogs'

const STATUS: Record<string, string> = { pending: '⏳ ממתין', approved: '✅ אושר', rejected: '❌ נדחה', cancelled: '↩️ בוטל' }

export default function Review() {
  const { pending, toast, rootOf } = useStore()
  const { isAdmin, actor } = useAuth()
  const [done, setDone] = useState<Proposal[]>([])
  const [busy, setBusy] = useState('')

  useEffect(() => {
    if (!actor || isDemo) return
    const q = isAdmin
      ? query(collection(db, 'proposals'), where('status', 'in', ['approved', 'rejected', 'cancelled']))
      : query(collection(db, 'proposals'), where('authorUid', '==', actor.uid))
    return onSnapshot(q, (s) => {
      setDone(s.docs.map((d) => ({ ...(d.data() as Proposal), id: d.id })).filter((p) => p.status !== 'pending')
        .sort((a, b) => (b.reviewedAt ?? b.createdAt) - (a.reviewedAt ?? a.createdAt)).slice(0, 60))
    }, () => undefined)
  }, [actor, isAdmin])

  useEffect(() => {
    if (!isAdmin) done.filter((p) => !p.authorSeen && p.status !== 'cancelled').forEach((p) => void markProposalSeen(p.id))
  }, [done, isAdmin])

  const approve = async (p: Proposal) => {
    setBusy(p.id)
    try {
      const conflicts = await findConflicts(p)
      if (conflicts.length && !(await askConfirm('לאשר בכל זאת?', { message: `שימו לב: "${conflicts.join('", "')}" השתנה מאז שההצעה נשלחה. אישור ידרוס את השינוי.`, okText: 'לאשר ולדרוס', danger: true }))) return
      await approveProposal(p, actor!, rootOf)
      toast('אושר ועלה לאוויר ✓')
    } catch (e) {
      console.error(e)
      toast('האישור נכשל', 'err')
    } finally { setBusy('') }
  }
  const reject = async (p: Proposal) => {
    const note = await askText('לדחות את ההצעה?', { message: 'אפשר לכתוב סיבה – היא תוצג לעובד (לא חובה)', placeholder: 'סיבת הדחייה…', okText: 'דחייה', initial: '' })
    if (note === null) return
    setBusy(p.id)
    await rejectProposal(p, note).then(() => toast('נדחה')).catch(() => toast('הפעולה נכשלה', 'err'))
    setBusy('')
  }
  const approveAll = async () => {
    if (!(await askConfirm(`לאשר את כל ${pending.length} ההצעות?`, { okText: 'כן, לאשר הכל' }))) return
    for (const p of [...pending].reverse()) await approveProposal(p, actor!, rootOf).catch(() => toast(`נכשל: ${p.summary}`, 'err'))
    toast('כל ההצעות אושרו ✓')
  }

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      {isAdmin && <AdminOnlyBanner text="אישור הצעות מוצג רק למנהלים. עובדים רואים כאן רק את ההצעות שלהם." />}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <PageTitle icon={<Inbox size={22} />} sub={isAdmin ? undefined : 'כל שינוי שלכם נשלח למנהל, ומופיע אצל כולם ברגע שהוא מאושר'}>{isAdmin ? 'אישור הצעות שינוי' : 'ההצעות שלי'}</PageTitle>
        {isAdmin && pending.length > 1 && <button className="btn btn-primary" onClick={approveAll}><Check size={18} />אישור הכל</button>}
      </div>

      <section className="space-y-3">
        <h2 className="on-page font-semibold">ממתינות ({pending.length})</h2>
        {pending.length === 0 && <Empty icon="🎉" text="אין הצעות ממתינות" />}
        {pending.map((p) => (
          <article key={p.id} className="panel p-4 shadow-sm space-y-3">
            <header className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex items-start gap-3 flex-1 min-w-0">
              <Avatar src={p.authorPhoto} name={p.authorName} size={34} />
              <div className="flex-1 min-w-0"><div className="font-semibold break-words">{p.summary}</div>
                <div className="text-xs opacity-75">{p.authorName} · {formatTime(p.createdAt)} · {p.ops.length === 1 ? 'שינוי אחד' : `${p.ops.length} שינויים`}</div></div>
              </div>
              <div className="grid grid-flow-col auto-cols-fr sm:flex gap-2 shrink-0">
              {isAdmin ? <>
                <button className="btn btn-primary" disabled={busy === p.id} onClick={() => approve(p)}><Check size={18} />אישור</button>
                <button className="btn btn-soft" disabled={busy === p.id} onClick={() => reject(p)}><X size={18} />דחייה</button>
              </> : <button className="btn btn-soft" onClick={() => void cancelProposal(p)}>ביטול ההצעה</button>}
              </div>
            </header>
            <div className="space-y-2">{p.ops.slice(0, 30).map((op, i) => <OpDiff key={i} op={op} />)}
              {p.ops.length > 30 && <div className="text-sm opacity-75">ועוד {p.ops.length - 30} שינויים…</div>}</div>
          </article>
        ))}
      </section>

      <section className="space-y-2">
        {done.length > 0 && <h2 className="on-page font-semibold">טופלו לאחרונה</h2>}
        {done.map((p) => (
          <div key={p.id} className="panel px-4 py-3 shadow-sm flex items-center gap-2 text-sm flex-wrap">
            <span className="shrink-0">{STATUS[p.status]}</span>
            <span className="basis-full sm:basis-0 sm:flex-1 min-w-0 break-words max-sm:order-1">{p.summary}</span>
            <span className="opacity-75 text-xs max-sm:ms-auto">{p.authorName} · {formatTime(p.reviewedAt ?? p.createdAt)}</span>
            {p.reviewerNote && <div className="w-full text-xs opacity-80 max-sm:order-2">הערת המנהל: {p.reviewerNote}</div>}
          </div>
        ))}
      </section>
    </div>
  )
}
