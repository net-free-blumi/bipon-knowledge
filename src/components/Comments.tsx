import { useEffect, useState } from 'react'
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { Trash2 } from 'lucide-react'
import { db } from '../lib/firebase'
import { addComment, deleteComment } from '../lib/data'
import { demoActor, demoComments, isDemo } from '../lib/demo'
import { useAuth } from '../state/auth'
import { useStore } from '../state/store'
import { askConfirm } from './Dialogs'
import type { Comment } from '../lib/types'
import { Avatar } from './ui'
import { PhoneText } from './Phone'
import { timeAgo } from '../lib/util'

/** תגובות על כרטיסייה. תגובות אינן משנות תוכן ולכן עולות מיד (ללא אישור). */
export default function Comments({ nodeId }: { nodeId: string }) {
  const { actor, isAdmin } = useAuth()
  const { toast } = useStore()
  const [list, setList] = useState<Comment[]>(() => demoComments.filter((c) => c.nodeId === nodeId))
  const [text, setText] = useState('')
  useEffect(() => isDemo ? undefined : onSnapshot(query(collection(db, 'comments'), where('nodeId', '==', nodeId)), (s) => {
    setList(s.docs.map((d) => ({ ...(d.data() as Comment), id: d.id })).sort((a, b) => a.at - b.at))
  }, () => undefined), [nodeId])

  const [sending, setSending] = useState(false)
  const send = async () => {
    if (!text.trim() || !actor || sending) return
    if (isDemo) {
      demoComments.push({ id: `demo-c${Date.now()}`, nodeId, text: text.trim(), authorUid: demoActor.uid, authorName: demoActor.name, authorPhoto: '', at: Date.now() })
      setList(demoComments.filter((c) => c.nodeId === nodeId)); setText('')
      return
    }
    setSending(true)
    try {
      await addComment(nodeId, text.trim(), actor)
      setText('')
    } catch (e) {
      const code = (e as { code?: string }).code ?? ''
      toast(code.includes('permission') ? 'אין הרשאה לשלוח תגובה – צריך לעדכן את חוקי האבטחה ב-Firebase' : 'שליחת התגובה נכשלה, נסו שוב', 'err')
    } finally { setSending(false) }
  }
  return (
    <section className="panel p-4 shadow-sm">
      <h2 className="font-semibold mb-3">💬 תגובות {list.length > 0 && <span className="opacity-75 text-sm">({list.length})</span>}</h2>
      <div className="space-y-3 mb-3">
        {list.map((c) => (
          <div key={c.id} className="flex gap-2">
            <Avatar src={c.authorPhoto} name={c.authorName} size={30} />
            <div className="flex-1 min-w-0 rounded-xl bg-black/5 dark:bg-white/5 px-3 py-2">
              <div className="text-xs opacity-75 flex justify-between gap-2"><span>{c.authorName} · {timeAgo(c.at)}</span>
                {(c.authorUid === actor?.uid || isAdmin) && <button className="-my-2 -me-2 w-10 h-9 shrink-0 flex items-center justify-center opacity-80 hover:opacity-100 hover:text-red-500" title="מחיקת התגובה" onClick={() => void askConfirm('למחוק את התגובה?', { okText: 'כן, למחוק', danger: true }).then((ok) => { if (ok && isDemo) { demoComments.splice(demoComments.findIndex((x) => x.id === c.id), 1); setList(demoComments.filter((x) => x.nodeId === nodeId)) } else if (ok) deleteComment(c.id).catch(() => toast('המחיקה נכשלה', 'err')) })} aria-label="מחיקה"><Trash2 size={15} /></button>}</div>
              <div className="whitespace-pre-wrap break-words text-sm" dir="auto"><PhoneText text={c.text} /></div>
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <textarea className="input min-h-[42px] h-[42px] resize-y" placeholder="כתבו תגובה…" value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send() } }} />
        <button className="btn btn-primary shrink-0" onClick={send} disabled={!text.trim() || sending}>{sending ? 'שולח…' : 'שליחה'}</button>
      </div>
    </section>
  )
}
