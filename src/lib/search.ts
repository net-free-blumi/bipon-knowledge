/**
 * מנוע חיפוש (רץ כולו בדפדפן). העיקרון: עדיף מעט תוצאות נכונות על הרבה תוצאות "אולי".
 * 1. כל מילות החיפוש חייבות להופיע בתוצאה, ולפחות אחת מהן בתוכן של התוצאה עצמה
 *    (שם הכרטיסייה והקטגוריה שמעליה רק משלימים, כדי ש"imei שיאומי" ימצא קוד IMEI שנמצא תחת שיאומי).
 * 2. עברית: ניקוד, גרשיים, אותיות סופיות, אותיות שימוש ("בשיאומי") ויחיד/רבים ("קוד"/"קודים").
 *    אין התאמה לאמצע של מילה עברית ("שיר" לא מוצא "מכשיר").
 * 3. תיקון שגיאת כתיב רק למילה שלא קיימת במערכת בכלל.
 * 4. מילים נרדפות (הגדרות עיצוב) רק כשהוקלד הביטוי השלם, ובדירוג נמוך יותר.
 * 5. קודים (*#06#) ומספרים (גם עם מקפים) מושווים כמו שהם.
 */
import { isImageRef } from './images'
import type { KNode, BlockType } from './types'
import { htmlToText } from './util'
import { pathTo, type NodeMap, isVisible } from './tree'

export interface SearchHit {
  id: string // nodeId או nodeId:blockId
  nodeId: string
  blockId?: string
  kind: 'card' | BlockType
  title: string
  /** השורות המתאימות מתוך הפריט */
  text: string
  tags: string[]
  path: string
  rootId: string
  score: number
  /** מה להדגיש: מילים מנורמלות מתוך התוכן, וקודים/מספרים כמו שהוקלדו */
  terms: string[]
}

export interface SearchResult {
  hits: SearchHit[]
  /** all = כל המילים נמצאו; similar = תוקנה שגיאת כתיב; partial = נמצאו רק חלק מהמילים */
  match: 'all' | 'similar' | 'partial'
}

interface Segment { raw: string; words: string[]; joined: string; literal: string; digits: string }

interface Doc extends Omit<SearchHit, 'score' | 'terms' | 'text'> {
  /** התוכן של התוצאה עצמה: שם הכרטיסייה, או השורות של הפריט */
  segments: Segment[]
  words: Set<string>
  tagWords: Set<string>
  /** הקשר: שמות הכרטיסיות שמעל ותגיות הכרטיסייה */
  context: Set<string>
  /** רק בכרטיסייה: כל המילים של הפריטים שבתוכה */
  body: Set<string>
}

/* ---------- נרמול עברית ---------- */

