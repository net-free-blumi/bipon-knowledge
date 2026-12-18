import { useEffect, useState } from 'react'
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { Trash2 } from 'lucide-react'
import { db } from '../lib/firebase'
import { addComment, deleteComment } from '../lib/data'
import { useAuth } from '../state/auth'
import type { Comment } from '../lib/types'
import { Avatar } from './ui'
import { timeAgo } from '../lib/util'

/** תגובות על כרטיסייה. תגובות אינן משנות תוכן ולכן עולות מיד (ללא אישור). */
export default function Comments({ nodeId }: { nodeId: string }) {
  const { actor, isAdmin } = useAuth()
  const [list, setList] = useState<Comment[]>([])
  const [text, setText] = useState('')
  useEffect(() => onSnapshot(query(collection(db, 'comments'), where('nodeId', '==', nodeId)), (s) => {
    setList(s.docs.map((d) => ({ ...(d.data() as Comment), id: d.id })).sort((a, b) => a.at - b.at))
  }, () => undefined), [nodeId])

  const send = async () => {
    if (!text.trim() || !actor) return
    await addComment(nodeId, text.trim(), actor)
    setText('')
  }
  return (
    <section className="panel p-4 shadow-sm">
      <h2 className="font-semibold mb-3">💬 תגובות {list.length > 0 && <span className="opacity-60 text-sm">({list.length})</span>}</h2>
      <div className="space-y-3 mb-3">
        {list.map((c) => (
          <div key={c.id} className="flex gap-2">
            <Avatar src={c.authorPhoto} name={c.authorName} size={30} />
            <div className="flex-1 min-w-0 rounded-xl bg-black/5 dark:bg-white/5 px-3 py-2">
              <div className="text-xs opacity-60 flex justify-between gap-2"><span>{c.authorName} · {timeAgo(c.at)}</span>
                {(c.authorUid === actor?.uid || isAdmin) && <button onClick={() => void deleteComment(c.id)} aria-label="מחיקה"><Trash2 size={13} /></button>}</div>
              <div className="whitespace-pre-wrap break-words text-sm" dir="auto">{c.text}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <textarea className="input min-h-[42px] h-[42px] resize-y" placeholder="כתבו תגובה…" value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send() } }} />
        <button className="btn btn-primary shrink-0" onClick={send} disabled={!text.trim()}>שליחה</button>
      </div>
    </section>
  )
}
