/** תפריט עליון קבוע – מופיע בכל עמוד, מותאם למחשב ולמובייל */
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight, ArrowLeft, Home, Search, Eye, PenLine, Star, History, Users, Bell, Moon, Sun, LogOut, Palette, Tags, Trash2,
  ShieldCheck, Download, CloudOff, Check, Loader2, AlertTriangle, Inbox, Menu, Sparkles,
} from 'lucide-react'
import { useStore } from '../state/store'
import { useAuth } from '../state/auth'
import { Avatar } from './ui'
import { Orbit, themeSwap } from './Fx'
import SearchPanel from './SearchPanel'
import { markProposalSeen } from '../lib/data'
import { timeAgo } from '../lib/util'
import { APP_NAME } from '../lib/config'

/** פתיחת החיפוש ממקום אחר בדף (שדה החיפוש הגדול בדף הבית) */
const OPEN_SEARCH = 'kb-open-search'
export const openSearchPanel = () => window.dispatchEvent(new Event(OPEN_SEARCH))

export default function TopBar() {
  const { editMode, setEditMode, presence, pending, myUpdates, saveState, connected, pendingSync, prefs, setPrefs, dark, motion } = useStore()
  const { actor, isAdmin, isViewer, logout } = useAuth()
  const nav = useNavigate()
  const loc = useLocation()
  // בפתיחת האתר החיבור עוד לא נוצר: מודיעים על ניתוק רק אם הוא נמשך
  const [offline4s, setOffline4s] = useState(false)
  useEffect(() => {
    if (connected) return
    const t = window.setTimeout(() => setOffline4s(true), 4000)
    return () => { window.clearTimeout(t); setOffline4s(false) }
  }, [connected])
  const [searchOpen, setSearchOpen] = useState(false)
  const [menu, setMenu] = useState<'' | 'online' | 'profile' | 'bell'>('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearchOpen(true) }
      else if (e.key === '/' && !typing) { e.preventDefault(); setSearchOpen(true) }
    }
    const openSearch = () => setSearchOpen(true)
    window.addEventListener('keydown', onKey)
    window.addEventListener(OPEN_SEARCH, openSearch)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener(OPEN_SEARCH, openSearch) }
  }, [])
  useEffect(() => setMenu(''), [loc.pathname])

  const online = useMemo(() => Object.values(presence).filter((p) => p.online).sort((a, b) => a.name.localeCompare(b.name)), [presence])
  const offline = useMemo(() => Object.values(presence).filter((p) => !p.online).sort((a, b) => b.lastActive - a.lastActive).slice(0, 10), [presence])
  const bellCount = isAdmin ? pending.length : myUpdates.length

  return (
    <>
      <header className="topbar sticky top-0 z-40 bg-[var(--card)]/95 text-[var(--card-fg)] [--primary-text:var(--primary-on-card)] backdrop-blur border-b border-black/5 dark:border-white/10" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="max-w-[1800px] mx-auto flex items-center gap-1 px-2 sm:px-4 h-14">
          <button className="icon-btn" onClick={() => nav(-1)} aria-label="אחורה" title="אחורה"><ArrowRight size={20} /></button>
          <button className="icon-btn hidden sm:inline-flex" onClick={() => nav(1)} aria-label="קדימה" title="קדימה"><ArrowLeft size={20} /></button>
          <Link to="/" className="icon-btn" aria-label="בית" title="דף הבית"><Home size={20} /></Link>
          <Link to="/" className="font-bold text-primary hidden md:block mx-1 whitespace-nowrap">{APP_NAME}</Link>

          <button onClick={() => setSearchOpen(true)} aria-label="חיפוש" className="relative flex-1 min-w-10 mx-1 flex justify-center sm:justify-start items-center gap-2 h-10 px-2 sm:px-3 rounded-xl bg-black/5 dark:bg-white/10 text-sm hover:bg-black/10 dark:hover:bg-white/15 max-w-xl">
            <Search size={18} className="shrink-0" /><span className="truncate hidden min-[400px]:inline">חיפוש…</span>
            <Orbit color="var(--primary)" radius=".75rem" />
            <kbd className="hidden lg:inline mr-auto text-xs border rounded px-1">Ctrl K</kbd>
          </button>

          {!isViewer && (
          <div className="flex rounded-xl bg-black/5 dark:bg-white/10 p-0.5 shrink-0" role="group" aria-label="מצב תצוגה">
            <button aria-pressed={!editMode} aria-label="מצב צפייה" onClick={() => setEditMode(false)} className={`flex items-center justify-center gap-1 w-[34px] sm:w-auto sm:px-3 h-9 rounded-lg text-sm ${!editMode ? 'bg-[var(--card)] shadow font-semibold' : ''}`} title="מצב צפייה"><Eye size={17} /><span className="hidden lg:inline">צפייה</span></button>
            <button aria-pressed={editMode} aria-label="מצב עריכה" onClick={() => setEditMode(true)} className={`flex items-center justify-center gap-1 w-[34px] sm:w-auto sm:px-3 h-9 rounded-lg text-sm ${editMode ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow font-semibold' : ''}`} title="מצב עריכה"><PenLine size={17} /><span className="hidden lg:inline">עריכה</span></button>
          </div>
          )}

          <div className={`flex items-center justify-center shrink-0 min-w-7 ${connected && saveState !== 'saving' && saveState !== 'error' && !pendingSync ? 'max-[409px]:hidden' : ''}`} title={!connected ? 'אין חיבור – שינויים יישמרו כשהחיבור יחזור' : saveState === 'error' ? 'שגיאת שמירה' : (saveState === 'saving' || pendingSync) ? 'השינוי נשמר במכשיר ונשלח לענן…' : 'הכל שמור בענן'}>
            {!connected ? <CloudOff size={18} className="text-danger" />
              : saveState === 'error' ? <AlertTriangle size={18} className="text-danger" />
                : (saveState === 'saving' || pendingSync) ? <span className="flex items-center gap-1 text-xs font-medium text-amber-800 bg-amber-100 rounded-full px-2 py-1"><Loader2 size={14} className="animate-spin" /><span className="hidden sm:inline">שומר בענן…</span></span>
                  : <Check size={18} className="draw text-emerald-600 dark:text-emerald-400" />}
          </div>

          {!isViewer && <Link to="/design" className="icon-btn max-[409px]:hidden" title="עיצוב האתר (רקע, צבעים, גודל כרטיסיות)"><Palette size={20} /></Link>}
          <Link to="/favorites" className="icon-btn hidden md:inline-flex" title="מועדפים"><Star size={20} /></Link>
          <Link to="/history" className="icon-btn hidden md:inline-flex" title="היסטוריית שינויים"><History size={20} /></Link>

          <div className="relative hidden sm:block">
            <button className="icon-btn relative" onClick={() => setMenu(menu === 'online' ? '' : 'online')} title="מחוברים עכשיו">
              <Users size={20} />
              <span className="absolute -top-0.5 -left-0.5 bg-emerald-700 text-white text-[10px] rounded-full min-w-4 h-4 px-1 flex items-center justify-center">{online.length}</span>
            </button>
            {menu === 'online' && (
              <Dropdown onClose={() => setMenu('')}>
                <div className="px-3 py-2 text-xs opacity-75">מחוברים עכשיו</div>
                {online.map((p) => (
                  <div key={p.uid} className="flex items-center gap-2 px-3 py-2">
                    <Avatar src={p.photo} name={p.name} size={30} ring="#22c55e" />
                    <div className="min-w-0"><div className="text-sm font-medium truncate">{p.name}</div>
                      <div className="text-xs opacity-75 truncate">{p.editing ? '✏️ עורך עכשיו' : 'פעיל'} · {timeAgo(p.lastActive)}</div></div>
                  </div>
                ))}
                {offline.length > 0 && <div className="px-3 py-2 text-xs border-t border-black/5 dark:border-white/10">לא מחוברים</div>}
                {offline.map((p) => (
                  <div key={p.uid} className="flex items-center gap-2 px-3 py-1.5 opacity-75">
                    <Avatar src={p.photo} name={p.name} size={24} />
                    <div className="text-sm truncate">{p.name} · {timeAgo(p.lastActive)}</div>
                  </div>
                ))}
              </Dropdown>
            )}
          </div>

          <div className="relative">
            <button className="icon-btn relative" onClick={() => setMenu(menu === 'bell' ? '' : 'bell')} title={isAdmin ? 'הצעות לאישור' : 'התראות'}>
              {isAdmin ? <Inbox size={20} /> : <Bell size={20} />}
              {bellCount > 0 && <span className="absolute -top-0.5 -left-0.5 bg-red-600 text-white text-[10px] rounded-full min-w-4 h-4 px-1 flex items-center justify-center">{bellCount}</span>}
            </button>
            {menu === 'bell' && (
              <Dropdown onClose={() => setMenu('')}>
                {isAdmin ? (
                  <>
                    <div className="px-3 py-2 text-xs opacity-75">{pending.length ? `${pending.length} הצעות ממתינות לאישורך` : 'אין הצעות ממתינות 🎉'}</div>
                    {pending.slice(0, 6).map((p) => (
                      <Link key={p.id} to="/review" className="flex items-center gap-2 px-3 py-2 hover:bg-black/5 dark:hover:bg-white/10">
                        <Avatar src={p.authorPhoto} name={p.authorName} size={26} />
                        <div className="min-w-0"><div className="text-sm truncate">{p.summary}</div><div className="text-xs opacity-75">{p.authorName} · {timeAgo(p.createdAt)}</div></div>
                      </Link>
                    ))}
                    <Link to="/review" className="block text-center text-sm text-primary py-2 border-t border-black/5 dark:border-white/10">למסך האישורים</Link>
                  </>
                ) : (
                  <>
                    <div className="px-3 py-2 text-xs opacity-75">{myUpdates.length ? 'עדכונים על ההצעות שלך' : 'אין עדכונים חדשים'}</div>
                    {myUpdates.map((p) => (
                      <button key={p.id} onClick={() => void markProposalSeen(p.id)} className="w-full text-right px-3 py-2 hover:bg-black/5 dark:hover:bg-white/10">
                        <div className="text-sm">{p.status === 'approved' ? '✅ אושר:' : '❌ נדחה:'} {p.summary}</div>
                        {p.reviewerNote && <div className="text-xs opacity-80">הערת המנהל: {p.reviewerNote}</div>}
                      </button>
                    ))}
                    <Link to="/review" className="block text-center text-sm text-primary py-2 border-t border-black/5 dark:border-white/10">ההצעות שלי ({pending.length} ממתינות)</Link>
                  </>
                )}
              </Dropdown>
            )}
          </div>

          <div className="relative">
            <button onClick={() => setMenu(menu === 'profile' ? '' : 'profile')} className="flex items-center gap-1 rounded-full p-0.5 hover:ring-2 ring-[var(--primary)]/40" aria-label="תפריט משתמש">
              <span className="sm:hidden icon-btn !w-9 !h-9"><Menu size={18} /></span>
              <span className="hidden sm:block"><Avatar src={actor?.photo} name={actor?.name} size={34} /></span>
            </button>
            {menu === 'profile' && (
              <Dropdown onClose={() => setMenu('')}>
                <div className="flex items-center gap-2 px-3 py-3 border-b border-black/5 dark:border-white/10">
                  <Avatar src={actor?.photo} name={actor?.name} size={38} />
                  <div className="min-w-0"><div className="font-medium truncate">{actor?.name}</div><div className="text-xs opacity-75 truncate" dir="ltr">{actor?.email}</div>
                    <div className="text-xs mt-0.5">{isAdmin ? '👑 מנהל ראשי' : '🧑‍🔧 עובד מורשה'}</div></div>
                </div>
                <MItem to="/favorites" icon={<Star size={17} />} label="המועדפים שלי" />
                <MItem to="/history" icon={<History size={17} />} label="היסטוריית שינויים" />
                <MItem to="/review" icon={<Inbox size={17} />} label={isAdmin ? 'אישור הצעות' : 'ההצעות שלי'} />
                <MItem to="/online" icon={<Users size={17} />} label={`מחוברים (${online.length})`} />
                <MItem to="/tags" icon={<Tags size={17} />} label="תגיות" />
                <MItem to="/design" icon={<Palette size={17} />} label="עיצוב ותצוגה ותמונת רקע" />
                <MItem to="/trash" icon={<Trash2 size={17} />} label="סל מחזור" />
                {isAdmin && <MItem to="/users" icon={<ShieldCheck size={17} />} label="ניהול משתמשים וגיבויים 🔒" />}
                <MItem to="/diag" icon={<CloudOff size={17} />} label="בדיקת חיבור" />
                <MItem to="/export" icon={<Download size={17} />} label="ייצוא המידע (Excel / PDF / Word)" />
                <button onClick={(e) => themeSwap(e.currentTarget, () => setPrefs({ dark: !dark }))} className="w-full flex items-center gap-2 px-3 py-2.5 hover:bg-black/5 dark:hover:bg-white/10">{dark ? <Sun size={17} /> : <Moon size={17} />}{dark ? 'מצב בהיר' : 'מצב כהה'}</button>
                <button onClick={() => setPrefs({ motion: !motion })} aria-pressed={motion} className="w-full flex items-center gap-2 px-3 py-2.5 hover:bg-black/5 dark:hover:bg-white/10"><Sparkles size={17} />{motion ? 'כיבוי האנימציות (רק אצלי)' : 'הפעלת האנימציות'}</button>
                {prefs.dark !== null && <button onClick={() => setPrefs({ dark: null })} className="w-full px-3 py-1.5 text-xs opacity-75 text-right hover:bg-black/5">לפי הגדרות המכשיר</button>}
                <button onClick={() => void logout()} className="w-full flex items-center gap-2 px-3 py-2.5 hover:bg-black/5 dark:hover:bg-white/10 text-danger border-t border-black/5 dark:border-white/10"><LogOut size={17} />התנתקות</button>
              </Dropdown>
            )}
          </div>
        </div>
        {editMode ? <div className="h-1 bg-[var(--primary)]" /> : <span aria-hidden className={`flow-line absolute bottom-0 inset-x-0 ${saveState === 'saving' ? 'busy' : ''}`} />}
        {!connected && offline4s && <div className="text-center text-xs bg-red-600 text-white py-1">אין חיבור לשרת – אפשר להמשיך לצפות, השינויים יישלחו כשהחיבור יחזור · <Link to="/diag" className="underline font-semibold">בדיקת חיבור</Link></div>}
      </header>
      {searchOpen && <SearchPanel onClose={() => setSearchOpen(false)} />}
    </>
  )
}

function Dropdown({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <>
      {/* גובה מפורש: התפריט העליון מטושטש, ולכן inset-0 היה מכסה רק אותו ולחיצה בחוץ לא סגרה */}
      <div className="fixed top-0 inset-x-0 h-dvh z-40" onClick={onClose} />
      <div className="absolute left-0 top-12 z-50 w-72 max-w-[calc(100vw-1rem)] max-h-[75vh] overflow-y-auto menu-in drop-in panel shadow-2xl border border-black/10 dark:border-white/10 text-sm py-1">{children}</div>
    </>
  )
}

function MItem({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return <Link to={to} className="flex items-center gap-2 px-3 py-2.5 hover:bg-black/5 dark:hover:bg-white/10">{icon}{label}</Link>
}
