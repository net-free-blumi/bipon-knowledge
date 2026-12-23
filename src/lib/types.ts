/** סוגי הנתונים של המערכת. כל ישות נשמרת כמסמך נפרד ב-Firestore. */

export type BlockType =
  | 'text' // טקסט עשיר רגיל
  | 'copy' // טקסט שמועתק בלחיצה
  | 'code' // קוד להעתקה
  | 'select' // טקסט לבחירה ידנית
  | 'link'
  | 'image'
  | 'video'
  | 'table'
  | 'note' // הערה מודגשת
  | 'heading'
  | 'info' // בלוק מידע
  | 'codes' // רשימת קודים: כותרת + קוד להעתקה + הסבר לכל שורה
  | 'phones' // רשימת טלפונים: שם + מספר להעתקה
  | 'guide' // מדריך: שלבים עם כותרת, טקסט ותמונות

export type Align = 'right' | 'center' | 'left'

export interface CodeItem {
  id: string
  title: string
  code: string
  note: string
}

export type ClickAction = 'copy' | 'open' | 'none'

export interface ExtraRow {
  id: string
  label?: string
  value: string
  /** true = עם כפתור העתקה, false = רק תצוגה */
  copy: boolean
}

export interface GuideImage {
  id: string
  /** הפניה לתמונה שהועלתה (/kbimg/…) או כתובת רגילה */
  url: string
  caption?: string
}

export interface GuideStep {
  id: string
  title: string
  /** HTML */
  text: string
  images: GuideImage[]
  /** מיקום התמונות ביחס לטקסט (ברירת מחדל: מתחת) */
  imgPos?: 'top' | 'bottom' | 'right' | 'left'
  imgSize?: 's' | 'm' | 'l' | 'full'
  imgAlign?: Align
  align?: Align
}

export interface Block {
  id: string
  type: BlockType
  /** HTML לבלוקים עשירים, טקסט רגיל לקוד/העתקה/כותרת */
  content: string
  /** כתובת לקישור/תמונה/סרטון */
  url?: string
  /** מה קורה בלחיצה על הבלוק */
  onClick: ClickAction
  tags: string[]
  /** פרטי כניסה לאתר (לבלוק קישור, לא חובה) */
  username?: string
  password?: string
  /** כותרת קטנה לפריט (לא חובה) */
  title?: string
  /** שורות נוספות מתחת לתוכן – כל שורה: תווית, ערך, והאם יש כפתור העתקה */
  rows?: ExtraRow[]
  /** שורות לבלוק מסוג רשימת קודים */
  items?: CodeItem[]
  /** שלבים לבלוק מסוג מדריך */
  steps?: GuideStep[]
  /** false = מדריך בלי מספור שלבים */
  numbered?: boolean
  /** מוצגת רק הכותרת, והתוכן נפתח בלחיצה */
  collapsed?: boolean
  /** עיצוב עצמאי לבלוק (אופציונלי) */
  style?: { bg?: string; color?: string; align?: Align; dir?: 'rtl' | 'ltr' | 'auto'; border?: string; borderWidth?: number; radius?: number; /** רוחב בגריד */ span?: 1 | 2 | 'full'; /** גודל התוכן, 1 = רגיל */ zoom?: number; shadow?: 'md' | 'lg' | 'none' }
  /** כפתור "העתקה" גלוי בתחתית הפריט (מעתיק רק את התוכן). ברירת מחדל: מופעל בפריטים להעתקה */
  showCopy?: boolean
  /** שמות מותאמים לשדות הקבועים (למשל "כתובת" → "אתר") */
  labels?: { url?: string; username?: string; password?: string }
}

export interface CardStyle {
  bg?: string
  color?: string
  border?: string
  /** רוחב בעמודות בגריד */
  colSpan?: number
  /** גובה בשורות */
  rowSpan?: number
  radius?: number
  shadow?: 'none' | 'sm' | 'md' | 'lg'
  align?: Align
  titleSize?: number
  padding?: number
  /** מספר עמודות לתתי הכרטיסיות בתוך הכרטיסייה (0 = לפי הגדרה כללית) */
  childColumns?: number
  /** להציג את התוכן (הפריטים) ישירות על הכרטיס בדף, בלי להיכנס */
  showContent?: boolean
  /** פריסת הפריטים בתוך הכרטיסייה: ריבועים (ברירת מחדל) או רשימה לרוחב מלא */
  blockLayout?: 'grid' | 'list'
  /** תמונת רקע לכרטיס (data URL מוקטן) */
  bgImage?: string
}

