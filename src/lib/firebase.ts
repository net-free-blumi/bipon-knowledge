/** אתחול Firebase. ההגדרות מגיעות ממשתני סביבה (VITE_FIREBASE_*), ראו .env.example */
import { initializeApp } from 'firebase/app'
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserPopupRedirectResolver, GoogleAuthProvider, connectAuthEmulator, signInWithCredential } from 'firebase/auth'
import { doc as fsDoc, setDoc as fsSetDoc, getDoc as fsGetDoc, initializeFirestore, memoryLocalCache, connectFirestoreEmulator } from 'firebase/firestore'
import { getDatabase, connectDatabaseEmulator, ref as dbRef, set as dbSet } from 'firebase/database'
import { isNative } from './native'

const env = import.meta.env
/** דומיינים שבהם ההתחברות עוברת דרך האתר עצמו (אחרי שהכתובת אושרה ב-Google Cloud) */
const SAME_ORIGIN_AUTH_HOSTS: string[] = ['bipon-1.vercel.app']
export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  // התחברות דרך הדומיין של האתר עצמו (vercel.json מעביר את /__/auth לפיירבייס).
  // זה מונע תקלות התחברות בטלפונים. דורש שהכתובת https://<host>/__/auth/handler תאושר ב-Google Cloud.
  authDomain: SAME_ORIGIN_AUTH_HOSTS.includes(location.host) ? location.host : env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
  databaseURL: env.VITE_FIREBASE_DATABASE_URL,
}

export const isConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.databaseURL)

export const app = isConfigured ? initializeApp(firebaseConfig) : (null as never)
// שמירת ההתחברות נקבעת כבר באתחול (ולא setPersistence אחר כך – זה התנגש עם החזרה מגוגל ונתק משתמשים מיד)
export const auth = isConfigured
  ? initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence], ...(isNative ? {} : { popupRedirectResolver: browserPopupRedirectResolver }) })
  : (null as never)

/** מצב פיתוח מקומי מול Firebase Emulators (לבדיקות בלבד) */
export const useEmulators = env.VITE_USE_EMULATORS === 'true'

export const db = isConfigured
  ? initializeFirestore(app, {
    // מטמון בזיכרון: המטמון הקבוע (IndexedDB) נתקע ב-Chrome אצל המשתמש (במחשב ובטלפון) – זה אמין יותר
    localCache: memoryLocalCache(),
    // זיהוי אוטומטי: streaming כשאפשר, long polling כשרשת/פרוקסי חוסמים streaming
    experimentalAutoDetectLongPolling: true,
  })
  : (null as never)
export const rtdb = isConfigured ? getDatabase(app) : (null as never)

if (isConfigured && useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  connectDatabaseEmulator(rtdb, '127.0.0.1', 9000)
  // כניסה מהירה לבדיקות: window.__devSignIn('someone@gmail.com', 'Name')
  ;(window as unknown as Record<string, unknown>).__devSignIn = (email: string, name = email) =>
    signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true, name })))
  ;(window as unknown as Record<string, unknown>).__fbTest = {
    write: (path: string, data: object) => fsSetDoc(fsDoc(db, path), data),
    read: (path: string) => fsGetDoc(fsDoc(db, path)).then((s) => s.data()),
    rtdbWrite: (path: string, data: unknown) => dbSet(dbRef(rtdb, path), data),
  }
}

export const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' })
