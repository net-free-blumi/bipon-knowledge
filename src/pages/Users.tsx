/** ניהול משתמשים, נעילות וגיבויים – מנהל ראשי בלבד (נאכף גם בחוקי האבטחה) */
import { useEffect, useRef, useState } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { useLive, useStore } from '../state/store'
import { useAuth } from '../state/auth'
import { importAll, removeUser, setUserName, setUserRole, setUserStatus, upsertUser } from '../lib/data'
import { forceReleaseLock } from '../lib/realtime'
import type { AppUser } from '../lib/types'
import { ShieldCheck } from 'lucide-react'
import { Avatar, Empty, PageTitle } from '../components/ui'
import { AdminOnlyBanner } from './NodePage'
import { buildImportOps, isImportFile } from '../lib/importer'
import { formatTime, timeAgo } from '../lib/util'
import { isAdminEmail } from '../lib/config'
import { askConfirm } from '../components/Dialogs'

export default function Users() {
  const { isMainAdmin: isAdmin, actor, nameOf } = useAuth()
  const { presence } = useLive()
  const { locks, nodes, tags, toast, change } = useStore()
  const importRef = useRef<HTMLInputElement>(null)
  const [users, setUsers] = useState<AppUser[]>([])
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [role, setRole] = useState<AppUser['role']>('editor')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!isAdmin) return
    return onSnapshot(collection(db, 'users'), (s) => setUsers(s.docs.map((d) => d.data() as AppUser).sort((a, b) => a.email.localeCompare(b.email))))
  }, [isAdmin])

  if (!isAdmin) return <Empty icon="🔒" text="המסך הזה זמין רק למנהל הראשי" />

  const add = async () => {
    const e = email.trim().toLowerCase()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return toast('כתובת מייל לא תקינה', 'err')
    try {
      await upsertUser(e, name.trim())
      if (name.trim()) await setUserName(e, name.trim())
      if (role !== 'editor') await setUserRole(e, role)
      toast('המשתמש נוסף ✓'); setEmail(''); setName(''); setRole('editor')
    } catch { toast('ההוספה נכשלה', 'err') }
  }

  const onlineByEmail = new Map(Object.values(presence).map((p) => [p.email, p]))
  const activeLocks = Object.entries(locks)

  const doMerge = async (file: File) => {
    try {
      const data = JSON.parse(await file.text())
      if (!isImportFile(data)) return toast('זה לא קובץ ייבוא תוכן (אולי זה קובץ גיבוי?)', 'err')
      const { ops, newCards, newBlocks, updatedCards } = buildImportOps(data, nodes, tags, actor!)
      if (!ops.length) return toast('כל התוכן בקובץ כבר קיים באתר ✓', 'info')
      if (!(await askConfirm('לייבא את התוכן?', { message: `יתווספו ${newCards} כרטיסיות חדשות ו-${newBlocks} פריטי תוכן (עדכון ${updatedCards} כרטיסיות קיימות).\nשום דבר קיים לא יימחק.`, okText: 'כן, לייבא' }))) return
      const r = await change(ops, `ייבוא תוכן מקובץ (${newCards} כרטיסיות, ${newBlocks} פריטים)`, 'import')
      if (r !== 'error') toast('התוכן יובא ✓')
    } catch (e) {
      console.error(e)
      toast('קובץ לא תקין', 'err')
    } finally {
      if (importRef.current) importRef.current.value = ''
    }
  }

  const doImport = async (file: File) => {
    try {
      const data = JSON.parse(await file.text())
      if (!(await askConfirm('לשחזר את כל המידע מהקובץ?', { message: 'פריטים קיימים עם אותו מזהה יוחלפו (הכל נרשם בהיסטוריה).', okText: 'כן, לשחזר', danger: true }))) return
      const n = await importAll(data, actor!, nodes)
      toast(`שוחזרו ${n} פריטים ✓`)
    } catch (e) {
      console.error(e)
      toast('קובץ לא תקין או שהשחזור נכשל', 'err')
    }
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <AdminOnlyBanner text="המסך הזה מוצג רק למנהלים." />
      <PageTitle icon={<ShieldCheck size={22} />} sub="מי נכנס לאתר ומה מותר לו">ניהול משתמשים</PageTitle>
      <section className="panel p-4 shadow-sm">
        <h2 className="font-semibold mb-3">הוספת עובד מורשה</h2>
        <div className="flex flex-col sm:flex-row gap-2">
          <input className="input" dir="ltr" type="email" placeholder="worker@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="input" placeholder="שם שיוצג באתר, למשל: מוישי בלום" value={name} onChange={(e) => setName(e.target.value)} />
          <select className="input sm:!w-auto" value={role} onChange={(e) => setRole(e.target.value as AppUser['role'])}>{ROLE_OPTIONS}</select>
          <button className="btn btn-primary shrink-0" onClick={add}>הוספה</button>
        </div>
        <p className="text-xs opacity-75 mt-2">המשתמש נכנס עם חשבון Google של הכתובת הזו. <b>מנהל</b>: עורך ישירות, מאשר שינויים ורואה את האזור הנעול. <b>עורך</b>: כל שינוי שלו מגיע לאישור. <b>צופה</b>: רק צפייה והעתקה.</p>
      </section>

      <section className="panel shadow-sm divide-y divide-black/5 dark:divide-white/5">
        {users.map((u) => {
          const p = onlineByEmail.get(u.email)
          const isMain = isAdminEmail(u.email)
          return (
            <div key={u.email} className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 sm:py-3">
              <div className="flex items-center gap-3 flex-1 min-w-0">
              <Avatar src={u.photo} name={u.name || u.email} size={38} ring={p?.online ? '#22c55e' : undefined} />
              <div className="flex-1 min-w-0">
                <div className="font-medium flex items-center gap-1.5 mb-1 sm:mb-0">
                  <NameEdit value={nameOf(u.email) !== u.email ? nameOf(u.email) : u.name} onSave={(n) => setUserName(u.email, n).then(() => toast('השם נשמר ✓')).catch(() => toast('שמירת השם נכשלה', 'err'))} />
                  {isMain && '👑'} {u.status === 'blocked' && <span className="text-danger text-xs">(חסום)</span>}
                </div>
                <div className="text-xs opacity-75 break-words"><bdi dir="ltr">{u.email}</bdi></div>
                <div className="text-xs opacity-75">{p?.online ? '🟢 מחובר עכשיו' : u.lastSeen ? `נראה ${timeAgo(u.lastSeen)}` : 'עוד לא נכנס'} · <span className="whitespace-nowrap">נוסף {formatTime(u.addedAt)}</span></div>
              </div>
              </div>
              {!isMain && (
                <div className="grid grid-cols-2 sm:flex gap-2 shrink-0">
                  <select className="input col-span-2 sm:!w-auto" value={u.role || 'editor'} title="הרשאות"
                    onChange={(e) => void setUserRole(u.email, e.target.value as AppUser['role']).then(() => toast('ההרשאה עודכנה ✓')).catch(() => toast('העדכון נכשל – ייתכן שצריך לעדכן את חוקי Firestore', 'err'))}>{ROLE_OPTIONS}</select>
                  {u.status === 'active'
                    ? <button className="btn btn-soft" onClick={() => void setUserStatus(u.email, 'blocked').then(() => toast('נחסם'))}>חסימה</button>
                    : <button className="btn btn-soft" onClick={() => void setUserStatus(u.email, 'active').then(() => toast('החסימה שוחררה'))}>שחרור חסימה</button>}
                  <button className="btn btn-danger" onClick={() => void askConfirm(`להסיר את ${nameOf(u.email)}?`, { message: 'הוא לא יוכל להיכנס לאתר יותר.', okText: 'כן, להסיר', danger: true }).then((ok) => { if (ok) void removeUser(u.email).then(() => toast('הוסר')) })}>הסרה</button>
                </div>
              )}
            </div>
          )
        })}
      </section>

      <section className="panel p-4 shadow-sm">
        <h2 className="font-semibold mb-3">🔒 נעילות עריכה פעילות</h2>
        {activeLocks.length === 0 && <div className="text-sm opacity-75">אין כרגע נעילות</div>}
        {activeLocks.map(([nid, l]) => (
          <div key={nid} className="flex items-center gap-2 py-2 text-sm">
            <span className="flex-1 min-w-0">{nodes.get(nid)?.title ?? nid} – {l.name} {l.expiresAt < Date.now() && <span className="text-amber-800 dark:text-amber-300">(פג תוקף)</span>}</span>
            <button className="btn btn-soft shrink-0" onClick={() => void forceReleaseLock(nid).then(() => toast('הנעילה שוחררה'))}>שחרור נעילה</button>
          </div>
        ))}
      </section>

      <section className="panel p-4 shadow-sm space-y-2">
        <h2 className="font-semibold">📥 ייבוא תוכן</h2>
        <p className="text-sm opacity-80">מוסיף כרטיסיות ופריטים מקובץ ייבוא (kb-import) לתוך הקטגוריות הקיימות. לא מוחק ולא דורס כלום, ותוכן שכבר קיים לא ייכנס פעמיים.</p>
        <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && void doMerge(e.target.files[0])} />
        <button className="btn btn-primary" onClick={() => importRef.current?.click()}>בחירת קובץ ייבוא…</button>
      </section>

      <section className="panel p-4 shadow-sm space-y-2">
        <h2 className="font-semibold">💾 גיבוי ושחזור</h2>
        <p className="text-sm opacity-80">ייצוא מלא זמין בתפריט המשתמש (“ייצוא כל המידע”). גיבוי אוטומטי יומי רץ דרך GitHub Actions (ראו המדריך). כאן אפשר לשחזר מקובץ גיבוי:</p>
        <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && void doImport(e.target.files[0])} />
        <button className="btn btn-soft" onClick={() => fileRef.current?.click()}>שחזור מקובץ גיבוי…</button>
      </section>
    </div>
  )
}

const ROLE_OPTIONS = (
  <>
    <option value="admin">👑 מנהל</option>
    <option value="editor">✏️ עורך (באישור)</option>
    <option value="viewer">👁 צופה בלבד</option>
  </>
)

function NameEdit({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value || '')
  useEffect(() => setV(value || ''), [value])
  const dirty = v.trim() !== (value || '')
  return (
    <span className="flex items-center gap-1.5 min-w-0 flex-1 sm:flex-none">
      <input className="input !min-h-10 !py-1 min-w-0 sm:!w-52 font-medium" placeholder="שם לתצוגה" value={v} onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && dirty && v.trim()) onSave(v.trim()) }} />
      {dirty && v.trim() && <button className="btn btn-primary !min-h-10 !py-1 shrink-0" onClick={() => onSave(v.trim())}>שמירה</button>}
    </span>
  )
}