const MARKS = /[\u0591-\u05BD\u05BF-\u05C7'"׳״’”“]/g
const FINALS: Record<string, string> = { ם: 'מ', ן: 'נ', ץ: 'צ', ף: 'פ', ך: 'כ' }
/** מילה בעברית (כולל ניקוד וגרשיים בתוכה), או רצף אותיות/ספרות בשפה אחרת */
const WORD = /[\u05D0-\u05EA][\u0591-\u05BD\u05BF-\u05C7\u05D0-\u05EA'"׳״’”]*|(?:[^\P{L}\u05D0-\u05EA]|\p{N})+/gu
const HEB = /^[\u05D0-\u05EA]/

const normWord = (w: string) => w.toLowerCase().replace(MARKS, '').replace(/[םןץףך]/g, (c) => FINALS[c])
const wordsOf = (text: string) => (text.match(WORD) ?? []).map(normWord).filter(Boolean)
const literalOf = (text: string) => text.toLowerCase().replace(/[\s\u2066\u2069]+/g, '')
const digitsOf = (text: string) => text.replace(/(\d)[\s\-–.()/]+(?=\d)/g, '$1')
const normSet = (words: string) => new Set(wordsOf(words))

const PREFIXES = 'והבלמשכ'
/** צירופי שתי אותיות שימוש אמיתיים (שב, וה, כש, מה…) */
const DOUBLE = /^(?:ו[הבלמשכ]|ש[הבלמכ]|כש|מה|לכ|מש)/
/** מילים נפוצות שהאות הראשונה שלהן היא חלק מהמילה ולא אות שימוש */
const NO_STRIP = normSet('מספר מספרים מכשיר מכשירים מחיר מחירים מחשב מחשבים מסך מסכים מפתח מפתחות מדריך מדריכים משלוח משלוחים משווק מנהל מנהלים מערכת מכירה מכירות מבצע מבצעים מטען מטענים מצב מצלמה מייל מלאי שלום שירות שירותים שעות שחזור שינוי שולחן שליטה לקוח לקוחות בדיקה בדיקות בקשה בקשות בנק בעיה בעיות בעלות כניסה כתובת כתובות כספת כרטיס כרטיסים כשר כשרה כבל כבלים כללי הגדרה הגדרות הודעה הודעות הפעלה התקנה התקנות הסרה הסתרה הזמנה הזמנות הערה הערות הנחה הדרן ווטסאפ וויפי')

/** מילים שהסיומת שלהן היא חלק מהמילה ("שירות" הוא לא רבים של "שיר") */
const NO_STEM = normSet('שירות אחריות אחרי אחרת חנות כספת בעלות איכות זכות כמות מחברת תקשורת עמלה מנוי חשבונית')

/** המילה עצמה, ובלי אותיות השימוש שבתחילתה */
function bases(w: string): string[] {
  if (!HEB.test(w) || NO_STRIP.has(w)) return [w]
  const out = [w]
  if (w.length >= 4 && PREFIXES.includes(w[0])) out.push(w.slice(1))
  if (w.length >= 6 && DOUBLE.test(w)) out.push(w.slice(2))
  return out
}

/** יחיד/רבים/סמיכות: "קודים", "קודי" ו"קוד" הם אותו בסיס */
function stem(w: string): string {
  if (!HEB.test(w) || NO_STEM.has(w)) return w
  const m = /^(.{3,}?)(?:יות|ימ|ות|ה|ת|י)$/.exec(w)
  return m ? m[1] : w
}

/** מרחק עריכה (כולל החלפת שתי אותיות סמוכות), עד max */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev2: number[] = []
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1]
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (same ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1)
    }
    prev2 = prev
    prev = cur
  }
  return prev[b.length]
}

/* ---------- בניית המסמכים ---------- */

/** טקסט עשיר לשורות: פסקה, פריט ברשימה או שורה בטבלה */
const htmlLines = (html: string) => htmlToText((html ?? '').replace(/<\/(?:p|li|h\d|tr|div)>|<br\s*\/?>/gi, '\uE000$&')).split('\uE000')

