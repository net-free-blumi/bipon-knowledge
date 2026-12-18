/**
 * הגדרות קבועות של המערכת.
 * כתובת המנהל הראשי מופיעה גם בחוקי האבטחה (firestore.rules / database.rules.json).
 * אם משנים אותה כאן – חובה לשנות גם שם.
 */
export const ADMIN_EMAIL = 'mchb0556706325@gmail.com'
/** כל כתובות המנהלים (מנהל ראשי + מנהלים נוספים). חייב להתאים לחוקי האבטחה. */
export const ADMIN_EMAILS = [ADMIN_EMAIL, '123123mushh@gmail.com']
export const isAdminEmail = (email?: string | null) => !!email && ADMIN_EMAILS.includes(email.trim().toLowerCase())

/** משך חיי נעילת עריכה (מ"ש). הנעילה מתחדשת כל LOCK_HEARTBEAT_MS כל עוד העורך פתוח. */
export const LOCK_TTL_MS = 90_000
export const LOCK_HEARTBEAT_MS = 30_000

export const APP_NAME = 'מאגר הידע'
