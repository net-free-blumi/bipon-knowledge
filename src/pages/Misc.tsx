import { useAuth } from '../state/auth'
/** מסכים קטנים: מועדפים, סל מחזור, מחוברים */
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { RotateCcw, Star, Trash2, Users } from 'lucide-react'
import { useLive, useStore } from '../state/store'
import { isVisible, pathTo } from '../lib/tree'
import { restoreOps } from '../lib/ops'
import { Avatar, Empty, PageTitle } from '../components/ui'
import { timeAgo } from '../lib/util'

export function Favorites() {
  const { prefs, nodes, setPrefs } = useStore()
  const list = prefs.favorites.map((id) => nodes.get(id)).filter((n) => n && isVisible(nodes, n))
  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <PageTitle icon={<Star size={22} />} sub="הכרטיסיות שסימנתם בכוכב, רק אצלכם">המועדפים שלי</PageTitle>
      {!list.length && <Empty icon="⭐" text="עוד אין מועדפים. לחצו על הכוכב בכרטיסייה כדי להוסיף." />}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((n) => (
          <div key={n!.id} className="panel shadow-sm flex items-center gap-2 p-3 hover:shadow-md transition-shadow">
            <Link to={`/n/${n!.id}`} className="flex-1 min-w-0">
              <div className="font-semibold truncate">{n!.icon} {n!.title}</div>
              <div className="text-xs opacity-75 truncate">{pathTo(nodes, n!.id).slice(0, -1).map((p) => p.title).join(' › ') || 'דף הבית'}</div>
            </Link>
            <button className="icon-btn text-amber-600 dark:text-amber-400" onClick={() => setPrefs({ favorites: prefs.favorites.filter((f) => f !== n!.id) })} aria-label="הסרה">★</button>
          </div>
        ))}
      </div>
    </div>
  )
}

export function Trash() {
  const { nodes, change } = useStore()
  const { nameOf } = useAuth()
  const deleted = useMemo(() => {
    // מציגים רק את "שורש" כל מחיקה (לא כל צאצא בנפרד)
    return [...nodes.values()].filter((n) => n.deleted && !(n.parentId && nodes.get(n.parentId)?.deleteBatch === n.deleteBatch && n.deleteBatch))
      .sort((a, b) => b.updatedAt - a.updatedAt)
  }, [nodes])
  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <PageTitle icon={<Trash2 size={22} />} sub="מה שנמחק לא נעלם. אפשר לשחזר אותו עם כל מה שהיה בתוכו">סל מחזור</PageTitle>
      {!deleted.length && <Empty icon="🧹" text="סל המחזור ריק" />}
      {deleted.map((n) => (
        <div key={n.id} className="panel shadow-sm flex items-center gap-3 p-3 flex-wrap">
          <div className="flex-1 min-w-0"><div className="font-semibold">{n.icon} {n.title}</div>
            <div className="text-xs opacity-75">נמחק {timeAgo(n.updatedAt)} ע״י {nameOf(n.updatedBy)}</div></div>
          <button className="btn btn-soft" onClick={() => void change(restoreOps(nodes, n), `שחזור "${n.title}"`, 'restore')}><RotateCcw size={16} />שחזור</button>
        </div>
      ))}
    </div>
  )
}

export function Online() {
  const { presence } = useLive()
  const list = Object.values(presence).sort((a, b) => Number(b.online) - Number(a.online) || b.lastActive - a.lastActive)
  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <PageTitle icon={<Users size={22} />} sub="מי מחובר עכשיו">עובדים</PageTitle>
      <div className="panel shadow-sm divide-y divide-black/5 dark:divide-white/5">
        {list.map((p) => (
          <div key={p.uid} className="flex items-center gap-3 px-4 py-3">
            <Avatar src={p.photo} name={p.name} size={38} ring={p.online ? '#22c55e' : undefined} />
            <div className="flex-1 min-w-0"><div className="font-medium">{p.name}</div>
              <div className="text-xs opacity-75">{p.online ? (p.editing ? '✏️ עורך עכשיו' : '🟢 מחובר') : '⚪ לא מחובר'} · פעילות אחרונה {timeAgo(p.lastActive)}</div></div>
          </div>
        ))}
      </div>
    </div>
  )
}
