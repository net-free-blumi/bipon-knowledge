/**
 * מנוע חיפוש:
 * 1. MiniSearch – אינדקס מלא בדפדפן (מילים, חלקי מילים, שגיאות כתיב, קידומות).
 * 2. נרמול עברית – הסרת ניקוד והסרת אותיות שימוש (ו,ה,ב,ל,מ,ש,כ) כדי ש"בשיאומי" יימצא ב"שיאומי".
 * 3. חיפוש לפי משמעות – הרחבת השאילתה לפי מילון מילים נרדפות שהעובדים מנהלים (הגדרות עיצוב).
 * 4. התאמת תת-מחרוזת – לקודים כמו "*#06#" שאינם מילים.
 * האינדקס נבנה מחדש רק כשהתוכן משתנה. מתאים לאלפי כרטיסיות; להרחבה לעשרות אלפים ראו docs/ARCHITECTURE.md.
 */
import { isImageRef } from './images'
import MiniSearch from 'minisearch'
import type { KNode, BlockType } from './types'
import { htmlToText } from './util'
import { pathTo, type NodeMap, isVisible } from './tree'

export interface SearchDoc {
  id: string // nodeId או nodeId:blockId
  nodeId: string
  blockId?: string
  kind: 'card' | BlockType
  title: string
  text: string
  tags: string
  path: string
  rootId: string
}

export interface SearchHit extends SearchDoc {
  score: number
  terms: string[]
}

const NIQQUD = /[\u0591-\u05C7]/g
const PREFIXES = 'והבלמשכ'

