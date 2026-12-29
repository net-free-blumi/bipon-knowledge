/**
 * כותב את הגדרות Firebase הציבוריות ל-.env.production.local, בשביל בניית האפליקציה ב-GitHub Actions.
 * ההגדרות נלקחות מהאתר החי (כל דפדפן מוריד אותן ממילא), כך שלא צריך לשמור אותן במאגר.
 */
import { writeFileSync } from 'node:fs'
const SITE = 'https://bipon-1.vercel.app'
const html = await (await fetch(SITE)).text()
const js = await (await fetch(SITE + html.match(/\/assets\/index-[^"]+\.js/)[0])).text()
const env = Object.fromEntries([...js.matchAll(/(VITE_FIREBASE_[A-Z_]+):[`"']([^`"']*)[`"']/g)].map((m) => [m[1], m[2]]))
for (const k of ['API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'APP_ID', 'DATABASE_URL']) if (!env[`VITE_FIREBASE_${k}`]) throw new Error(`missing VITE_FIREBASE_${k}`)
writeFileSync('.env.production.local', Object.entries(env).map(([k, v]) => `${k}=${v}\n`).join(''))
console.log(`${Object.keys(env).length} settings`)
