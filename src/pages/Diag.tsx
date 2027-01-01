/** בדיקת חיבור: בודק כל שירות בנפרד ומציג מה עובד ומה נחסם */
import { useCallback, useEffect, useState } from 'react'
import { doc, getDocFromServer, waitForPendingWrites } from 'firebase/firestore'
import { isDemo } from '../lib/demo'
import { restCommit } from '../lib/rest'
import { ref, get } from 'firebase/database'
import { auth, db, rtdb, firebaseConfig } from '../lib/firebase'

type R = { name: string; ok: boolean | null; ms?: number; detail?: string }

const withTimeout = <T,>(p: Promise<T>, ms = 12000) =>
  Promise.race([p, new Promise<T>((_, rej) => window.setTimeout(() => rej(new Error(`אין תשובה אחרי ${ms / 1000} שניות`)), ms))])

export default function Diag() {
  const [rows, setRows] = useState<R[]>([])
  const [running, setRunning] = useState(false)

  const run = useCallback(async () => {
    setRunning(true)
    const tests: [string, () => Promise<string | void>][] = [
      ['חיבור לאינטרנט', async () => { if (!navigator.onLine) throw new Error('הדפדפן מדווח שאין רשת') }],
      ['התחברות (Auth)', async () => { const t = await withTimeout(auth.currentUser!.getIdToken(true)); return `מחובר: ${auth.currentUser?.email} (${t.length} תווים)` }],
      ['שרת Firestore (רשת)', async () => { await withTimeout(fetch('https://firestore.googleapis.com/', { mode: 'no-cors' })) }],
      ['קריאה מ-Firestore', async () => { const s = await withTimeout(getDocFromServer(doc(db, 'users', auth.currentUser!.email!.toLowerCase()))); return s.exists() ? 'המשתמש נמצא במסד' : 'מחובר, אבל המשתמש לא קיים במסד' }],
      ['שינויים שממתינים לשליחה', async () => { await withTimeout(waitForPendingWrites(db), 20000); return 'אין שינויים תקועים' }],
      ['כתיבה ל-Firestore (שמירה)', async () => { await withTimeout(restCommit([{ kind: 'set', path: 'settings/diag', data: { at: Date.now(), by: auth.currentUser!.email } }]), 20000); return 'נשמר בשרת' }],
      ['שרת Realtime Database (רשת)', async () => { await withTimeout(fetch(`${firebaseConfig.databaseURL}/.json?shallow=true`, { mode: 'no-cors' })) }],
      ['קריאה מ-Realtime Database', async () => { await withTimeout(get(ref(rtdb, 'locks'))) }],
    ]
    if (isDemo) tests.splice(1) // בהדגמה אין שרת לבדוק
    const out: R[] = tests.map(([name]) => ({ name, ok: null }))
    setRows([...out])
    for (let i = 0; i < tests.length; i++) {
      const t0 = performance.now()
      try {
        const d = await tests[i][1]()
        out[i] = { name: tests[i][0], ok: true, ms: Math.round(performance.now() - t0), detail: d || '' }
      } catch (e) {
        const err = e as { code?: string; message?: string }
        out[i] = { name: tests[i][0], ok: false, ms: Math.round(performance.now() - t0), detail: `${err.code ? err.code + ': ' : ''}${err.message ?? String(e)}` }
      }
      setRows([...out])
    }
    setRunning(false)
  }, [])

  useEffect(() => { void run() }, [run])

  return (
    <div className="space-y-4 max-w-3xl">
      <h1 className="on-page text-2xl font-bold">🔌 בדיקת חיבור</h1>
      <p className="on-page text-sm">הבדיקה מנסה להגיע לכל שירות בנפרד. אם משהו נכשל – צלמו את המסך הזה ושלחו.</p>
      <div className="panel shadow-sm divide-y divide-black/5 dark:divide-white/10">
        {rows.map((r) => (
          <div key={r.name} className="px-4 py-3 flex gap-3 items-start">
            <span className="text-xl">{r.ok === null ? '⏳' : r.ok ? '✅' : '❌'}</span>
            <div className="flex-1 min-w-0">
              <div className="font-medium">{r.name} {r.ms !== undefined && <span className="text-xs opacity-75">({r.ms}ms)</span>}</div>
              {r.detail && <div className="text-xs opacity-80 break-all" dir="auto">{r.detail}</div>}
            </div>
          </div>
        ))}
      </div>
      <div className="on-page text-xs" dir="ltr">project: {firebaseConfig.projectId} · db: {firebaseConfig.databaseURL} · {navigator.userAgent}</div>
      <button className="btn btn-primary" disabled={running} onClick={run}>{running ? 'בודק…' : 'בדיקה חוזרת'}</button>
    </div>
  )
}