/** כתובת אתר בלי החלקים שמופיעים בכל קישור */
const urlText = (url?: string) => {
  const short = (url ?? '').replace(/^[a-z]+:\/\/(www\.)?/i, '').replace(/[?#].*$/, '')
  return short.startsWith('data:') || isImageRef(url) ? '' : short
}

const segment = (raw: string): Segment => {
  const words = wordsOf(raw)
  return { raw, words, joined: ` ${words.join(' ')} `, literal: literalOf(raw), digits: digitsOf(raw) }
}

/** קוד או מספר בתוך משפט בעברית: בידוד כיוון, אחרת הכוכביות והסולמיות מוצגות בסדר הפוך */
const ltr = (code: string) => (code && !/[\u05D0-\u05EA]/.test(code) ? `\u2066${code}\u2069` : code)

function blockLines(bl: KNode['blocks'][number]): string[] {
  const lines = [bl.title ?? '']
  if (bl.type === 'codes' || bl.type === 'phones') {
    lines.push(bl.content, ...(bl.items ?? []).map((i) => [i.title, ltr(i.code), i.note].filter(Boolean).join(' · ')))
  } else if (bl.type === 'guide') {
    for (const s of bl.steps ?? []) lines.push(s.title, ...htmlLines(s.text), ...s.images.map((i) => i.caption ?? ''))
  } else if (['code', 'copy', 'heading', 'select', 'link', 'image', 'video'].includes(bl.type)) {
    lines.push(bl.content)
    if (bl.type !== 'image' && bl.type !== 'video') lines.push(urlText(bl.url))
  } else lines.push(...htmlLines(bl.content))
  lines.push(...(bl.rows ?? []).map((r) => [r.label, ltr(r.value)].filter(Boolean).join(': ')))
  return lines.map((l) => (l ?? '').trim()).filter(Boolean)
}

function buildDocs(map: NodeMap): Doc[] {
  const docs: Doc[] = []
  for (const n of map.values()) {
    if (!isVisible(map, n)) continue
    const path = pathTo(map, n.id)
    const parents = path.slice(0, -1).map((p) => p.title)
    const base = { nodeId: n.id, title: n.title, rootId: path[0]?.id ?? n.id, path: parents.join(' › ') }
    const title = segment(n.title)
    const nodeTags = normSet(n.tags.join(' '))
    const card: Doc = {
      ...base, id: n.id, kind: 'card', tags: n.tags, segments: [title], words: new Set(title.words), tagWords: nodeTags,
      context: normSet(parents.join(' ')), body: new Set(),
    }
    docs.push(card)
    for (const bl of n.blocks || []) {
      const segments = blockLines(bl).map(segment)
      const words = new Set(segments.flatMap((s) => s.words))
      words.forEach((w) => card.body.add(w))
      docs.push({
        ...base, id: `${n.id}:${bl.id}`, blockId: bl.id, kind: bl.type, tags: [...new Set([...bl.tags, ...n.tags])], segments, words,
        // תגית שכבר יש לכרטיסייה לא הופכת כל פריט שבתוכה לתוצאה נפרדת
        tagWords: new Set([...normSet(bl.tags.join(' '))].filter((t) => !nodeTags.has(t))),
        context: new Set([...title.words, ...nodeTags, ...card.context]), body: new Set(),
      })
    }
  }
  return docs
}

/* ---------- השאילתה ---------- */

/** מילה אחת בשאילתה: אילו מילים מהמערכת מתאימות לה וכמה (0-1), או קוד/מספר שמחפשים כמו שהוא */
interface Matcher { words: Map<string, number>; literal?: string; digits?: string }
/** חלק בשאילתה: אחת החלופות צריכה להתקיים (מה שהוקלד, או מילה נרדפת), וכל המילים שבחלופה */
type Slot = { all: Matcher[]; weight: number }[]

const STOP = normSet('של את על עם איך מה זה זו איפה אני לי או גם כל אל אם יש כמה צריך רוצה אפשר עושים the a an of to in for and is how http https www com co il')

const isStrong = (level: number) => level >= 0.8

export class SearchEngine {
  private docs: Doc[] = []
  private vocab: { word: string; bases: string[]; stems: string[] }[] = []
  private synonyms: string[][] = []

  rebuild(map: NodeMap, synonyms: string[][]) {
    this.docs = buildDocs(map)
    const all = new Set<string>()
    for (const d of this.docs) for (const set of [d.words, d.tagWords, d.context]) set.forEach((w) => all.add(w))
    this.vocab = [...all].map((word) => { const b = bases(word); return { word, bases: b, stems: b.map(stem) } })
    this.synonyms = synonyms.map((g) => g.map((s) => s.toLowerCase().trim()).filter(Boolean)).filter((g) => g.length > 1)
  }

  /** @param raw המילה כמו שהוקלדה, @param loose האם להתאים גם תחילת מילה */
  private matchWord(raw: string, loose = true): Matcher {
    const q = normWord(raw)
    const heb = HEB.test(q)
    const num = /^\d+$/.test(q)
    const words = new Map<string, number>()
    const weak = new Map<string, number>()
    const qBases = bases(q)
    const qStem = stem(q)
    const closed = /[םןץףך]$/.test(raw)
    for (const v of this.vocab) {
      if (v.word === q) words.set(v.word, 1)
      else if (v.bases.includes(q)) words.set(v.word, 0.95)
      else if (heb && q.length >= 3 && v.stems.includes(qStem)) words.set(v.word, 0.85)
      else if (heb && qBases.slice(1).some((b) => b.length >= 4 && (v.bases.includes(b) || v.stems.includes(stem(b))))) words.set(v.word, 0.8)
      else if (!loose) continue
      // אות סופית = המילה הוקלדה עד הסוף, ולכן "סים" לא מתאים ל"סימון"
      else if (!closed && q.length >= (num ? 2 : 1) && v.bases.some((b) => b.startsWith(q))) weak.set(v.word, 0.6)
      else if (!heb && q.length >= 3 && v.word.includes(q)) weak.set(v.word, 0.4)
    }
    // "בקוד" -> "קוד": קיצור למילה בת 3 אותיות רק אם המילה שהוקלדה לא קיימת
    if (!words.size && !weak.size) {
      const short = qBases.find((b, i) => i > 0 && b.length === 3)
      if (short) for (const v of this.vocab) if (v.bases.includes(short) || v.stems.includes(short)) words.set(v.word, 0.8)
    }
    // מילה קצרה או מספר שקיימים בדיוק ("קו", "202") לא גוררים את כל מה שמתחיל בהם ("קודים", "2025")
    const exactOnly = words.size > 0 && ((heb && q.length <= 3) || (num && !q.startsWith('0')))
    if (!exactOnly) weak.forEach((l, w) => words.set(w, l))
    return { words, digits: num && q.length >= 4 ? q : undefined }
  }

  private matchSimilar(raw: string): Matcher {
    const q = normWord(raw)
    const words = new Map<string, number>()
    if (q.length < 4 || /\d/.test(q)) return { words }
    const max = q.length >= 8 ? 2 : 1
    let best = max
    const found: [string, number][] = []
    for (const v of this.vocab) {
      if (v.word.length < 3 || /\d/.test(v.word)) continue
      const d = Math.min(...v.bases.map((b) => distance(q, b, max)))
      if (d <= best) { best = d; found.push([v.word, d]) }
    }
    for (const [w, d] of found) if (d === best) words.set(w, 0.5)
    return { words }
  }

  private exists(m: Matcher) {
    return m.words.size > 0 || this.docs.some((d) => d.segments.some((s) => segmentHas(s, m)))
  }

  /** פירוק מה שהוקלד לחלקים, כולל מילים נרדפות ותיקון כתיב */
  private parse(query: string): { slots: Slot[]; similar: boolean } {
    let similar = false
    const tokens: { raw: string; literal?: boolean }[] = []
    // מספר טלפון שהוקלד עם רווחים או מקפים הוא מספר אחד
    const joined = /^[\d\s\-–.()/]+$/.test(query) ? digitsOf(query) : query
    for (const part of joined.split(/\s+/)) {
      if (/[*#+_]/.test(part) && !/^#\p{L}/u.test(part)) tokens.push({ raw: part, literal: true })
      else for (const w of part.match(WORD) ?? []) tokens.push({ raw: w.replace(/['"׳״’”]+$/, '') })
    }
    const useful = tokens.filter((t) => t.literal || (!STOP.has(normWord(t.raw)) && !(HEB.test(t.raw) && normWord(t.raw).length === 1)))
    const list = useful.length ? useful : tokens

    const slots: Slot[] = []
    for (let i = 0; i < list.length;) {
      const syn = this.synonymAt(list.map((t) => t.raw), i)
      const size = syn?.size ?? 1
      const typed = list.slice(i, i + size).map((t): Matcher => {
        if (t.literal) {
          const m: Matcher = { words: new Map(), literal: literalOf(t.raw) }
          if (this.exists(m)) return m
          // קוד שהכוכביות שלו נכתבו אחרת: מחפשים לפי המספר שבו
          const digits = t.raw.match(/\d{2,}/g)?.sort((a, b) => b.length - a.length)[0]
          return digits ? this.matchWord(digits, false) : m
        }
        const m = this.matchWord(t.raw)
        if (syn || this.exists(m)) return m
        const s = this.matchSimilar(t.raw)
        if (s.words.size) similar = true
        return s
      })
      const slot: Slot = [{ all: typed, weight: 1 }]
      for (const phrase of syn?.others ?? []) {
        slot.push({
          all: /[*#+_]/.test(phrase) ? [{ words: new Map(), literal: literalOf(phrase) }] : (phrase.match(WORD) ?? []).map((w) => this.matchWord(w, false)),
          weight: 0.5,
        })
      }
      slots.push(slot)
      i += size
    }
    return { slots, similar }
  }

  /** האם במקום i מתחיל ביטוי שלם ממילון המילים הנרדפות (הארוך ביותר) */
  private synonymAt(words: string[], i: number): { size: number; others: string[] } | null {
    let best: { size: number; others: string[] } | null = null
    const same = (a: string, b: string) => {
      const x = normWord(a), y = normWord(b)
      return x === y || (HEB.test(x) && (bases(x).includes(y) || stem(x) === stem(y)))
    }
    for (const group of this.synonyms) {
      for (const phrase of group) {
        const literal = /[*#+_]/.test(phrase)
        const parts = literal ? [phrase] : phrase.match(WORD) ?? []
        if (!parts.length || parts.length <= (best?.size ?? 0) || i + parts.length > words.length) continue
        if (parts.every((p, k) => (literal ? literalOf(p) === literalOf(words[i + k]) : same(words[i + k], p)))) {
          best = { size: parts.length, others: group.filter((g) => g !== phrase) }
        }
      }
    }
    return best
  }

  search(q: string, opts: { tags?: string[]; rootId?: string; kind?: string } = {}, max = 60): SearchResult {
    const query = q.trim()
    const filtered = !!(opts.tags?.length || opts.rootId || opts.kind)
    const docs = this.docs.filter((d) =>
      (!opts.tags?.length || opts.tags.every((t) => d.tags.includes(t))) &&
      (!opts.rootId || d.rootId === opts.rootId) &&
      (!opts.kind || d.kind === opts.kind))
    if (!query) return { match: 'all', hits: filtered ? docs.slice(0, max).map((d) => toHit(d, 1, new Set())) : [] }

    const { slots, similar } = this.parse(query)
    if (!slots.length) return { match: 'all', hits: [] }
    const phrase = ` ${wordsOf(query).join(' ')} `
    const run = (need: number, body: boolean) => docs.flatMap((d) => scoreDoc(d, slots, phrase, need, body) ?? [])

    let hits = run(slots.length, false)
    // המילים מפוזרות בין כמה פריטים של אותה כרטיסייה
    if (!hits.length) hits = run(slots.length, true)
    let match: SearchResult['match'] = similar ? 'similar' : 'all'
    // שאלה ארוכה: מספיק שרוב המילים נמצאו. לא בשתי מילים, כי אז התוצאות כבר לא קשורות
    for (let need = slots.length - 1; !hits.length && need > slots.length / 2; need--) {
      hits = run(need, false)
      if (hits.length) match = 'partial'
    }
    return { match, hits: groupByCard(hits).slice(0, max) }
  }
}

function segmentHas(s: Segment, m: Matcher): boolean {
  return (!!m.literal && s.literal.includes(m.literal)) || (!!m.digits && s.digits.includes(m.digits))
}

const TITLE = 10, TEXT = 5, TAG = 3, CONTEXT = 1

function scoreDoc(d: Doc, slots: Slot[], phrase: string, need: number, useBody: boolean): SearchHit | null {
  const terms = new Set<string>()
  let score = 0, found = 0, own = false
  const best = (set: Set<string>, m: Matcher) => {
    let top = 0
    m.words.forEach((level, w) => { if (level > top && set.has(w)) top = level })
    return top
  }
  for (const slot of slots) {
    let slotScore = 0, slotOwn = false
    for (const alt of slot) {
      if (!alt.all.length) continue
      let sum = 0, altOwn = false
      for (const m of alt.all) {
        const direct = d.segments.some((s) => segmentHas(s, m)) ? 1 : best(d.words, m)
        const tag = best(d.tagWords, m)
        const options = [
          direct * (d.kind === 'card' ? TITLE : TEXT),
          tag * TAG,
          best(d.context, m) * CONTEXT,
          useBody ? best(d.body, m) * TEXT : 0,
        ]
        const s = Math.max(...options)
        if (!s) { sum = 0; break }
        sum += s
        // תגית מספיקה רק בהתאמה מלאה, לא באמצע הקלדה
        if (direct || isStrong(tag) || (useBody && options[3])) altOwn = true
      }
      if (!sum) continue
      const s = (sum / alt.all.length) * alt.weight
      slotOwn ||= altOwn
      slotScore = Math.max(slotScore, s)
      for (const m of alt.all) {
        m.words.forEach((_, w) => terms.add(w))
        if (m.literal) terms.add(m.literal)
        if (m.digits) terms.add(m.digits)
      }
    }
    if (slotScore) { found++; score += slotScore; own ||= slotOwn }
  }
  if (found < need || !own) return null
  if (d.segments.some((s) => s.joined === phrase)) score += TITLE
  else if (slots.length > 1 && d.segments.some((s) => s.joined.includes(phrase))) score += TEXT
  return toHit(d, score, terms)
}

function toHit(d: Doc, score: number, terms: Set<string>): SearchHit {
  const { id, nodeId, blockId, kind, title, tags, path, rootId } = d
  return { id, nodeId, blockId, kind, title, tags, path, rootId, score, terms: [...terms], text: kind === 'card' ? '' : bestLines(d.segments, terms) }
}

/** השורות שבהן נמצאו הכי הרבה מילים; בלי התאמה – תחילת הפריט */
function bestLines(segments: Segment[], terms: Set<string>): string {
  const counts = segments.map((s) => {
    const words = new Set(s.words)
    let n = 0
    terms.forEach((t) => { if (words.has(t) || (/[*#+_]/.test(t) ? s.literal.includes(t) : /^\d{4,}$/.test(t) && s.digits.includes(t))) n++ })
    return n
  })
  const top = Math.max(0, ...counts)
  const lines = segments.filter((_, i) => counts[i] === top).slice(0, 3).map((s) => s.raw)
  return lines.map((l) => clip(l, terms)).join('\n')
}

function clip(text: string, terms: Set<string>, len = 140): string {
  if (text.length <= len) return text
  const first = markText(text, [...terms])
  const pos = first[0]?.hit ? 0 : first.length > 1 ? first[0].text.length : 0
  let start = Math.max(0, pos - 40)
  // לא חותכים באמצע מילה
  if (start) start = text.indexOf(' ', start) + 1 || start
  if (start > pos) start = pos
  const s = text.slice(start, start + len)
  return (start > 0 ? '…' : '') + s + (start + len < text.length ? '…' : '')
}

/** תוצאות של אותה כרטיסייה מוצגות יחד, לפי הדירוג של הטובה שבהן */
function groupByCard(hits: SearchHit[]): SearchHit[] {
  const groups = new Map<string, SearchHit[]>()
  for (const h of hits) groups.set(h.nodeId, [...(groups.get(h.nodeId) ?? []), h])
  const top = (g: SearchHit[]) => Math.max(...g.map((h) => h.score))
  return [...groups.values()]
    .sort((a, b) => top(b) - top(a))
    .flatMap((g) => g.sort((a, b) => Number(b.kind === 'card') - Number(a.kind === 'card') || b.score - a.score))
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** חלוקת טקסט לקטעים מודגשים ורגילים לפי terms של התוצאה */
export function markText(text: string, terms: string[]): { text: string; hit: boolean }[] {
  const set = new Set(terms)
  const ranges: [number, number][] = []
  for (const m of text.matchAll(WORD)) if (set.has(normWord(m[0]))) ranges.push([m.index, m.index + m[0].length])
  for (const t of terms) {
    const sep = /[*#+_]/.test(t) ? '\\s*' : /^\d{4,}$/.test(t) ? '[\\s\\-–.()/]*' : null
    if (sep === null) continue
    for (const m of text.matchAll(new RegExp([...t].map(escapeRe).join(sep), 'gi'))) ranges.push([m.index, m.index + m[0].length])
  }
  ranges.sort((a, b) => a[0] - b[0])
  const out: { text: string; hit: boolean }[] = []
  let at = 0
  for (const [from, to] of ranges) {
    if (to <= at) continue
    const start = Math.max(from, at)
    if (start > at) out.push({ text: text.slice(at, start), hit: false })
    out.push({ text: text.slice(start, to), hit: true })
    at = to
  }
  if (at < text.length) out.push({ text: text.slice(at), hit: false })
  return out
}
