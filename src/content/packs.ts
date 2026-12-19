/**
 * "חבילות תוכן" – תוכן שנוסף מהקוד (רק תוכן לא סודי!).
 * מנהל שנכנס לדף הבית רואה כפתור אחד להוספה. סודות לעולם לא נכנסים לכאן –
 * הקוד של האתר גלוי לכל מי שפותח אותו בדפדפן.
 */
import type { ImportFile } from '../lib/importer'

export interface ContentPack { id: string; title: string; load: () => Promise<ImportFile> }

export const CONTENT_PACKS: ContentPack[] = [
  { id: '2026-12-18', title: 'קטגוריה חדשה "קודים לפלאפון *#" (שיאומי, גדסי, בלו פון, F33, W35), קודי משווק בסינונים, קטגוריה "כללי" וקטגוריית "החנות" (צ׳קליסט פתיחה, פרטי העסק, אתרים לעבודה)', load: () => import('./pack-2026-12-18.json').then((m) => m.default as unknown as ImportFile) },
]
