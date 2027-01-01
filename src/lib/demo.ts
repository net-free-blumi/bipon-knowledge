/**
 * מצב הדגמה לבודקי גוגל פליי (רק באפליקציה): תוכן לדוגמה שנמצא בקוד, בלי חשבון ובלי שום גישה לשרת.
 * הבודקים צריכים להיכנס בלי אישור מנהל, ואסור שיראו את התוכן האמיתי. לכן אין כאן סיסמה: אין על מה להגן.
 */
import type { Actor } from './data'
import type { Block, Comment, KNode, Tag } from './types'

const KEY = 'kb-demo'
export const isDemo = localStorage.getItem(KEY) === '1'
export function setDemo(on: boolean) {
  if (on) localStorage.setItem(KEY, '1')
  else localStorage.removeItem(KEY)
  location.assign('/')
}

export const demoActor: Actor = { uid: 'demo', email: 'demo@example.com', name: 'Google Play review', photo: '', isAdmin: false }

let n = 0
const block = (type: Block['type'], content: string, extra: Partial<Block> = {}): Block =>
  ({ id: `demo-b${++n}`, type, content, tags: [], onClick: type === 'code' || type === 'copy' ? 'copy' : type === 'link' ? 'open' : 'none', ...extra })
const node = (id: string, parentId: string | null, title: string, icon: string, extra: Partial<KNode> = {}): KNode =>
  ({ id: `demo-${id}`, parentId: parentId && `demo-${parentId}`, title, icon, order: ++n * 1000, tags: [], blocks: [], style: {}, pinned: false, deleted: false, rev: 1, createdAt: 0, createdBy: demoActor.email, updatedAt: Date.now(), updatedBy: demoActor.email, ...extra })

export const demoNodes: KNode[] = [
  node('repairs', null, 'תיקוני מכשירים', '🔧', { style: { bg: '#4f46e5', color: '#ffffff', colSpan: 2 } }),
  node('screen', 'repairs', 'החלפת מסך', '📱', {
    tags: ['מדריכים'],
    blocks: [
      block('note', '<p>לפני שמתחילים: לכבות את המכשיר ולנתק מהמטען.</p>'),
      block('guide', '', { title: 'סדר העבודה', numbered: true, steps: [
        { id: 'demo-s1', title: 'בדיקה', text: '<p>לבדוק מגע, מצלמה ורמקול, ולרשום מה עובד.</p>', images: [] },
        { id: 'demo-s2', title: 'פתיחה', text: '<p>לחמם את השוליים ולפתוח בעדינות.</p>', images: [] },
        { id: 'demo-s3', title: 'סיום', text: '<p>לחבר את המסך החדש ולבדוק שוב לפני הסגירה.</p>', images: [] },
      ] }),
    ],
  }),
  node('battery', 'repairs', 'החלפת סוללה', '🔋', { tags: ['מדריכים'], blocks: [block('text', '<p>אחרי החלפת סוללה מומלץ להטעין עד 100% ולהפעיל מחדש.</p>')] }),
  node('codes', null, 'קודים שימושיים', '🔢', {
    style: { bg: '#f97316', color: '#ffffff' }, tags: ['קודים'],
    blocks: [block('code', '*#06#', { title: 'הצגת מספר IMEI' }), block('copy', 'שלום, המכשיר שלך מוכן לאיסוף.', { title: 'הודעה ללקוח' })],
  }),
  node('links', null, 'קישורים', '🔗', { style: { bg: '#0ea5e9', color: '#ffffff' }, blocks: [block('link', 'העזרה של אנדרואיד', { url: 'https://support.google.com/android' })] }),
  node('work', null, 'נהלי עבודה', '📋', {
    style: { bg: '#22c55e', color: '#ffffff' },
    blocks: [block('text', '<ol><li><p>פותחים כרטיס לכל מכשיר.</p></li><li><p>מעדכנים את הלקוח לפני כל תיקון.</p></li><li><p>בודקים את המכשיר מול הלקוח במסירה.</p></li></ol>')],
  }),
]
export const demoTags: Tag[] = [{ id: 'מדריכים', name: 'מדריכים', color: '#6366f1' }, { id: 'קודים', name: 'קודים', color: '#f97316' }]

/** תגובות שנכתבות בהדגמה נשארות בזיכרון בלבד */
export const demoComments: Comment[] = []
