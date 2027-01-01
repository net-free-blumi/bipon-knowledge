/** תוכן הדוגמה של ההדגמה לבודקי גוגל פליי, כמסמכים של המסד (lib/fs.ts) */
import { demoActor } from './demo'
import type { AppUser, Block, KNode, Proposal, Tag } from './types'

let n = 0
const block = (type: Block['type'], content: string, extra: Partial<Block> = {}): Block =>
  ({ id: `demo-b${++n}`, type, content, tags: [], onClick: type === 'code' || type === 'copy' ? 'copy' : type === 'link' ? 'open' : 'none', ...extra })
const node = (id: string, parentId: string | null, title: string, icon: string, extra: Partial<KNode> = {}): KNode =>
  ({ id: `demo-${id}`, parentId: parentId && `demo-${parentId}`, title, icon, order: ++n * 1000, tags: [], blocks: [], style: {}, pinned: false, deleted: false, rev: 1, createdAt: 0, createdBy: demoActor.email, updatedAt: Date.now(), updatedBy: demoActor.email, ...extra })

const nodes: KNode[] = [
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
const tags: Tag[] = [{ id: 'מדריכים', name: 'מדריכים', color: '#6366f1' }, { id: 'קודים', name: 'קודים', color: '#f97316' }]

const worker: AppUser = { email: 'worker@example.com', name: 'עובד לדוגמה', photo: '', status: 'active', role: 'editor', addedAt: Date.now() }

export function demoSeed(): [string, Record<string, unknown>][] {
  const now = Date.now()
  const battery = nodes.find((x) => x.id === 'demo-battery')!
  const secret = node('admin', null, 'אזור מנהלים (דוגמה)', '🔒', { private: true, blocks: [block('text', '<p>תוכן שרק מנהלים רואים.</p>')] })
  const proposal: Omit<Proposal, 'id'> = {
    summary: 'עדכון הכותרת של "החלפת סוללה"', kind: 'edit', status: 'pending', createdAt: now, authorSeen: true,
    authorUid: 'demo-worker', authorEmail: worker.email, authorName: worker.name, authorPhoto: '',
    ops: [{ col: 'nodes', id: battery.id, action: 'update', baseRev: 1, before: { ...battery }, after: { ...battery, title: 'החלפת סוללה ובדיקה' } }],
  }
  const users: AppUser[] = [{ email: demoActor.email, name: demoActor.name, photo: '', status: 'active', role: 'admin', addedAt: now }, worker]
  return Object.entries({
    ...Object.fromEntries(nodes.map((x) => [`nodes/${x.id}`, x])),
    ...Object.fromEntries(tags.map((x) => [`tags/${x.id}`, x])),
    ...Object.fromEntries(users.map((x) => [`users/${x.email}`, x])),
    [`privateNodes/${secret.id}`]: secret,
    'proposals/demo-p1': proposal,
    'settings/people': { names: Object.fromEntries(users.map((x) => [x.email, x.name])) },
  }) as unknown as [string, Record<string, unknown>][]
}
