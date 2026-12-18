/** תוכן ראשוני לפי האפיון. נוצר פעם אחת ע"י המנהל כשהמאגר ריק. */
import type { Block, ChangeOp, KNode, Tag } from './types'
import { makeNode, type Actor } from './data'
import { uid } from './util'

const b = (type: Block['type'], content: string, tags: string[] = []): Block => ({
  id: uid(), type, content, tags,
  onClick: type === 'code' || type === 'copy' ? 'copy' : 'none',
})

export function buildSeed(actor: Actor): ChangeOp[] {
  const nodes: KNode[] = []
  let order = 1000
  const add = (parent: KNode | null, title: string, icon: string, extra: Partial<KNode> = {}) => {
    const n = makeNode({ parentId: parent?.id ?? null, title, icon, order: (order += 1000), ...extra }, actor)
    nodes.push(n)
    return n
  }

  const repairs = add(null, 'תיקוני סלולר', '🔧', { style: { bg: '#4f46e5', color: '#ffffff', colSpan: 2 } })
  add(repairs, 'אייפון', '🍎', {
    tags: ['אייפון'],
    blocks: [b('note', '<p>אייפון 110 - פותחים מהגב ולא דרך המסך.</p>', ['אייפון'])],
  })
  add(repairs, 'סמסונג', '📱', { tags: ['סמסונג'] })
  const xiaomi = add(repairs, 'שיאומי', '🟠', { tags: ['שיאומי'] })
  add(xiaomi, 'תיקונים', '🛠️', {
    tags: ['שיאומי'],
    blocks: [b('note', '<p>בשיאומי יש קוד -+_+555-+-- - לעדכן אחרי זה את הטביעת אצבע.</p>', ['שיאומי', 'קודים'])],
  })
  add(xiaomi, 'תקלות', '⚠️')
  add(xiaomi, 'מדריכים', '📘')

  const xiaomiHalf = add(null, 'שיאומי חצי טץ', '🟧', { style: { bg: '#f97316', color: '#ffffff' } })
  add(xiaomiHalf, 'קודים לשיאומי', '🔢', {
    tags: ['קודים', 'שיאומי', 'imei'],
    blocks: [
      b('code', '##06#_#*', ['קודים', 'imei']),
      b('note', '<p>בדיקת מצב IMEI.</p>', ['imei']),
    ],
  })
  add(xiaomiHalf, 'גרסאות לשיאומי', '🗂️', { tags: ['שיאומי'] })

  const sim = add(null, 'קווים סים פלוס', '📶', { style: { bg: '#0ea5e9', color: '#ffffff' } })
  add(sim, 'הערות סים', '📝', {
    tags: ['סים'],
    blocks: [
      b('note', '<ol><li><p>לא לעשות ניוד בין גולן לסלקום והפוך - כי אין עמלה.</p></li><li><p>סים כפול הוט עם אינטרנט עולה 35 ש"ח לחודש לסים המשני.</p></li></ol>', ['סים', 'ניודים']),
    ],
  })
  add(sim, 'ניודים', '🔁', { tags: ['סים'] })
  add(sim, 'חבילות', '📦', { tags: ['סים'] })
  add(sim, 'מחירים', '💰', { tags: ['סים'] })

  const filters = add(null, 'סינונים לפלאפון', '🛡️', { style: { bg: '#22c55e', color: '#ffffff' } })
  add(filters, 'נטסמארט', '🧩', { tags: ['סינון', 'נטסמארט'] })
  add(filters, 'הדרן', '🧩', { tags: ['סינון'] })
  add(filters, 'עסקן', '🧩', { tags: ['סינון'] })

  const tags: Tag[] = [
    { id: 'קודים', name: 'קודים', color: '#6366f1' },
    { id: 'שיאומי', name: 'שיאומי', color: '#f97316' },
    { id: 'imei', name: 'IMEI', color: '#ef4444' },
    { id: 'נטסמארט', name: 'נטסמארט', color: '#22c55e' },
    { id: 'סינון', name: 'סינון', color: '#14b8a6' },
    { id: 'סים', name: 'סים', color: '#0ea5e9' },
    { id: 'אייפון', name: 'אייפון', color: '#64748b' },
    { id: 'סמסונג', name: 'סמסונג', color: '#3b82f6' },
    { id: 'ניודים', name: 'ניודים', color: '#a855f7' },
  ]

  return [
    ...nodes.map((n): ChangeOp => ({ col: 'nodes', id: n.id, action: 'create', after: n as unknown as Record<string, unknown>, before: null })),
    ...tags.map((t): ChangeOp => ({ col: 'tags', id: t.id, action: 'create', after: t as unknown as Record<string, unknown>, before: null })),
  ]
}
