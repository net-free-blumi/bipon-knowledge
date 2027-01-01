/**
 * מצב הדגמה לבודקי גוגל פליי (רק באפליקציה): תוכן לדוגמה שנמצא בקוד, בלי חשבון ובלי שום גישה לשרת.
 * כל התכונות פתוחות, כולל אלה של המנהל, כי גוגל דורשת לבדוק הכל. השינויים נשארים בזיכרון (lib/fs.ts).
 * הבודקים צריכים להיכנס בלי אישור מנהל, ואסור שיראו את התוכן האמיתי. לכן אין כאן סיסמה: אין על מה להגן.
 */
import type { Actor } from './data'

const KEY = 'kb-demo'
export const isDemo = localStorage.getItem(KEY) === '1'
export function setDemo(on: boolean) {
  if (on) localStorage.setItem(KEY, '1')
  else localStorage.removeItem(KEY)
  location.assign('/')
}

export const demoActor: Actor = { uid: 'demo', email: 'demo@example.com', name: 'Google Play review', photo: '', isAdmin: true }