/** כרטיסייה = קטגוריה = פריט תוכן. כל כרטיסייה יכולה להכיל בלוקים וגם תתי-כרטיסיות. */
export interface KNode {
  id: string
  parentId: string | null
  title: string
  icon: string
  /** תמונה כאייקון (data URL מוקטן, נשמר בתוך המסמך – בלי שירות אחסון בתשלום) */
  iconImage?: string
  order: number
  tags: string[]
  blocks: Block[]
  style: CardStyle
  pinned: boolean
  deleted: boolean
  /** כרטיסייה באזור הנעול – רק מנהלים רואים אותה ואת כל מה שבתוכה */
  private?: boolean
  deleteBatch?: string | null
  /** מונה גרסה – עולה בכל שינוי. משמש לזיהוי התנגשויות באישור הצעות */
  rev: number
  createdAt: number
  createdBy: string
  updatedAt: number
  updatedBy: string
}

export interface Tag {
  id: string // שם התגית בתווים קטנים
  name: string
  color: string
}

export interface ThemeSettings {
  primary: string
  background: string
  backgroundDark: string
  cardBg: string
  cardBgDark: string
  fontFamily: string
  baseFontSize: number
  radius: number
  gap: number
  shadow: 'none' | 'sm' | 'md' | 'lg'
  colsMobile: number
  colsTablet: number
  colsDesktop: number
  colsWide: number
  cardMinHeight: number
  /** תמונת רקע לכל האתר (לא חובה) */
  bgImage?: string
  /** הכהיית תמונת הרקע 0-90 (%) */
  bgDim?: number
  /** טשטוש תמונת הרקע (px) */
  bgBlur?: number
  /** איך התמונה ממלאת את המסך */
  bgFit?: 'cover' | 'contain' | 'repeat' | 'stretch'
  /** מיקום התמונה */
  bgPos?: 'center' | 'top' | 'bottom' | 'left' | 'right'
  /** שקיפות הכרטיסיות מעל התמונה 40-100 (%) */
  cardOpacity?: number
  /** מילים נרדפות לחיפוש חכם: כל שורה היא קבוצה */
  synonyms: string[][]
}

export type ChangeAction = 'create' | 'update' | 'delete' | 'restore'
/** privateNodes = אזור נעול שרק מנהלים רואים (נאכף בחוקי האבטחה) */
/** images = תמונות שהועלו. לא אוסף אמיתי: נכתבות דרך lib/images.ts */
export type Collection = 'nodes' | 'privateNodes' | 'tags' | 'settings' | 'images'
export const isNodeCol = (c: Collection) => c === 'nodes' || c === 'privateNodes'

export interface ChangeOp {
  col: Collection
  id: string
  action: ChangeAction
  /** המצב החדש המלא (create/update/restore) */
  after?: Record<string, unknown> | null
  /** המצב הקודם (לצורך השוואה ושחזור) */
  before?: Record<string, unknown> | null
  /** גרסת הבסיס שעליה נעשה השינוי */
  baseRev?: number
}

export type ProposalStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'

export interface Proposal {
  id: string
  summary: string
  kind: string
  ops: ChangeOp[]
  status: ProposalStatus
  authorUid: string
  authorEmail: string
  authorName: string
  authorPhoto: string
  createdAt: number
  reviewedAt?: number
  reviewerNote?: string
  authorSeen?: boolean
}

export interface AuditLog {
  id: string
  at: number
  actorUid: string
  actorEmail: string
  actorName: string
  action: string
  col: Collection
  itemId: string
  itemTitle: string
  rootId: string | null
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  proposalId?: string
  proposedBy?: string
  proposedByEmail?: string
}

export interface AppUser {
  email: string
  name: string
  photo: string
  status: 'active' | 'blocked'
  /** admin = עורך ישירות ורואה אזור נעול; editor = שינויים באישור; viewer = צפייה בלבד */
  role: 'admin' | 'editor' | 'viewer'
  addedAt: number
  lastSeen?: number
  uid?: string
}

export interface UserPrefs {
  favorites: string[]
  dark: boolean | null
  columns: number
  compact: boolean
  /** אנימציות באתר. ריק = לפי הגדרת המכשיר */
  motion?: boolean | null
}

export interface Comment {
  id: string
  nodeId: string
  text: string
  authorUid: string
  authorName: string
  authorPhoto: string
  at: number
}

export interface PresenceInfo {
  uid: string
  name: string
  photo: string
  email: string
  online: boolean
  lastActive: number
  where?: string
  editing?: string | null
}

export interface LockInfo {
  uid: string
  name: string
  email: string
  expiresAt: number
}
