// גיבוי מלא של Firestore + Realtime Database לקובץ JSON.
// רץ אוטומטית כל לילה ב-GitHub Actions (חינם), ואפשר גם ידנית:
//   GOOGLE_APPLICATION_CREDENTIALS=service-account.json node scripts/backup.mjs
import { initializeApp, cert, applicationDefault } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { mkdirSync, writeFileSync } from 'node:fs'

const sa = process.env.FIREBASE_SERVICE_ACCOUNT
initializeApp({ credential: sa ? cert(JSON.parse(sa)) : applicationDefault() })
const db = getFirestore()

const COLLECTIONS = ['nodes', 'tags', 'settings', 'users', 'proposals', 'auditLogs', 'versions', 'comments', 'userPrefs']
const out = { exportedAt: new Date().toISOString(), version: 1 }
for (const c of COLLECTIONS) {
  const snap = await db.collection(c).get()
  out[c] = snap.docs.map((d) => ({ _id: d.id, ...d.data() }))
  console.log(`${c}: ${snap.size}`)
}
mkdirSync('backups', { recursive: true })
const file = `backups/backup-${new Date().toISOString().slice(0, 10)}.json`
writeFileSync(file, JSON.stringify(out))
console.log('saved', file)