function tokenize(text: string): string[] {
  return text.split(/[\s,.;:!?()[\]{}"'׳״\-–—/\\|]+/u).filter(Boolean)
}

function processTerm(term: string): string | string[] | null {
  const t = term.toLowerCase().replace(NIQQUD, '')
  if (!t) return null
  const out = [t]
  if (/^[\u05d0-\u05ea]/.test(t) && t.length > 3 && PREFIXES.includes(t[0])) {
    out.push(t.slice(1))
    if (t.length > 4 && PREFIXES.includes(t[1])) out.push(t.slice(2))
  }
  return out
}

export function buildDocs(map: NodeMap): SearchDoc[] {
  const docs: SearchDoc[] = []
  for (const n of map.values()) {
    if (!isVisible(map, n)) continue
    const path = pathTo(map, n.id)
    const pathStr = path.slice(0, -1).map((p) => p.title).join(' › ')
    const rootId = path[0]?.id ?? n.id
    docs.push({
      id: n.id, nodeId: n.id, kind: 'card', title: n.title, text: '', tags: n.tags.join(' '), path: pathStr, rootId,
    })
    for (const bl of n.blocks || []) {
      const text = bl.type === 'codes' || bl.type === 'phones'
        ? `${bl.content} ${(bl.items ?? []).map((i) => `${i.title} ${i.code} ${i.note}`).join(' ')}`
        : bl.type === 'guide'
          ? (bl.steps ?? []).map((s) => [s.title, htmlToText(s.text), ...s.images.map((i) => i.caption)].filter(Boolean).join(' ')).join(' ')
        : ['code', 'copy', 'heading', 'select', 'link', 'image', 'video'].includes(bl.type)
          ? `${bl.content} ${isImageRef(bl.url) ? '' : bl.url ?? ''}`
          : htmlToText(bl.content)
      const rowsText = (bl.rows ?? []).map((r) => `${r.label ?? ''} ${r.value}`).join(' ')
      const fullText = [bl.title, text, rowsText].filter(Boolean).join(' ')
      docs.push({
        id: `${n.id}:${bl.id}`, nodeId: n.id, blockId: bl.id, kind: bl.type, title: n.title, text: fullText,
        tags: [...bl.tags, ...n.tags].join(' '), path: path.map((p) => p.title).join(' › '), rootId,
      })
    }
  }
  return docs
}

export class SearchEngine {
  private ms: MiniSearch<SearchDoc>
  private docs: SearchDoc[] = []
  private synonyms: string[][] = []

  constructor() {
    this.ms = this.create()
  }

  private create() {
    return new MiniSearch<SearchDoc>({
      fields: ['title', 'text', 'tags', 'path'],
      storeFields: ['nodeId', 'blockId', 'kind', 'title', 'text', 'tags', 'path', 'rootId'],
      tokenize,
      processTerm,
      searchOptions: { boost: { title: 3, tags: 2, text: 1, path: 0.5 }, prefix: true, fuzzy: 0.2, combineWith: 'OR' },
    })
  }

  rebuild(map: NodeMap, synonyms: string[][]) {
    this.docs = buildDocs(map)
    this.synonyms = synonyms.map((g) => g.map((s) => s.toLowerCase().trim()).filter(Boolean))
    this.ms = this.create()
    this.ms.addAll(this.docs)
  }

  /** הרחבת השאילתה למילים נרדפות */
  expand(q: string): string[] {
    const ql = q.toLowerCase().trim()
    const extra = new Set<string>()
    for (const group of this.synonyms) {
      if (group.some((s) => s && (ql.includes(s) || (s.includes(ql) && ql.length >= 3)))) {
        group.forEach((s) => extra.add(s))
      }
    }
    return [...extra]
  }

  search(q: string, opts: { tags?: string[]; rootId?: string; kind?: string } = {}, max = 60): SearchHit[] {
    const query = q.trim()
    const scores = new Map<string, SearchHit>()
    const add = (d: SearchDoc, score: number, terms: string[]) => {
      const prev = scores.get(d.id)
      if (prev) {
        prev.score += score
        prev.terms = [...new Set([...prev.terms, ...terms])]
      } else scores.set(d.id, { ...d, score, terms })
    }
    if (query) {
      for (const r of this.ms.search(query, { combineWith: query.split(/\s+/).length > 1 ? 'AND' : 'OR' })) {
        add(r as unknown as SearchDoc, r.score, r.terms)
      }
      if (scores.size < 5) {
        for (const r of this.ms.search(query)) add(r as unknown as SearchDoc, r.score * 0.6, r.terms)
      }
      const syn = this.expand(query)
      if (syn.length) {
        for (const r of this.ms.search(syn.join(' '), { prefix: false, fuzzy: false })) add(r as unknown as SearchDoc, r.score * 0.5, r.terms)
      }
      // תת-מחרוזת (קודים, מספרי דגמים, חלקי מילים)
      const ql = query.toLowerCase()
      for (const d of this.docs) {
        const hay = `${d.title} ${d.text} ${d.tags}`.toLowerCase()
        if (hay.includes(ql)) add(d, d.title.toLowerCase().includes(ql) ? 8 : 4, [ql])
        else for (const s of syn) if (s.length > 2 && hay.includes(s)) { add(d, 2, [s]); break }
      }
    } else {
      for (const d of this.docs) add(d, 1, [])
    }
    let hits = [...scores.values()]
    if (opts.tags?.length) {
      hits = hits.filter((h) => {
        const ht = h.tags.split(' ')
        return opts.tags!.every((t) => ht.includes(t))
      })
    }
    if (opts.rootId) hits = hits.filter((h) => h.rootId === opts.rootId)
    if (opts.kind) hits = hits.filter((h) => (opts.kind === 'card' ? h.kind === 'card' : h.kind === opts.kind))
    if (!query && !opts.tags?.length && !opts.rootId && !opts.kind) return []
    return hits.sort((a, b) => b.score - a.score).slice(0, max)
  }
}

export function snippet(text: string, terms: string[], len = 140): string {
  if (!text) return ''
  const lower = text.toLowerCase()
  let pos = -1
  for (const t of terms) {
    const p = lower.indexOf(t.toLowerCase())
    if (p >= 0 && (pos < 0 || p < pos)) pos = p
  }
  const start = Math.max(0, pos - 40)
  const s = text.slice(start, start + len)
  return (start > 0 ? '…' : '') + s + (start + len < text.length ? '…' : '')
}

export type { KNode }
